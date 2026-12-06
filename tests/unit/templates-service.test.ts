import { beforeEach, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { UPLOADED_FLYER_TEMPLATES } from "@/lib/uploaded-flyer-catalog";
import { CoreRepository, createCoreDataStoreState } from "@/server/db/client";
import { getTemplate, listTemplates, syncTemplates } from "@/server/templates";

describe("Step 3.5: Template sync, listing, filtering, and immutability", () => {
  let state = createCoreDataStoreState();

  beforeEach(() => {
    state = createCoreDataStoreState();
  });

  it("keeps every catalog entry backed by a checked-in public asset", () => {
    expect(UPLOADED_FLYER_TEMPLATES.every((entry) => existsSync(resolve(process.cwd(), entry.assetPath)))).toBe(true);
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
      license: { author: "SharpFlyer", type: "original", fonts: ["Inter"] },
      definition_hash: "different-hash-for-published-v1",
    });

    expect(mutated.ok).toBe(false);
    if (!mutated.ok) expect(mutated.error.code).toBe("VALIDATION_FAILED");
  });
});
