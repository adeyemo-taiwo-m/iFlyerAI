import type { AppError } from "@/lib/errors";
import {
  computeTemplateDefinitionHash,
  createUploadedFlyerTemplate,
  UPLOADED_FLYER_TEMPLATES,
} from "@/lib/uploaded-flyer-catalog";
import type { FlyerFormat } from "@/schemas/format";
import type { Template } from "@/schemas/template";
import {
  CoreRepository,
  getDefaultCoreDataStoreState,
  type CoreDataStoreState,
} from "@/server/db/client";
import { loadTemplate, type LoadedTemplate } from "@/server/templates/load";
import type { TemplateRow } from "@/types/database";
import { ok, type Result } from "@/types/result";

export { loadTemplate, type LoadedTemplate } from "@/server/templates/load";

export type TemplateSummary = {
  id: string;
  version: number;
  title: string;
  category: string;
  tags: string[];
  style: string;
  formats: FlyerFormat[];
  palettes: Template["palettes"];
  license: Template["meta"]["license"];
  definitionHash: string;
  imageSrc: string;
  thumbnailSrc: string;
  previewSrc: string;
  objectPositionClass: string;
  naturalWidth: number;
  naturalHeight: number;
};

export type ListTemplatesFilters = {
  category?: string;
  search?: string;
  format?: FlyerFormat;
};

/**
 * Registers the uploaded flyer catalog in the in-memory metadata store.
 * The app catalog is backed by curated flyer artwork and structured region definitions.
 */
export async function syncTemplates(options?: {
  state?: CoreDataStoreState;
}): Promise<Result<TemplateRow[], AppError>> {
  const state = options?.state ?? getDefaultCoreDataStoreState();

  const serviceRepo = new CoreRepository({ role: "service_role" }, state);
  const synced: TemplateRow[] = [];

  for (const entry of UPLOADED_FLYER_TEMPLATES) {
    const template = createUploadedFlyerTemplate(entry);
    const { meta, formats } = template;
    const definitionHash = computeTemplateDefinitionHash(template, entry.assetPath);
    const upsertRes = serviceRepo.upsertTemplate({
      id: meta.id,
      version: meta.version,
      title: meta.title,
      category: meta.category,
      tags: meta.tags,
      style: meta.style,
      formats: Object.keys(formats) as FlyerFormat[],
      status: "published",
      license: meta.license,
      definition_hash: definitionHash,
    });
    if (!upsertRes.ok) return upsertRes;
    synced.push(upsertRes.value);
  }

  return ok(synced);
}

/**
 * Lists published templates with optional filtering by `category`, `search` (title, category, tags), and `format`.
 */
export async function listTemplates(
  filters: ListTemplatesFilters = {},
  _options?: { state?: CoreDataStoreState },
): Promise<Result<TemplateSummary[], AppError>> {
  void _options;
  const normalizedCategory = filters.category?.trim().toLowerCase();
  const normalizedSearch = filters.search?.trim().toLowerCase();
  const summaries: TemplateSummary[] = [];
  for (const entry of UPLOADED_FLYER_TEMPLATES) {
    const template = createUploadedFlyerTemplate(entry);
    const { meta, formats, palettes } = template;
    const supportedFormats = Object.keys(formats) as FlyerFormat[];

    if (normalizedCategory && meta.category.toLowerCase() !== normalizedCategory) {
      continue;
    }

    if (filters.format && !supportedFormats.includes(filters.format)) {
      continue;
    }

    if (normalizedSearch) {
      const haystack = [meta.title, meta.category, meta.style, ...meta.tags]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedSearch)) {
        continue;
      }
    }

    summaries.push({
      id: meta.id,
      version: meta.version,
      title: meta.title,
      category: meta.category,
      tags: meta.tags,
      style: meta.style,
      formats: supportedFormats,
      palettes,
      license: meta.license,
      definitionHash: computeTemplateDefinitionHash(template, entry.assetPath),
      imageSrc: encodeURI(entry.thumbnailSrc),
      thumbnailSrc: encodeURI(entry.thumbnailSrc),
      previewSrc: encodeURI(entry.previewSrc),
      objectPositionClass: entry.objectPositionClass,
      naturalWidth: entry.naturalWidth,
      naturalHeight: entry.naturalHeight,
    });
  }

  return ok(summaries);
}

/**
 * Loads a single validated template by ID.
 */
export async function getTemplate(
  templateId: string,
): Promise<Result<LoadedTemplate, AppError>> {
  return loadTemplate(templateId);
}
