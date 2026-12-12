import { randomUUID } from "node:crypto";

import { readServerEnv } from "@/lib/env";
import { createAppError, type AppError } from "@/lib/errors";
import { err, ok, type Result } from "@/types/result";
import type {
  AssetRow,
  AnalyticsEventRow,
  AiRequestRow,
  AuditLogRow,
  BrandProfileRow,
  CreditLedgerRow,
  FlyerRow,
  FlyerVersionRow,
  FavoriteFlyerRow,
  PaymentRow,
  ProfileRow,
  RenderJobRow,
  SubscriptionRow,
  TemplateRow,
  WebhookEventRow,
} from "@/types/database";

export type DbActor =
  | { role: "anon" }
  | { role: "authenticated"; userId: string }
  | { role: "service_role" };

export type CoreDataStoreState = {
  profiles: Map<string, ProfileRow>;
  brandProfiles: Map<string, BrandProfileRow>;
  templates: Map<string, TemplateRow>;
  assets: Map<string, AssetRow>;
  flyers: Map<string, FlyerRow>;
  flyerVersions: Map<string, FlyerVersionRow>;
  favoriteFlyers: Map<string, FavoriteFlyerRow>;
  creditLedger: CreditLedgerRow[];
  payments: Map<string, PaymentRow>;
  subscriptions: Map<string, SubscriptionRow>;
  webhookEvents: Map<string, WebhookEventRow>;
  aiRequests: Map<string, AiRequestRow>;
  analyticsEvents: Map<string, AnalyticsEventRow>;
  auditLogs: Map<string, AuditLogRow>;
  renderJobs: Map<string, RenderJobRow>;
  userLocks: Map<string, Promise<void>>;
};

export function createCoreDataStoreState(): CoreDataStoreState {
  return {
    profiles: new Map(),
    brandProfiles: new Map(),
    templates: new Map(),
    assets: new Map(),
    flyers: new Map(),
    flyerVersions: new Map(),
    favoriteFlyers: new Map(),
    creditLedger: [],
    payments: new Map(),
    subscriptions: new Map(),
    webhookEvents: new Map(),
    aiRequests: new Map(),
    analyticsEvents: new Map(),
    auditLogs: new Map(),
    renderJobs: new Map(),
    userLocks: new Map(),
  };
}

const GLOBAL_CORE_STORE_KEY = "__sharpflyer_core_store_state__";
const globalForCoreStore = globalThis as unknown as {
  [GLOBAL_CORE_STORE_KEY]?: CoreDataStoreState;
};

let defaultStoreState: CoreDataStoreState =
  globalForCoreStore[GLOBAL_CORE_STORE_KEY] ?? createCoreDataStoreState();
globalForCoreStore[GLOBAL_CORE_STORE_KEY] = defaultStoreState;

export function getDefaultCoreDataStoreState(): CoreDataStoreState {
  return defaultStoreState;
}

export function resetDefaultCoreDataStoreState(): void {
  defaultStoreState = createCoreDataStoreState();
  globalForCoreStore[GLOBAL_CORE_STORE_KEY] = defaultStoreState;
}

function nowIso(): string {
  return new Date().toISOString();
}

function ensureNonBrowser(): void {
  if (typeof window !== "undefined") {
    throw new Error("Database client cannot be used in browser code.");
  }
}

function forbidCrossUser(actor: DbActor, targetUserId: string): Result<true, AppError> {
  if (actor.role === "service_role") return ok(true);
  if (actor.role === "authenticated" && actor.userId === targetUserId) return ok(true);
  return err(createAppError("FORBIDDEN", "You do not have permission to access this item."));
}

/**
 * RLS-enforcing repository for core tables (`profiles`, `brand_profiles`, `templates`, `assets`, `flyers`, `flyer_versions`).
 * Mirrors the exact PostgreSQL constraints and RLS policies in `20261116000001_core_schema.sql`.
 */
export class CoreRepository {
  private readonly state: CoreDataStoreState;
  private readonly actor: DbActor;

  constructor(actor: DbActor, state: CoreDataStoreState = defaultStoreState) {
    ensureNonBrowser();
    this.actor = actor;
    this.state = state;
  }

  // --- profiles ---
  getProfile(userId: string): Result<ProfileRow, AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;

    const row = this.state.profiles.get(userId);
    if (!row) return err(createAppError("NOT_FOUND", "We could not find that item."));
    return ok({ ...row });
  }

  /** Counts registered user profiles (server-only, used by the admin dashboard). */
  countProfiles(): Result<number, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can count profiles."));
    }
    return ok(this.state.profiles.size);
  }

  insertProfile(
    input: Pick<ProfileRow, "id"> &
      Partial<Omit<ProfileRow, "id" | "created_at" | "updated_at">>,
  ): Result<ProfileRow, AppError> {
    const allowed = forbidCrossUser(this.actor, input.id);
    if (!allowed.ok) return allowed;

    if (this.state.profiles.has(input.id)) {
      return err(createAppError("VALIDATION_FAILED", "Profile already exists."));
    }

    const isService = this.actor.role === "service_role";
    const timestamp = nowIso();
    const row: ProfileRow = {
      id: input.id,
      business_name_default: input.business_name_default ?? null,
      business_type: input.business_type ?? null,
      onboarding_state: input.onboarding_state ?? "not_started",
      theme_preference: input.theme_preference ?? "light",
      // Trigger protect_profile_privileged_columns enforces false for non-service-role
      is_admin: isService ? Boolean(input.is_admin) : false,
      starter_credits_granted: isService ? Boolean(input.starter_credits_granted) : false,
      created_at: timestamp,
      updated_at: timestamp,
    };

    this.state.profiles.set(row.id, row);
    return ok({ ...row });
  }

  updateProfile(
    userId: string,
    patch: Partial<Omit<ProfileRow, "id" | "created_at" | "updated_at">>,
  ): Result<ProfileRow, AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;

    const existing = this.state.profiles.get(userId);
    if (!existing) return err(createAppError("NOT_FOUND", "We could not find that item."));

    const isService = this.actor.role === "service_role";
    const updated: ProfileRow = {
      ...existing,
      business_name_default:
        patch.business_name_default !== undefined
          ? patch.business_name_default
          : existing.business_name_default,
      business_type: patch.business_type !== undefined ? patch.business_type : existing.business_type,
      onboarding_state: patch.onboarding_state ?? existing.onboarding_state,
      theme_preference: patch.theme_preference ?? existing.theme_preference,
      is_admin: isService && patch.is_admin !== undefined ? patch.is_admin : existing.is_admin,
      starter_credits_granted:
        isService && patch.starter_credits_granted !== undefined
          ? patch.starter_credits_granted
          : existing.starter_credits_granted,
      updated_at: nowIso(),
    };

    this.state.profiles.set(userId, updated);
    return ok({ ...updated });
  }

  // --- user-owned flyer and asset listings ---
  listFlyers(userId: string, options?: { includeDeleted?: boolean }): Result<FlyerRow[], AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;

    const rows = Array.from(this.state.flyers.values())
      .filter((row) => row.user_id === userId && (options?.includeDeleted || !row.deleted_at))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((row) => ({ ...row }));
    return ok(rows);
  }

  listAssets(userId: string, options?: { kind?: AssetRow["kind"] }): Result<AssetRow[], AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;

    const rows = Array.from(this.state.assets.values())
      .filter((row) => row.user_id === userId && !row.deleted_at && (!options?.kind || row.kind === options.kind))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((row) => ({ ...row }));
    return ok(rows);
  }

  // --- templates ---
  listTemplates(options?: { category?: string; includeUnpublished?: boolean }): Result<TemplateRow[], AppError> {
    const canSeeAll = this.actor.role === "service_role" && options?.includeUnpublished;
    const latest = new Map<string, TemplateRow>();
    for (const row of Array.from(this.state.templates.values()).filter((candidate) => {
      if (!canSeeAll && candidate.status !== "published") return false;
      if (options?.category && candidate.category !== options.category) return false;
      return true;
    })) {
      const current = latest.get(row.id);
      if (!current || row.version > current.version) latest.set(row.id, row);
    }
    const rows = Array.from(latest.values()).filter((row) => {
      if (!canSeeAll && row.status !== "published") return false;
      if (options?.category && row.category !== options.category) return false;
      return true;
    });
    return ok(rows.map((r) => ({ ...r })));
  }

  upsertTemplate(
    input: Omit<TemplateRow, "created_at" | "updated_at">,
  ): Result<TemplateRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can modify templates."));
    }
    const key = `${input.id}@${input.version}`;
    const existing = this.state.templates.get(key);
    if (existing && existing.status === "published" && existing.definition_hash !== input.definition_hash) {
      return err(
        createAppError("VALIDATION_FAILED", `Published template ${key} is immutable and cannot be changed in place.`),
      );
    }
    const timestamp = nowIso();
    const row: TemplateRow = {
      ...input,
      created_at: existing?.created_at ?? timestamp,
      updated_at: timestamp,
    };
    this.state.templates.set(key, row);
    return ok({ ...row });
  }

  updateTemplateStatus(templateId: string, version: number, status: TemplateRow["status"]): Result<TemplateRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only admins can change template status."));
    }
    const key = `${templateId}@${version}`;
    const existing = this.state.templates.get(key);
    if (!existing) return err(createAppError("NOT_FOUND", "We could not find that template."));
    const updated = { ...existing, status, updated_at: nowIso() };
    this.state.templates.set(key, updated);
    return ok({ ...updated });
  }

  // --- assets ---
  insertAsset(
    input: Omit<AssetRow, "id" | "created_at" | "deleted_at"> & { id?: string },
  ): Result<AssetRow, AppError> {
    const allowed = forbidCrossUser(this.actor, input.user_id);
    if (!allowed.ok) return allowed;

    const row: AssetRow = {
      ...input,
      id: input.id ?? randomUUID(),
      deleted_at: null,
      created_at: nowIso(),
    };
    this.state.assets.set(row.id, row);
    return ok({ ...row });
  }

  getAsset(assetId: string): Result<AssetRow, AppError> {
    const row = this.state.assets.get(assetId);
    if (!row) return err(createAppError("NOT_FOUND", "We could not find that item."));
    const allowed = forbidCrossUser(this.actor, row.user_id);
    if (!allowed.ok) return allowed;
    return ok({ ...row });
  }

  deleteAsset(assetId: string): Result<AssetRow, AppError> {
    const row = this.state.assets.get(assetId);
    if (!row) return err(createAppError("NOT_FOUND", "We could not find that item."));
    const allowed = forbidCrossUser(this.actor, row.user_id);
    if (!allowed.ok) return allowed;
    this.state.assets.delete(assetId);
    return ok({ ...row });
  }

  // --- brand_profiles ---
  upsertBrandProfile(
    input: Omit<BrandProfileRow, "id" | "created_at" | "updated_at">,
  ): Result<BrandProfileRow, AppError> {
    const allowed = forbidCrossUser(this.actor, input.user_id);
    if (!allowed.ok) return allowed;

    if (!/^\+[1-9][0-9]{6,14}$/.test(input.phone_e164)) {
      return err(createAppError("VALIDATION_FAILED", "Phone number must be stored in E.164 format."));
    }

    const existing = this.state.brandProfiles.get(input.user_id);
    const timestamp = nowIso();
    const row: BrandProfileRow = {
      ...input,
      id: existing?.id ?? randomUUID(),
      created_at: existing?.created_at ?? timestamp,
      updated_at: timestamp,
    };
    this.state.brandProfiles.set(input.user_id, row);
    return ok({ ...row });
  }

  getBrandProfile(userId: string): Result<BrandProfileRow, AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;
    const row = this.state.brandProfiles.get(userId);
    if (!row) return err(createAppError("NOT_FOUND", "We could not find that item."));
    return ok({ ...row });
  }

  // --- flyers ---
  insertFlyer(
    input: Omit<FlyerRow, "id" | "created_at" | "updated_at" | "deleted_at"> & { id?: string },
  ): Result<FlyerRow, AppError> {
    const allowed = forbidCrossUser(this.actor, input.user_id);
    if (!allowed.ok) return allowed;

    const timestamp = nowIso();
    const row: FlyerRow = {
      ...input,
      id: input.id ?? randomUUID(),
      deleted_at: null,
      created_at: timestamp,
      updated_at: timestamp,
    };
    this.state.flyers.set(row.id, row);
    return ok({ ...row });
  }

  getFlyer(flyerId: string): Result<FlyerRow, AppError> {
    const row = this.state.flyers.get(flyerId);
    if (!row) return err(createAppError("NOT_FOUND", "We could not find that item."));
    const allowed = forbidCrossUser(this.actor, row.user_id);
    if (!allowed.ok) return allowed;
    return ok({ ...row });
  }

  updateFlyer(
    flyerId: string,
    patch: Partial<Pick<FlyerRow, "title" | "format" | "theme_id" | "content" | "status" | "preview_asset_id" | "deleted_at">>,
  ): Result<FlyerRow, AppError> {
    const existing = this.state.flyers.get(flyerId);
    if (!existing) return err(createAppError("NOT_FOUND", "We could not find that item."));
    const allowed = forbidCrossUser(this.actor, existing.user_id);
    if (!allowed.ok) return allowed;

    const updated: FlyerRow = {
      ...existing,
      ...patch,
      // template_id and template_version are pinned and never mutated on update
      template_id: existing.template_id,
      template_version: existing.template_version,
      updated_at: nowIso(),
    };
    this.state.flyers.set(flyerId, updated);
    return ok({ ...updated });
  }

  deleteFlyer(flyerId: string): Result<FlyerRow, AppError> {
    const existing = this.state.flyers.get(flyerId);
    if (!existing) return err(createAppError("NOT_FOUND", "We could not find that item."));
    const allowed = forbidCrossUser(this.actor, existing.user_id);
    if (!allowed.ok) return allowed;
    this.state.flyers.delete(flyerId);
    this.state.favoriteFlyers.delete(`${existing.user_id}:${flyerId}`);
    return ok({ ...existing });
  }

  setFlyerFavorite(flyerId: string, favorite: boolean): Result<boolean, AppError> {
    const flyer = this.state.flyers.get(flyerId);
    if (!flyer) return err(createAppError("NOT_FOUND", "We could not find that flyer."));
    const allowed = forbidCrossUser(this.actor, flyer.user_id);
    if (!allowed.ok) return allowed;
    const key = `${flyer.user_id}:${flyerId}`;
    if (favorite) {
      this.state.favoriteFlyers.set(key, {
        user_id: flyer.user_id,
        flyer_id: flyerId,
        created_at: this.state.favoriteFlyers.get(key)?.created_at ?? nowIso(),
      });
    } else {
      this.state.favoriteFlyers.delete(key);
    }
    return ok(favorite);
  }

  isFlyerFavorite(flyerId: string): Result<boolean, AppError> {
    const flyer = this.state.flyers.get(flyerId);
    if (!flyer) return err(createAppError("NOT_FOUND", "We could not find that flyer."));
    const allowed = forbidCrossUser(this.actor, flyer.user_id);
    if (!allowed.ok) return allowed;
    return ok(this.state.favoriteFlyers.has(`${flyer.user_id}:${flyerId}`));
  }

  // --- flyer_versions (immutable snapshots; server-only insert, user select own) ---
  insertFlyerVersion(
    input: Omit<FlyerVersionRow, "id" | "created_at"> & { id?: string },
  ): Result<FlyerVersionRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(
        createAppError("FORBIDDEN", "Flyer versions can only be created by server export functions."),
      );
    }
    const row: FlyerVersionRow = {
      ...input,
      preview_asset_id: input.preview_asset_id ?? null,
      id: input.id ?? randomUUID(),
      created_at: nowIso(),
    };
    this.state.flyerVersions.set(row.id, row);
    return ok({ ...row });
  }

  getFlyerVersion(versionId: string): Result<FlyerVersionRow, AppError> {
    const row = this.state.flyerVersions.get(versionId);
    if (!row) return err(createAppError("NOT_FOUND", "We could not find that item."));
    const allowed = forbidCrossUser(this.actor, row.user_id);
    if (!allowed.ok) return allowed;
    return ok({ ...row });
  }

  listFlyerVersions(flyerId: string): Result<FlyerVersionRow[], AppError> {
    const flyer = this.state.flyers.get(flyerId);
    if (!flyer) return err(createAppError("NOT_FOUND", "We could not find that item."));
    const allowed = forbidCrossUser(this.actor, flyer.user_id);
    if (!allowed.ok) return allowed;

    const versions = Array.from(this.state.flyerVersions.values())
      .filter((v) => v.flyer_id === flyerId)
      .sort((a, b) => a.version_number - b.version_number)
      .map((v) => ({ ...v }));
    return ok(versions);
  }

  attachFlyerVersionExportAsset(
    versionId: string,
    exportAssetId: string,
  ): Result<FlyerVersionRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(
        createAppError("FORBIDDEN", "Only server export functions can attach export assets."),
      );
    }
    const existing = this.state.flyerVersions.get(versionId);
    if (!existing) return err(createAppError("NOT_FOUND", "We could not find that item."));
    const updated: FlyerVersionRow = {
      ...existing,
      export_asset_id: exportAssetId,
    };
    this.state.flyerVersions.set(versionId, updated);
    return ok({ ...updated });
  }

  updateFlyerVersion(): Result<never, AppError> {
    return err(
      createAppError("FORBIDDEN", "flyer_versions rows are immutable snapshots and cannot be updated."),
    );
  }

  // --- AI request audit and cost records ---
  insertAiRequest(
    input: Omit<AiRequestRow, "id" | "created_at"> & { id?: string },
  ): Result<AiRequestRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can record AI requests."));
    }
    const row: AiRequestRow = {
      ...input,
      id: input.id ?? randomUUID(),
      created_at: nowIso(),
    };
    this.state.aiRequests.set(row.id, row);
    return ok({ ...row });
  }

  listAiRequests(
    userId: string,
    options?: { kind?: AiRequestRow["kind"]; since?: string },
  ): Result<AiRequestRow[], AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;
    return ok(
      Array.from(this.state.aiRequests.values())
        .filter((row) => row.user_id === userId)
        .filter((row) => !options?.kind || row.kind === options.kind)
        .filter((row) => !options?.since || row.created_at >= options.since)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((row) => ({ ...row })),
    );
  }

  /** Lists all AI requests newest-first (server-only, used for admin cost/alert summaries). */
  listAllAiRequests(): Result<AiRequestRow[], AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can read all AI requests."));
    }
    return ok(
      Array.from(this.state.aiRequests.values())
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((row) => ({ ...row })),
    );
  }

  // --- analytics, audit, and render observability ---
  insertAnalyticsEvent(
    input: Omit<AnalyticsEventRow, "id" | "created_at"> & { id?: string },
  ): Result<AnalyticsEventRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can record analytics events."));
    }
    const row: AnalyticsEventRow = { ...input, id: input.id ?? randomUUID(), created_at: nowIso() };
    this.state.analyticsEvents.set(row.id, row);
    return ok({ ...row });
  }

  listAnalyticsEvents(userId: string): Result<AnalyticsEventRow[], AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;
    return ok(
      Array.from(this.state.analyticsEvents.values())
        .filter((row) => row.user_id === userId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((row) => ({ ...row })),
    );
  }

  /** Lists all analytics events newest-first (server-only, used for admin KPI summaries). */
  listAllAnalyticsEvents(): Result<AnalyticsEventRow[], AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can read all analytics events."));
    }
    return ok(
      Array.from(this.state.analyticsEvents.values())
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((row) => ({ ...row })),
    );
  }

  insertAuditLog(
    input: Omit<AuditLogRow, "id" | "created_at"> & { id?: string },
  ): Result<AuditLogRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can record audit logs."));
    }
    const row: AuditLogRow = { ...input, id: input.id ?? randomUUID(), created_at: nowIso() };
    this.state.auditLogs.set(row.id, row);
    return ok({ ...row });
  }

  listAuditLogs(): Result<AuditLogRow[], AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only admins can read audit logs."));
    }
    return ok(
      Array.from(this.state.auditLogs.values())
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((row) => ({ ...row })),
    );
  }

  insertRenderJob(
    input: Omit<RenderJobRow, "id" | "created_at"> & { id?: string },
  ): Result<RenderJobRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can record render jobs."));
    }
    const existing = Array.from(this.state.renderJobs.values()).find((row) => row.job_id === input.job_id);
    if (existing) return ok({ ...existing });
    const row: RenderJobRow = { ...input, id: input.id ?? randomUUID(), created_at: nowIso() };
    this.state.renderJobs.set(row.id, row);
    return ok({ ...row });
  }

  listRenderJobs(userId?: string): Result<RenderJobRow[], AppError> {
    if (this.actor.role !== "service_role" && (!userId || this.actor.role !== "authenticated" || this.actor.userId !== userId)) {
      return err(createAppError("FORBIDDEN", "You do not have permission to access render jobs."));
    }
    return ok(
      Array.from(this.state.renderJobs.values())
        .filter((row) => !userId || row.user_id === userId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((row) => ({ ...row })),
    );
  }

  // --- payments, subscriptions, and webhook events ---
  insertPayment(
    input: Omit<PaymentRow, "id" | "created_at" | "updated_at"> & { id?: string },
  ): Result<PaymentRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can create payments."));
    }
    if (Array.from(this.state.payments.values()).some((row) => row.provider_reference === input.provider_reference)) {
      return err(createAppError("VALIDATION_FAILED", "A payment with this reference already exists."));
    }

    const timestamp = nowIso();
    const row: PaymentRow = {
      ...input,
      id: input.id ?? randomUUID(),
      created_at: timestamp,
      updated_at: timestamp,
    };
    this.state.payments.set(row.id, row);
    return ok({ ...row });
  }

  getPayment(paymentId: string): Result<PaymentRow, AppError> {
    const row = this.state.payments.get(paymentId);
    if (!row) return err(createAppError("NOT_FOUND", "We could not find that payment."));
    const allowed = forbidCrossUser(this.actor, row.user_id);
    if (!allowed.ok) return allowed;
    return ok({ ...row });
  }

  getPaymentByReference(providerReference: string): Result<PaymentRow, AppError> {
    const row = Array.from(this.state.payments.values()).find(
      (candidate) => candidate.provider_reference === providerReference,
    );
    if (!row) return err(createAppError("NOT_FOUND", "We could not find that payment."));
    const allowed = forbidCrossUser(this.actor, row.user_id);
    if (!allowed.ok) return allowed;
    return ok({ ...row });
  }

  listPayments(userId: string): Result<PaymentRow[], AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;

    return ok(
      Array.from(this.state.payments.values())
        .filter((row) => row.user_id === userId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((row) => ({ ...row })),
    );
  }

  updatePayment(
    paymentId: string,
    patch: Partial<Pick<PaymentRow, "status" | "checkout_url" | "failure_reason" | "provider_payload" | "paid_at">>,
  ): Result<PaymentRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can update payments."));
    }
    const existing = this.state.payments.get(paymentId);
    if (!existing) return err(createAppError("NOT_FOUND", "We could not find that payment."));
    const updated: PaymentRow = { ...existing, ...patch, updated_at: nowIso() };
    this.state.payments.set(paymentId, updated);
    return ok({ ...updated });
  }

  insertSubscription(
    input: Omit<SubscriptionRow, "id" | "created_at" | "updated_at"> & { id?: string },
  ): Result<SubscriptionRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can create subscriptions."));
    }
    const existing = Array.from(this.state.subscriptions.values()).find(
      (row) => row.user_id === input.user_id && row.plan_id === input.plan_id && row.status !== "cancelled",
    );
    if (existing) return ok({ ...existing });

    const timestamp = nowIso();
    const row: SubscriptionRow = {
      ...input,
      id: input.id ?? randomUUID(),
      created_at: timestamp,
      updated_at: timestamp,
    };
    this.state.subscriptions.set(row.id, row);
    return ok({ ...row });
  }

  getSubscription(userId: string): Result<SubscriptionRow | null, AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;
    const row = Array.from(this.state.subscriptions.values())
      .filter((candidate) => candidate.user_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
    return ok(row ? { ...row } : null);
  }

  /** Looks up a subscription by Paystack subscription code for webhook lifecycle updates. */
  getSubscriptionByProviderReference(providerReference: string): Result<SubscriptionRow | null, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can look up subscriptions by provider reference."));
    }
    const row = Array.from(this.state.subscriptions.values()).find(
      (candidate) => candidate.provider_reference === providerReference,
    );
    return ok(row ? { ...row } : null);
  }

  updateSubscription(
    subscriptionId: string,
    patch: Partial<Omit<SubscriptionRow, "id" | "user_id" | "created_at" | "updated_at">>,
  ): Result<SubscriptionRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can update subscriptions."));
    }
    const existing = this.state.subscriptions.get(subscriptionId);
    if (!existing) return err(createAppError("NOT_FOUND", "We could not find that subscription."));
    const updated: SubscriptionRow = { ...existing, ...patch, updated_at: nowIso() };
    this.state.subscriptions.set(subscriptionId, updated);
    return ok({ ...updated });
  }

  insertWebhookEvent(
    input: Omit<WebhookEventRow, "id" | "received_at" | "processed_at"> & { id?: string },
  ): Result<WebhookEventRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can record webhook events."));
    }
    const existing = Array.from(this.state.webhookEvents.values()).find(
      (row) => row.provider === input.provider && row.event_id === input.event_id,
    );
    if (existing) return ok({ ...existing });

    const row: WebhookEventRow = {
      ...input,
      id: input.id ?? randomUUID(),
      received_at: nowIso(),
      processed_at: null,
    };
    this.state.webhookEvents.set(row.id, row);
    return ok({ ...row });
  }

  getWebhookEvent(provider: WebhookEventRow["provider"], eventId: string): Result<WebhookEventRow | null, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can read webhook events."));
    }
    const row = Array.from(this.state.webhookEvents.values()).find(
      (candidate) => candidate.provider === provider && candidate.event_id === eventId,
    );
    return ok(row ? { ...row } : null);
  }

  updateWebhookEvent(
    webhookEventId: string,
    patch: Partial<Pick<WebhookEventRow, "status" | "processed_at">>,
  ): Result<WebhookEventRow, AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can update webhook events."));
    }
    const existing = this.state.webhookEvents.get(webhookEventId);
    if (!existing) return err(createAppError("NOT_FOUND", "We could not find that webhook event."));
    const updated: WebhookEventRow = { ...existing, ...patch };
    this.state.webhookEvents.set(webhookEventId, updated);
    return ok({ ...updated });
  }

  /** Lists recent payment webhook events (server-only, used by observability alerts). */
  listAllWebhookEvents(): Result<WebhookEventRow[], AppError> {
    if (this.actor.role !== "service_role") {
      return err(createAppError("FORBIDDEN", "Only the server can read webhook events."));
    }
    return ok(
      Array.from(this.state.webhookEvents.values())
        .sort((a, b) => b.received_at.localeCompare(a.received_at))
        .map((row) => ({ ...row })),
    );
  }

  /**
   * Deletes mutable user workspace data (flyers, versions, favorites, assets, brand profile, AI logs)
   * and anonymizes the profile while preserving append-only financial history (`credit_ledger`, `payments`).
   */
  deleteUserWorkspaceData(userId: string): Result<{ deletedAssets: AssetRow[] }, AppError> {
    const allowed = forbidCrossUser(this.actor, userId);
    if (!allowed.ok) return allowed;

    const deletedAssets: AssetRow[] = [];
    for (const [assetId, asset] of this.state.assets.entries()) {
      if (asset.user_id === userId) {
        deletedAssets.push({ ...asset });
        this.state.assets.delete(assetId);
      }
    }
    for (const [versionId, version] of this.state.flyerVersions.entries()) {
      if (version.user_id === userId) this.state.flyerVersions.delete(versionId);
    }
    for (const [flyerId, flyer] of this.state.flyers.entries()) {
      if (flyer.user_id === userId) this.state.flyers.delete(flyerId);
    }
    for (const [favoriteKey, favorite] of this.state.favoriteFlyers.entries()) {
      if (favorite.user_id === userId) this.state.favoriteFlyers.delete(favoriteKey);
    }
    for (const [subscriptionId, subscription] of this.state.subscriptions.entries()) {
      if (subscription.user_id === userId && subscription.status !== "cancelled") {
        this.state.subscriptions.set(subscriptionId, {
          ...subscription,
          status: "cancelled",
          cancel_at_period_end: true,
          updated_at: nowIso(),
        });
      }
    }
    for (const [requestId, request] of this.state.aiRequests.entries()) {
      if (request.user_id === userId) this.state.aiRequests.delete(requestId);
    }
    this.state.brandProfiles.delete(userId);
    const existingProfile = this.state.profiles.get(userId);
    if (existingProfile) {
      this.state.profiles.set(userId, {
        ...existingProfile,
        business_name_default: null,
        business_type: null,
        onboarding_state: "not_started",
        is_admin: false,
        // Keep starter_credits_granted=true so re-authentication cannot claim duplicate starter credits.
        starter_credits_granted: true,
        updated_at: nowIso(),
      });
    }
    return ok({ deletedAssets });
  }
}

/**
 * Server-side Supabase REST/RPC helper using standard `fetch`.
 * Uses the user's JWT when provided, or the service-role key exclusively on the server.
 */
export async function callSupabaseRpc<T>(
  fnName: string,
  args: Record<string, unknown>,
  options?: { useServiceRole?: boolean; accessToken?: string },
): Promise<Result<T, AppError>> {
  ensureNonBrowser();
  const env = readServerEnv();
  const apiKey = options?.useServiceRole ? env.SUPABASE_SERVICE_ROLE_KEY : env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const bearer = options?.useServiceRole
    ? env.SUPABASE_SERVICE_ROLE_KEY
    : (options?.accessToken ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  try {
    const response = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: apiKey,
        Authorization: `Bearer ${bearer}`,
      },
      body: JSON.stringify(args),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      if (errorBody.includes("insufficient_credits")) {
        return err(createAppError("INSUFFICIENT_CREDITS"));
      }
      if (errorBody.includes("payment_amount_mismatch") || errorBody.includes("payment_not_pending")) {
        return err(createAppError("PAYMENT_FAILED"));
      }
      return err(createAppError("INTERNAL"));
    }

    const data = (await response.json()) as T;
    return ok(data);
  } catch {
    return err(createAppError("INTERNAL"));
  }
}
