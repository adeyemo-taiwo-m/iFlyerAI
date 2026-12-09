import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";

import {
  computeTemplateDefinitionHash,
  createUploadedFlyerTemplate,
  UPLOADED_FLYER_TEMPLATES,
} from "@/lib/uploaded-flyer-catalog";
import { FORMAT_VALUES } from "@/schemas/format";
import { TemplateSchema } from "@/schemas/template";
import { CoreRepository, createCoreDataStoreState } from "@/server/db/client";
import { getTemplate, listTemplates, syncTemplates } from "@/server/templates";

describe("Step 3.5: Template sync, listing, filtering, and immutability", () => {
  let state = createCoreDataStoreState();

  beforeEach(() => {
    state = createCoreDataStoreState();
  });

  it("keeps every catalog entry backed by checked-in master artwork, <= 80 KB 4:5 thumbnail, and <= 200 KB preview", async () => {
    for (const entry of UPLOADED_FLYER_TEMPLATES) {
      const masterPath = resolve(process.cwd(), entry.assetPath);
      const thumbPath = resolve(process.cwd(), "public", entry.thumbnailSrc.replace(/^\//, ""));
      const previewPath = resolve(process.cwd(), "public", entry.previewSrc.replace(/^\//, ""));

      expect(existsSync(masterPath), `missing master for ${entry.id}`).toBe(true);
      expect(existsSync(thumbPath), `missing thumbnail for ${entry.id}`).toBe(true);
      expect(existsSync(previewPath), `missing preview for ${entry.id}`).toBe(true);

      expect(statSync(thumbPath).size, `thumbnail > 80KB for ${entry.id}`).toBeLessThanOrEqual(80 * 1024);
      expect(statSync(previewPath).size, `preview > 200KB for ${entry.id}`).toBeLessThanOrEqual(200 * 1024);

      const thumbMeta = await sharp(thumbPath).metadata();
      expect({ width: thumbMeta.width, height: thumbMeta.height }).toEqual({ width: 480, height: 600 });
    }
  });

  it("defines valid per-format safe-area regions, curated palettes, template-specific fields, and rich licenses", () => {
    const distinctPrimaryColors = new Set<string>();

    for (const entry of UPLOADED_FLYER_TEMPLATES) {
      const template = createUploadedFlyerTemplate(entry);
      expect(TemplateSchema.safeParse(template).success, `invalid schema for ${entry.id}`).toBe(true);
      expect(template.palettes.length).toBeGreaterThanOrEqual(2);
      expect(template.meta.license.source).toMatch(/^https:\/\//);
      expect(template.meta.license.fonts).toContain("Inter");

      distinctPrimaryColors.add(template.palettes[0]!.roles.primary!);

      for (const format of FORMAT_VALUES) {
        const formatDef = template.formats[format]!;
        const regions = template.regions[format]!;
        expect(Object.keys(regions).length).toBeGreaterThanOrEqual(7);

        for (const [regionKey, region] of Object.entries(regions)) {
          expect(region.x, `${entry.id}.${format}.${regionKey}.x`).toBeGreaterThanOrEqual(formatDef.safeArea);
          expect(region.y, `${entry.id}.${format}.${regionKey}.y`).toBeGreaterThanOrEqual(formatDef.safeArea);
          expect(region.x + region.w, `${entry.id}.${format}.${regionKey}.right`).toBeLessThanOrEqual(
            formatDef.width - formatDef.safeArea,
          );
          expect(region.y + region.h, `${entry.id}.${format}.${regionKey}.bottom`).toBeLessThanOrEqual(
            formatDef.height - formatDef.safeArea,
          );
        }
      }
    }

    // Multiple distinct template palettes across the catalog rather than one shared default
    expect(distinctPrimaryColors.size).toBeGreaterThanOrEqual(6);
  });

  it("computes a structural definitionHash that detects template definition changes", () => {
    const entry = UPLOADED_FLYER_TEMPLATES[0]!;
    const original = createUploadedFlyerTemplate(entry);
    const modified = createUploadedFlyerTemplate(entry);
    modified.palettes[0]!.roles.primary = "#000000";

    expect(computeTemplateDefinitionHash(original, entry.assetPath)).not.toBe(
      computeTemplateDefinitionHash(modified, entry.assetPath),
    );
  });

  it("syncs the versioned template catalog into the database state", async () => {
    const synced = await syncTemplates({ state });
    expect(synced.ok).toBe(true);
    if (!synced.ok) return;

    expect(synced.value).toHaveLength(15);
    expect(new Set(synced.value.map((t) => t.id)).size).toBe(15);
  });

  it("lists and filters templates by category, search query, and format", async () => {
    const all = await listTemplates({}, { state });
    expect(all.ok).toBe(true);
    if (!all.ok) return;
    expect(all.value).toHaveLength(15);
    expect(all.value.every((t) => t.thumbnailSrc.startsWith("/flyers-thumbs/"))).toBe(true);
    expect(all.value.every((t) => t.previewSrc.startsWith("/flyers-previews/"))).toBe(true);

    const businessOnly = await listTemplates({ category: "business" }, { state });
    expect(businessOnly.ok).toBe(true);
    if (businessOnly.ok) expect(businessOnly.value).toHaveLength(8);

    const fashionOnly = await listTemplates({ category: "fashion" }, { state });
    expect(fashionOnly.ok).toBe(true);
    if (fashionOnly.ok) expect(fashionOnly.value).toHaveLength(0);

    const searchSolar = await listTemplates({ search: "solar" }, { state });
    expect(searchSolar.ok).toBe(true);
    if (searchSolar.ok) {
      expect(searchSolar.value).toHaveLength(5);
      expect(searchSolar.value.map((template) => template.id)).toContain("uploaded-solar-energy");
    }

    const statusFormat = await listTemplates({ format: "status" }, { state });
    expect(statusFormat.ok).toBe(true);
    if (statusFormat.ok) expect(statusFormat.value).toHaveLength(15);
  });

  it("loads a single template by ID and rejects unknown or invalid IDs", async () => {
    const valid = await getTemplate("uploaded-birthday");
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.template.meta.id).toBe("uploaded-birthday");
    }

    const missing = await getTemplate("solar-missing-999");
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error.code).toBe("NOT_FOUND");
  });

  it("rejects modifying an already-published template version in place", async () => {
    await syncTemplates({ state });
    const serviceRepo = new CoreRepository({ role: "service_role" }, state);

    const mutated = serviceRepo.upsertTemplate({
      id: "uploaded-birthday",
      version: 1,
      title: "Tampered Title",
      category: "events",
      tags: ["inverter"],
      style: "bold",
      formats: ["ig_post", "status"],
      status: "published",
      license: { author: "iFlyerAI", type: "original", fonts: ["Inter"] },
      definition_hash: "different-hash-for-published-v1",
    });

    expect(mutated.ok).toBe(false);
    if (!mutated.ok) expect(mutated.error.code).toBe("VALIDATION_FAILED");
  });
});
