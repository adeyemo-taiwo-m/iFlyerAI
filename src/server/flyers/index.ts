import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { z } from "zod";

import { createAppError, type AppError } from "@/lib/errors";
import { extensionFromMimeType, sanitizeDownloadFilename } from "@/lib/formats";
import { parsePriceInput } from "@/lib/money";
import { normalizePhone } from "@/lib/phone";
import {
  computeTemplateDefinitionHash,
  getUploadedFlyerAsset,
  getUploadedFlyerAssetByImageSrc,
  type UploadedFlyerCatalogEntry,
} from "@/lib/uploaded-flyer-catalog";
import { FlyerContentSchema, type FlyerContent } from "@/schemas/flyer";
import { FORMAT_SIZES, FormatSchema, type CurrencyCode, type FlyerFormat } from "@/schemas/format";
import type { RenderRevision } from "@/schemas/render";
import { requireUser, requireVerifiedUser, type SessionUser } from "@/server/auth";
import { track } from "@/server/analytics";
import { consumeCredit, refundCredit } from "@/server/credits";
import {
  type CoreDataStoreState,
} from "@/server/db/client";
import { getRuntimeRepository } from "@/server/db/runtime";
import type { LLMProvider } from "@/server/ai/providers";
import { resolveFlyerRevision } from "@/server/flyers/revisions";
import { getDefaultRenderClient, type RenderClient } from "@/server/render/client";
import {
  createSignedDownloadUrl,
  storeRenderedAsset,
  type StorageServiceState,
} from "@/server/storage";
import { createSupabaseSignedDownloadUrl } from "@/server/storage/supabase";
import { getSupabaseAdminClient } from "@/server/supabase/admin";
import { loadTemplate } from "@/server/templates/load";
import { logRenderJob, newCorrelationId } from "@/server/observability";
import type { FlyerRow, FlyerVersionRow } from "@/types/database";
import type { RenderIssue } from "@/types/render";
import type { Template } from "@/schemas/template";
import { err, ok, type Result } from "@/types/result";

export type FlyersServiceOptions = {
  sessionUser?: SessionUser | null;
  state?: CoreDataStoreState;
  storageState?: StorageServiceState;
  renderClient?: RenderClient;
  correlationId?: string;
};

export type ExportOptions = {
  versionNumber?: number;
  fileType?: "png" | "jpg";
  scale?: 1 | 2;
  previewAssetId?: string | null;
  previewImageUrl?: string | null;
  content?: FlyerContent;
};

export type PreviewRenderOptions = FlyersServiceOptions & {
  refinementPrompt?: string;
  aiProvider?: LLMProvider;
};

export type PreviewRenderResult = {
  flyer: FlyerRow;
  version: FlyerVersionRow;
  previewUrl: string;
  previewAssetId: string;
  warnings: RenderIssue[];
  metrics: {
    durationMs: number;
    minFontSizeUsed: number;
  };
};

export type ExportFlyerResult = {
  flyer: FlyerRow;
  version: FlyerVersionRow;
  downloadUrl: string;
  expiresAtMs: number;
  balanceAfter: number;
  reusedExisting: boolean;
  warnings: RenderIssue[];
};

export type FlyerListItem = FlyerRow & {
  previewUrl: string | null;
  downloadUrl: string | null;
  isFavorite: boolean;
};

export type FlyerLibraryItem = {
  id: string;
  title: string;
  headline: string;
  businessName: string;
  template_id: string;
  format: FlyerFormat;
  status: FlyerRow["status"];
  created_at: string;
  updated_at: string;
  previewUrl: string | null;
  hasExport: boolean;
  exportCount: number;
  latestExportExt: "png" | "jpg" | "webp" | "svg" | null;
  isFavorite: boolean;
};

export type FlyerDownloadLink = {
  downloadUrl: string;
  filename: string;
  expiresAtMs: number;
};

export type FlyerHistoryItem = {
  id: string;
  number: number;
  assetId: string | null;
  imageUrl: string | null;
  content: FlyerContent;
};

const createDraftSchema = z.object({
  templateId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Choose a valid template."),
  format: FormatSchema.optional(),
  themeId: z.string().min(1).max(120).optional(),
  applyBrandKit: z.boolean().optional().default(true),
  description: z.string().trim().max(500).optional(),
  title: z.string().trim().max(120).optional(),
  productImageAssetIds: z.array(z.string().trim().min(1).max(240)).max(8).optional().default([]),
});

const renameFlyerSchema = z.object({
  title: z.string().trim().min(1, "Enter a flyer name.").max(120, "Keep the flyer name within 120 characters."),
});

function ensureNonBrowser(): void {
  if (typeof window !== "undefined") {
    throw new Error("Flyers service cannot be imported or called in client code.");
  }
}

const DOWNLOAD_ASSET_URL_PATTERN = /^\/api\/storage\/download\/([a-zA-Z0-9-]+)(?:[?#].*)?$/;

type ResolvedRenderedSource = {
  assetId: string | null;
  hash: string;
  dataUrl: string;
};

function stableContentSignature(
  content: FlyerContent,
  fileType: "png" | "jpg",
  scale: 1 | 2,
  sourceAssetHash: string | null = null,
): string {
  const canonical = JSON.stringify({
    headline: content.headline,
    body: content.body ?? "",
    offer: content.offer ?? "",
    price: content.price ?? null,
    oldPrice: content.oldPrice ?? null,
    currency: content.currency,
    phone: content.phone,
    businessName: content.businessName,
    address: content.address ?? "",
    logoAssetId: content.logoAssetId ?? null,
    productImageAssetIds: content.productImageAssetIds,
    imagePosition: content.imagePosition,
    themeId: content.themeId,
    format: content.format,
    fileType,
    scale,
    sourceAssetHash,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

async function resolveUserBrandColors(
  userId: string,
  dbState?: CoreDataStoreState,
): Promise<{ primary?: string; secondary?: string } | undefined> {
  const repo = getRuntimeRepository({ role: "authenticated", userId }, dbState);
  const brandRes = await repo.getBrandProfile(userId);
  if (!brandRes.ok) return undefined;
  const primary = brandRes.value.primary_color?.trim() || undefined;
  const secondary = brandRes.value.secondary_color?.trim() || undefined;
  if (!primary && !secondary) return undefined;
  return {
    ...(primary ? { primary } : {}),
    ...(secondary ? { secondary } : {}),
  };
}

async function resolveAssetDataUrl(
  userId: string,
  assetId: string | undefined,
  dbState?: CoreDataStoreState,
  storageState?: StorageServiceState,
): Promise<string | undefined> {
  if (!assetId) return undefined;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, dbState);
  const assetRes = await repo.getAsset(assetId);
  if (!assetRes.ok || assetRes.value.deleted_at) return undefined;

  let bytes: Buffer | undefined;
  if (storageState) {
    bytes = storageState.storedObjects.get(assetRes.value.bucket_path);
  } else {
    const downloaded = await getSupabaseAdminClient().storage.from(assetRes.value.bucket).download(assetRes.value.bucket_path);
    if (!downloaded.data || downloaded.error) return undefined;
    bytes = Buffer.from(await downloaded.data.arrayBuffer());
  }
  if (!bytes) return undefined;
  return `data:${assetRes.value.mime_type};base64,${bytes.toString("base64")}`;
}

async function loadCatalogAssetDataUrl(
  entry: UploadedFlyerCatalogEntry,
): Promise<{ dataUrl: string; hash: string } | null> {
  try {
    const assetPath = join(process.cwd(), "public", "flyers-images", basename(entry.assetPath));
    const bytes = await readFile(assetPath);
    const hash = createHash("sha256").update(bytes).digest("hex");
    return {
      dataUrl: `data:image/png;base64,${bytes.toString("base64")}`,
      hash,
    };
  } catch {
    return null;
  }
}

async function resolvePreviewAssetSource(
  userId: string,
  assetId: string,
  dbState?: CoreDataStoreState,
  storageState?: StorageServiceState,
): Promise<Result<ResolvedRenderedSource | null, AppError>> {
  const repo = getRuntimeRepository({ role: "authenticated", userId }, dbState);
  const assetRes = await repo.getAsset(assetId);
  if (!assetRes.ok) return assetRes;

  const asset = assetRes.value;
  if (asset.deleted_at || asset.kind !== "preview") return ok(null);

  let bytes: Buffer | undefined;
  if (storageState) {
    bytes = storageState.storedObjects.get(asset.bucket_path);
  } else {
    const downloaded = await getSupabaseAdminClient().storage.from(asset.bucket).download(asset.bucket_path);
    if (!downloaded.data || downloaded.error) return ok(null);
    bytes = Buffer.from(await downloaded.data.arrayBuffer());
  }
  if (!bytes) return ok(null);

  return ok({
    assetId: asset.id,
    hash: asset.hash,
    dataUrl: `data:${asset.mime_type};base64,${bytes.toString("base64")}`,
  });
}

async function resolveExportRenderedSource(input: {
  userId: string;
  flyer: FlyerRow;
  previewAssetId?: string | null;
  previewImageUrl?: string | null;
  dbState?: CoreDataStoreState;
  storageState?: StorageServiceState;
}): Promise<Result<ResolvedRenderedSource | null, AppError>> {
  const { userId, flyer, previewAssetId, previewImageUrl, dbState, storageState } = input;

  if (previewAssetId) {
    const res = await resolvePreviewAssetSource(userId, previewAssetId, dbState, storageState);
    if (!res.ok) {
      if (res.error.code === "FORBIDDEN") return res;
    } else if (res.value) {
      return ok(res.value);
    }
  }

  if (previewImageUrl) {
    const downloadMatch = DOWNLOAD_ASSET_URL_PATTERN.exec(previewImageUrl.trim());
    if (downloadMatch?.[1]) {
      const res = await resolvePreviewAssetSource(userId, downloadMatch[1], dbState, storageState);
      if (!res.ok) {
        if (res.error.code === "FORBIDDEN") return res;
      } else if (res.value) {
        return ok(res.value);
      }
    } else {
      const catalogEntry = getUploadedFlyerAssetByImageSrc(previewImageUrl);
      if (catalogEntry) {
        const templateEntry = getUploadedFlyerAsset(flyer.template_id);
        if (templateEntry && catalogEntry.id === templateEntry.id) {
          return ok(null);
        }
        const loaded = await loadCatalogAssetDataUrl(catalogEntry);
        if (loaded) {
          return ok({
            assetId: null,
            hash: loaded.hash,
            dataUrl: loaded.dataUrl,
          });
        }
      }
    }
  }

  if (flyer.preview_asset_id) {
    const res = await resolvePreviewAssetSource(userId, flyer.preview_asset_id, dbState, storageState);
    if (res.ok && res.value) {
      return ok(res.value);
    }
  }

  return ok(null);
}

const exportLocks = new Map<string, Promise<void>>();

async function withFlyerExportLock<T>(flyerId: string, fn: () => Promise<T>): Promise<T> {
  const prev = exportLocks.get(flyerId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  exportLocks.set(
    flyerId,
    prev.then(() => current),
  );
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

const DEFAULT_FALLBACK_PHONE_E164 = "+2348000000000";

function extractPriceFromDescription(
  description: string,
): { price: number; currency: CurrencyCode } | null {
  const match =
    /(?:(₦|NGN|N)\s*([\d,]+)|(\$|USD)\s*([\d,]+)|(£|GBP)\s*([\d,]+)|(€|EUR)\s*([\d,]+))/i.exec(
      description,
    );
  if (!match) return null;

  let currency: CurrencyCode = "NGN";
  let rawAmount = "";
  if (match[2]) {
    currency = "NGN";
    rawAmount = match[2];
  } else if (match[4]) {
    currency = "USD";
    rawAmount = match[4];
  } else if (match[6]) {
    currency = "GBP";
    rawAmount = match[6];
  } else if (match[8]) {
    currency = "EUR";
    rawAmount = match[8];
  }

  const parsed = parsePriceInput(rawAmount, currency);
  if (!parsed.ok) return null;
  return { price: parsed.value, currency };
}

function extractPhoneFromDescription(description: string): string | null {
  const candidates = description.match(/(?:\+?\d[\d\s()-]{8,16}\d)/g);
  if (!candidates) return null;
  for (const candidate of candidates) {
    const normalized = normalizePhone(candidate);
    if (normalized.ok) return normalized.value.e164;
  }
  return null;
}

function extractBusinessNameFromDescription(description: string): string | null {
  const match = /\bat\s+([A-Z][A-Za-z0-9&' -]{1,40})(?=[.,!?\n]|$)/.exec(description);
  const candidate = match?.[1]?.trim();
  if (!candidate || candidate.length < 2) return null;
  return candidate.slice(0, 80);
}

/**
 * Creates a new draft flyer pinned to the template's current version and populated from
 * the user's description, uploaded product photos, and Brand Kit (when enabled).
 */
export async function createDraftFromTemplate(
  rawInput: unknown,
  options: FlyersServiceOptions = {},
): Promise<Result<FlyerRow, AppError>> {
  ensureNonBrowser();
  const authRes = await requireUser({
    sessionUser: options.sessionUser,
    state: options.state,
  });
  if (!authRes.ok) return authRes;

  const parsed = createDraftSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      createAppError(
        "VALIDATION_FAILED",
        parsed.error.issues[0]?.message ?? "Choose a valid template.",
      ),
    );
  }

  const templateRes = await loadTemplate(parsed.data.templateId);
  if (!templateRes.ok) return templateRes;

  const { template } = templateRes.value;
  const supportedFormats = Object.keys(template.formats) as FlyerFormat[];
  const chosenFormat =
    parsed.data.format && supportedFormats.includes(parsed.data.format)
      ? parsed.data.format
      : (supportedFormats[0] ?? "ig_post");
  const chosenThemeId =
    parsed.data.themeId && template.palettes.some((p) => p.id === parsed.data.themeId)
      ? parsed.data.themeId
      : template.palettes[0]!.id;

  const state = options.state;
  const userId = authRes.value.user.id;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);
  const serviceRepo = getRuntimeRepository({ role: "service_role" }, state);
  const templatePersistRes = await serviceRepo.upsertTemplate({
    id: template.meta.id,
    version: template.meta.version,
    title: template.meta.title,
    category: template.meta.category,
    tags: template.meta.tags,
    style: template.meta.style,
    formats: supportedFormats,
    status: "published",
    license: template.meta.license,
    definition_hash: computeTemplateDefinitionHash(template, getUploadedFlyerAsset(template.meta.id)?.assetPath ?? template.meta.id),
  });
  if (!templatePersistRes.ok) return templatePersistRes;
  const productImageAssetIds = Array.from(new Set(parsed.data.productImageAssetIds));
  for (const assetId of productImageAssetIds) {
    const assetRes = await repo.getAsset(assetId);
    if (!assetRes.ok || assetRes.value.deleted_at || assetRes.value.kind !== "product_image") {
      return err(createAppError("VALIDATION_FAILED", "Choose a valid uploaded product photo."));
    }
  }
  const brandRes = await repo.getBrandProfile(userId);

  const useBrandKit = parsed.data.applyBrandKit;
  const trimmedDescription = parsed.data.description?.trim() || "";
  const derivedHeadline = trimmedDescription
    ? trimmedDescription.split(/[.!?\n]/)[0]!.trim().slice(0, 120) || template.meta.title
    : template.meta.title;
  const derivedTitle =
    parsed.data.title?.trim() ||
    (trimmedDescription ? derivedHeadline : template.meta.title);

  const extractedPrice = trimmedDescription ? extractPriceFromDescription(trimmedDescription) : null;
  const extractedPhone = trimmedDescription ? extractPhoneFromDescription(trimmedDescription) : null;
  const extractedBusinessName = trimmedDescription
    ? extractBusinessNameFromDescription(trimmedDescription)
    : null;

  const initialContent: FlyerContent = {
    headline: derivedHeadline,
    body: trimmedDescription || undefined,
    price: extractedPrice?.price,
    currency: extractedPrice?.currency ?? "NGN",
    phone:
      useBrandKit && brandRes.ok
        ? brandRes.value.phone_e164
        : (extractedPhone ?? DEFAULT_FALLBACK_PHONE_E164),
    businessName:
      useBrandKit && brandRes.ok
        ? brandRes.value.business_name
        : (authRes.value.profile.business_name_default?.trim() ||
          extractedBusinessName ||
          "Your Business"),
    address:
      useBrandKit && brandRes.ok && brandRes.value.address
        ? brandRes.value.address
        : undefined,
    logoAssetId:
      useBrandKit && brandRes.ok && brandRes.value.logo_asset_id
        ? brandRes.value.logo_asset_id
        : undefined,
    productImageAssetIds,
    imagePosition: { x: 0, y: 0 },
    themeId: chosenThemeId,
    format: chosenFormat,
  };

  const result = await repo.insertFlyer({
    user_id: userId,
    title: derivedTitle.slice(0, 120),
    template_id: template.meta.id,
    template_version: template.meta.version,
    format: chosenFormat,
    theme_id: chosenThemeId,
    content: initialContent,
    status: "draft",
    preview_asset_id: null,
  });
  if (result.ok) void track("flyer_created", { format: chosenFormat }, { userId, state });
  return result;
}

/**
 * Loads a draft flyer and its pinned template definition, enforcing ownership and RLS.
 */
export async function getFlyerDraft(
  flyerId: string,
  options: FlyersServiceOptions = {},
): Promise<
  Result<
    {
      flyer: FlyerRow;
      template: Template;
      previewUrl: string | null;
      previewAssetId: string | null;
      versions: FlyerHistoryItem[];
    },
    AppError
  >
> {
  ensureNonBrowser();
  const authRes = await requireUser({
    sessionUser: options.sessionUser,
    state: options.state,
  });
  if (!authRes.ok) return authRes;

  const state = options.state;
  const userId = authRes.value.user.id;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);

  const flyerRes = await repo.getFlyer(flyerId);
  if (!flyerRes.ok) return flyerRes;
  const flyer = flyerRes.value;

  const templateRes = await loadTemplate(flyer.template_id, flyer.template_version);
  if (!templateRes.ok) return templateRes;

  let previewUrl: string | null = null;
  let previewAssetId: string | null = null;
  if (flyer.preview_asset_id) {
    const assetRes = await repo.getAsset(flyer.preview_asset_id);
    if (assetRes.ok && !assetRes.value.deleted_at && assetRes.value.kind === "preview") {
      previewAssetId = assetRes.value.id;
    }
    const signed = state
      ? createSignedDownloadUrl(userId, flyer.preview_asset_id, { dbState: state, expiresInSeconds: 1800 })
      : await createSupabaseSignedDownloadUrl(userId, flyer.preview_asset_id, 1800);
    if (signed.ok) {
      previewUrl = signed.value.url;
    }
  }

  const versions: FlyerHistoryItem[] = [];
  const versionsRes = await repo.listFlyerVersions(flyer.id);
  if (versionsRes.ok) {
    for (const version of versionsRes.value) {
      const assetId = version.preview_asset_id ?? version.export_asset_id ?? null;
      let imageUrl: string | null = null;
      if (assetId) {
        const signed = state
          ? createSignedDownloadUrl(userId, assetId, { dbState: state, expiresInSeconds: 1800 })
          : await createSupabaseSignedDownloadUrl(userId, assetId, 1800);
        if (signed.ok) imageUrl = signed.value.url;
      }
      versions.push({
        id: version.id,
        number: version.version_number,
        assetId,
        imageUrl,
        content: version.content_snapshot,
      });
    }
  }

  return ok({
    flyer,
    template: templateRes.value.template,
    previewUrl,
    previewAssetId,
    versions,
  });
}

/**
 * Validates and saves draft content (`saveDraft` server logic).
 * Enforces `requireUser()`, ownership check, and `FlyerContentSchema`.
 */
export async function saveDraft(
  flyerId: string,
  rawContent: unknown,
  options: FlyersServiceOptions = {},
): Promise<Result<FlyerRow, AppError>> {
  ensureNonBrowser();
  const authRes = await requireUser({
    sessionUser: options.sessionUser,
    state: options.state,
  });
  if (!authRes.ok) return authRes;

  const parsed = FlyerContentSchema.safeParse(rawContent);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return err(
      createAppError("VALIDATION_FAILED", issue?.message ?? "Check the highlighted fields and try again."),
    );
  }

  const state = options.state;
  const userId = authRes.value.user.id;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);

  const existingRes = await repo.getFlyer(flyerId);
  if (!existingRes.ok) return existingRes;

  const templateRes = await loadTemplate(existingRes.value.template_id, existingRes.value.template_version);
  if (!templateRes.ok) return templateRes;

  const { template } = templateRes.value;
  const headlineDef = template.fields.find((f) => f.key === "headline");
  if (headlineDef?.maxLength && parsed.data.headline.length > headlineDef.maxLength) {
    return err(
      createAppError(
        "VALIDATION_FAILED",
        `Your headline is too long for this design. Keep it within ${headlineDef.maxLength} characters.`,
      ),
    );
  }

  return repo.updateFlyer(flyerId, {
    title: existingRes.value.title || parsed.data.headline.slice(0, 120),
    format: parsed.data.format,
    theme_id: parsed.data.themeId,
    content: parsed.data,
  });
}

/**
 * Renames a flyer's display title while enforcing user ownership.
 */
export async function renameFlyer(
  flyerId: string,
  rawTitle: string,
  options: FlyersServiceOptions = {},
): Promise<Result<FlyerRow, AppError>> {
  ensureNonBrowser();
  const authRes = await requireUser({
    sessionUser: options.sessionUser,
    state: options.state,
  });
  if (!authRes.ok) return authRes;

  const parsed = renameFlyerSchema.safeParse({ title: rawTitle });
  if (!parsed.success) {
    return err(
      createAppError(
        "VALIDATION_FAILED",
        parsed.error.issues[0]?.message ?? "Enter a valid flyer name.",
      ),
    );
  }

  const state = options.state;
  const repo = getRuntimeRepository({ role: "authenticated", userId: authRes.value.user.id }, state);
  return repo.updateFlyer(flyerId, {
    title: parsed.data.title,
  });
}

/**
 * Validates draft content and requests a preview render (`purpose: 'preview'`, `scale: 1`)
 * using the exact same template version, content, and engine as export.
 * Never consumes credits.
 */
export async function requestPreviewRender(
  flyerId: string,
  rawContent: unknown,
  options: PreviewRenderOptions = {},
): Promise<
  Result<
    PreviewRenderResult,
    AppError & { warnings?: RenderIssue[]; issues?: RenderIssue[] }
  >
> {
  ensureNonBrowser();
  const savedRes = await saveDraft(flyerId, rawContent, options);
  if (!savedRes.ok) return savedRes;

  let flyer = savedRes.value;
  const state = options.state;
  const storageState = options.storageState;
  const renderClient = options.renderClient ?? getDefaultRenderClient();
  const userId = flyer.user_id;
  const correlationId = options.correlationId ?? newCorrelationId();
  const jobId = `preview-${flyer.id}-${randomUUID()}`;

  let effectiveContent = flyer.content;
  let resolvedRevision: RenderRevision | undefined;
  const trimmedRefinement = options.refinementPrompt?.trim();
  if (trimmedRefinement) {
    const templateRes = await loadTemplate(flyer.template_id, flyer.template_version);
    if (!templateRes.ok) return templateRes;

    const revisionRes = await resolveFlyerRevision(
      flyer,
      templateRes.value.template,
      flyer.content.themeId,
      trimmedRefinement,
      {
        sessionUser: options.sessionUser,
        state,
        provider: options.aiProvider,
      },
    );
    if (!revisionRes.ok) return revisionRes;

    resolvedRevision = revisionRes.value.revision;
    if (revisionRes.value.themeId !== flyer.content.themeId) {
      effectiveContent = {
        ...flyer.content,
        themeId: revisionRes.value.themeId,
      };
      const themeSaveRes = await getRuntimeRepository({ role: "authenticated", userId }, state).updateFlyer(
        flyer.id,
        {
          theme_id: effectiveContent.themeId,
          content: effectiveContent,
        },
      );
      if (themeSaveRes.ok) {
        flyer = themeSaveRes.value;
      }
    }
  }

  const logoUrl = await resolveAssetDataUrl(userId, effectiveContent.logoAssetId, state, storageState);
  const productImageUrls = (await Promise.all(effectiveContent.productImageAssetIds
    .map((id) => resolveAssetDataUrl(userId, id, state, storageState))))
    .filter((u): u is string => Boolean(u));
  const brandColors = await resolveUserBrandColors(userId, state);

  const renderRes = await renderClient.render({
    jobId,
    correlationId,
    templateId: flyer.template_id,
    templateVersion: flyer.template_version,
    format: effectiveContent.format,
    scale: 1,
    content: effectiveContent,
    assets: {
      logoUrl,
      productImageUrls,
    },
    themeId: effectiveContent.themeId,
    ...(brandColors ? { brandColors } : {}),
    ...(trimmedRefinement ? { revisionPrompt: trimmedRefinement } : {}),
    ...(resolvedRevision ? { revision: resolvedRevision } : {}),
    purpose: "preview",
    fileType: "png",
  });

  if (!renderRes.ok) {
    await logRenderJob({ jobId, correlationId, userId, templateId: flyer.template_id, templateVersion: flyer.template_version, format: flyer.content.format, purpose: "preview", result: "failed", errorCode: renderRes.error.code }, state);
    void track("preview_failed", { format: flyer.content.format }, { userId, correlationId, state });
    return renderRes;
  }
  await logRenderJob({ jobId, correlationId, userId, templateId: flyer.template_id, templateVersion: flyer.template_version, format: flyer.content.format, purpose: "preview", durationMs: renderRes.value.metrics.durationMs, result: "succeeded" }, state);
  void track("preview_generated", { format: flyer.content.format }, { userId, correlationId, state });

  const dimensions = FORMAT_SIZES[flyer.content.format];
  const hash = createHash("sha256").update(renderRes.value.outputBuffer).digest("hex");
  const assetRes = await storeRenderedAsset({
    userId,
    kind: "preview",
    mimeType: "image/png",
    bytes: renderRes.value.outputBuffer,
    width: dimensions.width,
    height: dimensions.height,
    hash,
    correlationId,
    storageState,
    dbState: state,
  });
  if (!assetRes.ok) return assetRes;

  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);
  const serviceRepo = getRuntimeRepository({ role: "service_role" }, state);
  const updatedFlyerRes = await repo.updateFlyer(flyer.id, {
    status: "rendered",
    preview_asset_id: assetRes.value.id,
  });
  if (!updatedFlyerRes.ok) return updatedFlyerRes;

  const existingVersionsRes = await repo.listFlyerVersions(flyer.id);
  if (!existingVersionsRes.ok) return existingVersionsRes;
  const nextVersionNumber = existingVersionsRes.value.length > 0
    ? Math.max(...existingVersionsRes.value.map((version) => version.version_number)) + 1
    : 1;
  const versionRes = await serviceRepo.insertFlyerVersion({
    flyer_id: flyer.id,
    user_id: userId,
    version_number: nextVersionNumber,
    template_id: flyer.template_id,
    template_version: flyer.template_version,
    format: flyer.content.format,
    theme_id: flyer.content.themeId,
    content_snapshot: flyer.content,
    preview_asset_id: assetRes.value.id,
    export_asset_id: null,
    source_asset_hash: hash,
  });
  if (!versionRes.ok) return versionRes;

  const signedRes = state
    ? createSignedDownloadUrl(userId, assetRes.value.id, { dbState: state, expiresInSeconds: 1800 })
    : await createSupabaseSignedDownloadUrl(userId, assetRes.value.id, 1800);
  if (!signedRes.ok) return signedRes;

  return ok({
    flyer: updatedFlyerRes.value,
    version: versionRes.value,
    previewUrl: signedRes.value.url,
    previewAssetId: assetRes.value.id,
    warnings: renderRes.value.warnings,
    metrics: renderRes.value.metrics,
  });
}

/**
 * Exports a flyer (`exportFlyer(flyerId, version)`):
 * 1. `requireVerifiedUser()`, verify ownership and verified account.
 * 2. Re-download of an existing version (or identical content snapshot) is free.
 * 3. Validate content again server-side.
 * 4. Create the `flyer_version` and call `consume_credit` in one transaction path.
 * 5. Render final resolution through the full-resolution validator; if the render or validation fails
 *    after deduction, insert a refund ledger row in the same failure path.
 * 6. Store the export, return a short-lived signed download URL.
 */
export async function exportFlyer(
  flyerId: string,
  exportInput: ExportOptions | number = {},
  options: FlyersServiceOptions = {},
): Promise<Result<ExportFlyerResult, AppError & { issues?: RenderIssue[] }>> {
  ensureNonBrowser();
  const normalizedOptions: ExportOptions =
    typeof exportInput === "number" ? { versionNumber: exportInput } : exportInput;
  const fileType = normalizedOptions.fileType ?? "png";
  const scale = normalizedOptions.scale ?? 1;

  const authRes = await requireVerifiedUser({
    sessionUser: options.sessionUser,
    state: options.state,
  });
  if (!authRes.ok) return authRes;

  const state = options.state;
  const storageState = options.storageState;
  const renderClient = options.renderClient ?? getDefaultRenderClient();
  const userId = authRes.value.user.id;
  const correlationId = options.correlationId ?? newCorrelationId();
  const userRepo = getRuntimeRepository({ role: "authenticated", userId }, state);
  const serviceRepo = getRuntimeRepository({ role: "service_role" }, state);

  return withFlyerExportLock(flyerId, async () => {
    const flyerRes = await userRepo.getFlyer(flyerId);
    if (!flyerRes.ok) return flyerRes;
    const flyer = flyerRes.value;
    void track("export_started", { format: flyer.format }, { userId, correlationId, state });

    const versionsRes = await userRepo.listFlyerVersions(flyer.id);
    if (!versionsRes.ok) return versionsRes;
    const existingVersions = versionsRes.value;

    // 1. Check if re-downloading a specific existing version number
    if (normalizedOptions.versionNumber !== undefined) {
      const requestedVersion = existingVersions.find(
        (v) => v.version_number === normalizedOptions.versionNumber && v.export_asset_id,
      );
      if (requestedVersion && requestedVersion.export_asset_id) {
        const signed = state
          ? createSignedDownloadUrl(userId, requestedVersion.export_asset_id, { dbState: state })
          : await createSupabaseSignedDownloadUrl(userId, requestedVersion.export_asset_id);
        if (!signed.ok) return signed;

        const { getBalance } = await import("@/server/credits");
        const balRes = await getBalance(userId, { state });
        return ok({
          flyer,
          version: requestedVersion,
          downloadUrl: signed.value.url,
          expiresAtMs: signed.value.expiresAtMs,
          balanceAfter: balRes.ok ? balRes.value : 0,
          reusedExisting: true,
          warnings: [],
        });
      }
    }

    // 2. Validate content server-side
    const parsedContent = FlyerContentSchema.safeParse(normalizedOptions.content ?? flyer.content);
    if (!parsedContent.success) {
      return err(
        createAppError(
          "VALIDATION_FAILED",
          parsedContent.error.issues[0]?.message ?? "Check your flyer details before exporting.",
        ),
      );
    }
    const content = parsedContent.data;

    // Resolve the last rendered preview source so exports match the rendered version instead of the initial template.
    const renderedSourceRes = await resolveExportRenderedSource({
      userId,
      flyer,
      previewAssetId: normalizedOptions.previewAssetId,
      previewImageUrl: normalizedOptions.previewImageUrl,
      dbState: state,
      storageState,
    });
    if (!renderedSourceRes.ok) return renderedSourceRes;
    const renderedSource = renderedSourceRes.value;
    const sourceAssetHash = renderedSource?.hash ?? null;

    // Check if an already-exported version has the exact same content snapshot, source artwork, fileType, and scale
    const requestedSignature = stableContentSignature(content, fileType, scale, sourceAssetHash);
    let matchingExisting: FlyerVersionRow | undefined;
    for (const v of existingVersions) {
      if (!v.export_asset_id) continue;
      const assetRes = await serviceRepo.getAsset(v.export_asset_id);
      if (!assetRes.ok) continue;
      const existingFileType = assetRes.value.mime_type === "image/jpeg" ? "jpg" : "png";
      const expectedWidth = FORMAT_SIZES[v.format].width * scale;
      if (assetRes.value.width !== expectedWidth) continue;
      if (
        stableContentSignature(
          v.content_snapshot,
          existingFileType,
          scale,
          v.source_asset_hash ?? null,
        ) === requestedSignature
      ) {
        matchingExisting = v;
        break;
      }
    }

    if (matchingExisting && matchingExisting.export_asset_id) {
      const signed = state
        ? createSignedDownloadUrl(userId, matchingExisting.export_asset_id, { dbState: state })
        : await createSupabaseSignedDownloadUrl(userId, matchingExisting.export_asset_id);
      if (!signed.ok) return signed;

      const { getBalance } = await import("@/server/credits");
      const balRes = await getBalance(userId, { state });
      return ok({
        flyer,
        version: matchingExisting,
        downloadUrl: signed.value.url,
        expiresAtMs: signed.value.expiresAtMs,
        balanceAfter: balRes.ok ? balRes.value : 0,
        reusedExisting: true,
        warnings: [],
      });
    }

    // 3. Create flyer_version and consume_credit in one transaction path
    const previewVersion = renderedSource?.assetId
      ? existingVersions.find(
          (version) => version.preview_asset_id === renderedSource.assetId && !version.export_asset_id,
        )
      : undefined;
    const nextVersionNumber =
      normalizedOptions.versionNumber ??
      previewVersion?.version_number ??
      (existingVersions.length > 0
        ? Math.max(...existingVersions.map((v) => v.version_number)) + 1
        : 1);

    const versionId = previewVersion?.id ?? randomUUID();
    const creditReference = `export:${flyer.id}:v${nextVersionNumber}:${versionId}`;

    const consumeRes = await consumeCredit(userId, creditReference, {
      state,
      actor: { role: "service_role" },
    });
    if (!consumeRes.ok) {
      return consumeRes;
    }

    const versionRes = previewVersion
      ? ok(previewVersion)
      : await serviceRepo.insertFlyerVersion({
          id: versionId,
          flyer_id: flyer.id,
          user_id: userId,
          version_number: nextVersionNumber,
          template_id: flyer.template_id,
          template_version: flyer.template_version,
          format: content.format,
          theme_id: content.themeId,
          content_snapshot: content,
          preview_asset_id: null,
          export_asset_id: null,
          source_asset_hash: sourceAssetHash,
        });

    if (!versionRes.ok) {
      await refundCredit(userId, creditReference, {
        state,
        actor: { role: "service_role" },
      });
      return versionRes;
    }

    // 4. Render final resolution through the output validator
    const logoUrl = await resolveAssetDataUrl(userId, content.logoAssetId, state, storageState);
    const productImageUrls = (await Promise.all(content.productImageAssetIds
      .map((id) => resolveAssetDataUrl(userId, id, state, storageState))))
      .filter((u): u is string => Boolean(u));
    const brandColors = await resolveUserBrandColors(userId, state);

    const jobId = `export-${versionId}`;
    const renderRes = await renderClient.render({
      jobId,
      correlationId,
      templateId: flyer.template_id,
      templateVersion: flyer.template_version,
      format: content.format,
      scale,
      content,
      assets: {
        logoUrl,
        productImageUrls,
        ...(renderedSource?.dataUrl ? { renderedImageUrl: renderedSource.dataUrl } : {}),
      },
      themeId: content.themeId,
      ...(brandColors ? { brandColors } : {}),
      purpose: "export",
      fileType,
    });

    if (!renderRes.ok) {
      await logRenderJob({ jobId, correlationId, userId, templateId: flyer.template_id, templateVersion: flyer.template_version, format: content.format, purpose: "export", result: "failed", errorCode: renderRes.error.code }, state);
      void track("export_failed", { format: content.format, reason: renderRes.error.code }, { userId, correlationId, state });
      // Automatic refund in the exact same failure path (Invariant 3 & 8)
      await refundCredit(userId, creditReference, {
        state,
        actor: { role: "service_role" },
      });
      return renderRes;
    }
    await logRenderJob({ jobId, correlationId, userId, templateId: flyer.template_id, templateVersion: flyer.template_version, format: content.format, purpose: "export", durationMs: renderRes.value.metrics.durationMs, result: "succeeded" }, state);

    // 5. Store the export and return short-lived signed download URL
    const dimensions = FORMAT_SIZES[content.format];
    const hash = createHash("sha256").update(renderRes.value.outputBuffer).digest("hex");
    const mimeType = fileType === "jpg" ? "image/jpeg" : "image/png";
    const assetRes = await storeRenderedAsset({
      userId,
      kind: "export",
      mimeType,
      bytes: renderRes.value.outputBuffer,
      width: dimensions.width * scale,
      height: dimensions.height * scale,
      hash,
      correlationId,
      storageState,
      dbState: state,
    });

    if (!assetRes.ok) {
      await refundCredit(userId, creditReference, {
        state,
        actor: { role: "service_role" },
      });
      return assetRes;
    }

    // Generate the signed download URL before linking the export asset so signing failures refund cleanly.
    const signedRes = state
      ? createSignedDownloadUrl(userId, assetRes.value.id, { dbState: state })
      : await createSupabaseSignedDownloadUrl(userId, assetRes.value.id);
    if (!signedRes.ok) {
      await refundCredit(userId, creditReference, {
        state,
        actor: { role: "service_role" },
      });
      return signedRes;
    }

    const attachedVersionRes = await serviceRepo.attachFlyerVersionExportAsset(
      versionId,
      assetRes.value.id,
    );
    if (!attachedVersionRes.ok) {
      await refundCredit(userId, creditReference, {
        state,
        actor: { role: "service_role" },
      });
      return attachedVersionRes;
    }

    const updatedFlyerRes = await userRepo.updateFlyer(flyer.id, {
      status: "exported",
      preview_asset_id: renderedSource?.assetId ?? flyer.preview_asset_id ?? assetRes.value.id,
    });
    const finalFlyer = updatedFlyerRes.ok ? updatedFlyerRes.value : flyer;

    const exportResult = ok({
      flyer: finalFlyer,
      version: attachedVersionRes.value,
      downloadUrl: signedRes.value.url,
      expiresAtMs: signedRes.value.expiresAtMs,
      balanceAfter: consumeRes.value,
      reusedExisting: false,
      warnings: renderRes.value.warnings,
    });
    void track("export_succeeded", { format: content.format, reused: false }, { userId, correlationId, state });
    return exportResult;
  });
}

export async function listUserFlyers(
  options: FlyersServiceOptions = {},
): Promise<Result<FlyerListItem[], AppError>> {
  ensureNonBrowser();
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;

  const state = options.state;
  const userId = authRes.value.user.id;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);
  const flyersRes = await repo.listFlyers(userId);
  if (!flyersRes.ok) return flyersRes;

  const items: FlyerListItem[] = [];
  for (const flyer of flyersRes.value) {
    let previewUrl: string | null = null;
    let downloadUrl: string | null = null;
    if (flyer.preview_asset_id) {
      const signed = state
        ? createSignedDownloadUrl(userId, flyer.preview_asset_id, { dbState: state })
        : await createSupabaseSignedDownloadUrl(userId, flyer.preview_asset_id);
      if (signed.ok) previewUrl = signed.value.url;
    }
    const versionsRes = await repo.listFlyerVersions(flyer.id);
    if (versionsRes.ok) {
      const latestExport = [...versionsRes.value].reverse().find((version) => version.export_asset_id);
      if (latestExport?.export_asset_id) {
        const signed = state
          ? createSignedDownloadUrl(userId, latestExport.export_asset_id, { dbState: state })
          : await createSupabaseSignedDownloadUrl(userId, latestExport.export_asset_id);
        if (signed.ok) downloadUrl = signed.value.url;
      }
    }
    const favoriteRes = await repo.isFlyerFavorite(flyer.id);
    items.push({ ...flyer, previewUrl, downloadUrl, isFavorite: favoriteRes.ok && favoriteRes.value });
  }
  return ok(items);
}

/**
 * Returns a slim, client-safe library representation of the user's flyers without
 * shipping full `content` JSON blobs or pre-signing short-lived export download URLs.
 */
export async function listUserFlyerLibrary(
  options: FlyersServiceOptions = {},
): Promise<Result<FlyerLibraryItem[], AppError>> {
  ensureNonBrowser();
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;

  const state = options.state;
  const userId = authRes.value.user.id;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);
  const flyersRes = await repo.listFlyers(userId);
  if (!flyersRes.ok) return flyersRes;

  // Group exported versions in a single pass while keeping version history durable.
  const exportsByFlyerId = new Map<string, { count: number; latestVersion: number; latestAssetId: string }>();
  for (const flyer of flyersRes.value) {
    const versionsRes = await repo.listFlyerVersions(flyer.id);
    if (!versionsRes.ok) return versionsRes;
    for (const version of versionsRes.value) {
      if (!version.export_asset_id) continue;
      const current = exportsByFlyerId.get(version.flyer_id);
      if (!current) {
        exportsByFlyerId.set(version.flyer_id, {
          count: 1,
          latestVersion: version.version_number,
          latestAssetId: version.export_asset_id,
        });
      } else {
        current.count += 1;
        if (version.version_number >= current.latestVersion) {
          current.latestVersion = version.version_number;
          current.latestAssetId = version.export_asset_id;
        }
      }
    }
  }

  const items: FlyerLibraryItem[] = [];
  for (const flyer of flyersRes.value) {
    let previewUrl: string | null = null;
    if (flyer.preview_asset_id) {
      const signed = state
        ? createSignedDownloadUrl(userId, flyer.preview_asset_id, { dbState: state, expiresInSeconds: 1800 })
        : await createSupabaseSignedDownloadUrl(userId, flyer.preview_asset_id, 1800);
      if (signed.ok) previewUrl = signed.value.url;
    }

    const exportSummary = exportsByFlyerId.get(flyer.id);
    let latestExportExt: FlyerLibraryItem["latestExportExt"] = null;
    if (exportSummary) {
      const assetRes = await repo.getAsset(exportSummary.latestAssetId);
      if (assetRes.ok && !assetRes.value.deleted_at) {
        latestExportExt = extensionFromMimeType(assetRes.value.mime_type);
      }
    }

    const favoriteRes = await repo.isFlyerFavorite(flyer.id);

    items.push({
      id: flyer.id,
      title: flyer.title,
      headline: flyer.content.headline ?? "",
      businessName: flyer.content.businessName ?? "",
      template_id: flyer.template_id,
      format: flyer.format,
      status: flyer.status,
      created_at: flyer.created_at,
      updated_at: flyer.updated_at,
      previewUrl,
      hasExport: Boolean(exportSummary && latestExportExt),
      exportCount: exportSummary?.count ?? 0,
      latestExportExt,
      isFavorite: favoriteRes.ok && favoriteRes.value,
    });
  }

  return ok(items);
}

/**
 * Generates a fresh short-lived signed attachment download URL for a flyer's latest export.
 */
export async function getFlyerDownloadLink(
  flyerId: string,
  options: FlyersServiceOptions = {},
): Promise<Result<FlyerDownloadLink, AppError>> {
  ensureNonBrowser();
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;

  const state = options.state;
  const userId = authRes.value.user.id;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);
  const flyerRes = await repo.getFlyer(flyerId);
  if (!flyerRes.ok) return flyerRes;

  const versionsRes = await repo.listFlyerVersions(flyerId);
  if (!versionsRes.ok) return versionsRes;

  const latestExport = [...versionsRes.value]
    .reverse()
    .find((version) => Boolean(version.export_asset_id));
  if (!latestExport?.export_asset_id) {
    return err(
      createAppError(
        "NOT_FOUND",
        "This flyer has not been exported yet. Open it in the editor to export.",
      ),
    );
  }

  const assetRes = await repo.getAsset(latestExport.export_asset_id);
  if (!assetRes.ok || assetRes.value.deleted_at) {
    return err(createAppError("NOT_FOUND", "The exported file is no longer available."));
  }

  const signed = state
    ? createSignedDownloadUrl(userId, latestExport.export_asset_id, { dbState: state, expiresInSeconds: 300 })
    : await createSupabaseSignedDownloadUrl(userId, latestExport.export_asset_id, 300);
  if (!signed.ok) return signed;

  const ext = extensionFromMimeType(assetRes.value.mime_type);
  const filename = sanitizeDownloadFilename(flyerRes.value.title, ext);
  const downloadUrl = `${signed.value.url}&download=1&filename=${encodeURIComponent(filename)}`;

  return ok({
    downloadUrl,
    filename,
    expiresAtMs: signed.value.expiresAtMs,
  });
}

export async function duplicateFlyer(
  flyerId: string,
  options: FlyersServiceOptions = {},
): Promise<Result<FlyerRow, AppError>> {
  ensureNonBrowser();
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;

  const state = options.state;
  const userId = authRes.value.user.id;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);
  const sourceRes = await repo.getFlyer(flyerId);
  if (!sourceRes.ok) return sourceRes;
  const source = sourceRes.value;

  return repo.insertFlyer({
    user_id: userId,
    title: `${source.title} copy`.slice(0, 120),
    template_id: source.template_id,
    template_version: source.template_version,
    format: source.format,
    theme_id: source.theme_id,
    content: { ...source.content, productImageAssetIds: [...source.content.productImageAssetIds] },
    status: "draft",
    preview_asset_id: null,
  });
}

export async function deleteFlyer(
  flyerId: string,
  options: FlyersServiceOptions = {},
): Promise<Result<true, AppError>> {
  ensureNonBrowser();
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;

  const state = options.state;
  const storageState = options.storageState;
  const userId = authRes.value.user.id;
  const repo = getRuntimeRepository({ role: "authenticated", userId }, state);
  const sourceRes = await repo.getFlyer(flyerId);
  if (!sourceRes.ok) return sourceRes;

  const versionsRes = await repo.listFlyerVersions(flyerId);
  if (!versionsRes.ok) return versionsRes;
  const serviceRepo = getRuntimeRepository({ role: "service_role" }, state);
  const assetIds = new Set<string>();
  if (sourceRes.value.preview_asset_id) assetIds.add(sourceRes.value.preview_asset_id);
  for (const version of versionsRes.value) {
    if (version.preview_asset_id) assetIds.add(version.preview_asset_id);
    if (version.export_asset_id) assetIds.add(version.export_asset_id);
    if (state) state.flyerVersions.delete(version.id);
  }
  if (state) state.favoriteFlyers.delete(`${userId}:${flyerId}`);
  const deletedRes = await repo.deleteFlyer(flyerId);
  if (!deletedRes.ok) return deletedRes;
  for (const assetId of assetIds) {
    const assetRes = await serviceRepo.getAsset(assetId);
    if (assetRes.ok) {
      if (storageState) {
        storageState.storedObjects.delete(assetRes.value.bucket_path);
      } else {
        await getSupabaseAdminClient().storage.from(assetRes.value.bucket).remove([assetRes.value.bucket_path]);
      }
      await serviceRepo.deleteAsset(assetId);
    }
  }
  return ok(true);
}
