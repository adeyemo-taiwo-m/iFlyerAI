import { beforeEach, describe, expect, it } from "vitest";

import {
  createDraftFromTemplate,
  exportFlyer,
  getFlyerDraft,
  renameFlyer,
  requestPreviewRender,
} from "@/server/flyers";
import { createAppError } from "@/lib/errors";
import { getBalance } from "@/server/credits";
import { createCoreDataStoreState } from "@/server/db/client";
import { createStorageServiceState, resolveSignedDownload } from "@/server/storage";
import { LocalRenderClient, type RenderClient, type RenderResponse } from "@/server/render/client";
import { err, ok } from "@/types/result";
import type { SessionUser } from "@/server/auth";

const USER: SessionUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "owner@solar.ng",
  emailVerified: true,
};

function renderClient(options: { fail?: boolean } = {}): RenderClient {
  return {
    async render(request) {
      if (options.fail) {
        return err({
          ...createAppError("RENDER_VALIDATION_FAILED"),
          issues: [
            {
              code: "CRITICAL_TEXT_MISMATCH",
              message: "price changed during layout.",
              field: "price",
              severity: "error",
            },
          ],
        });
      }

      const response: RenderResponse = {
        jobId: request.jobId,
        outputBuffer: Buffer.from(`rendered:${request.jobId}`),
        warnings: [],
        errors: [],
        metrics: { durationMs: 12, minFontSizeUsed: 42 },
      };
      return ok(response);
    },
  };
}

describe("Phase 4 flyer vertical slice", () => {
  let state = createCoreDataStoreState();
  let storageState = createStorageServiceState();

  beforeEach(() => {
    state = createCoreDataStoreState();
    storageState = createStorageServiceState();
  });

  async function createDraft() {
    const result = await createDraftFromTemplate(
      { templateId: "uploaded-solar-energy", format: "ig_post", themeId: "uploaded-default" },
      { sessionUser: USER, state, storageState },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  }

  it("creates a draft, renders a preview, and never charges preview generation", async () => {
    const draft = await createDraft();
    const preview = await requestPreviewRender(draft.id, draft.content, {
      sessionUser: USER,
      state,
      storageState,
      renderClient: renderClient(),
    });

    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.value.previewUrl).toContain("/api/storage/download/");
      expect(preview.value.flyer.status).toBe("rendered");
    }

    expect(await getBalance(USER.id, { state })).toEqual({ ok: true, value: 3 });
  });

  it("charges one credit for a new export and makes repeated exports free", async () => {
    const draft = await createDraft();
    const first = await exportFlyer(draft.id, { fileType: "png", scale: 1 }, {
      sessionUser: USER,
      state,
      storageState,
      renderClient: renderClient(),
    });
    const second = await exportFlyer(draft.id, { fileType: "png", scale: 1 }, {
      sessionUser: USER,
      state,
      storageState,
      renderClient: renderClient(),
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(first.value.reusedExisting).toBe(false);
      expect(second.value.reusedExisting).toBe(true);
      expect(first.value.downloadUrl).toContain("/api/storage/download/");
    }
    expect(await getBalance(USER.id, { state })).toEqual({ ok: true, value: 2 });
  });

  it("does not double-charge concurrent exports of the same draft", async () => {
    const draft = await createDraft();
    const results = await Promise.all([
      exportFlyer(draft.id, {}, { sessionUser: USER, state, storageState, renderClient: renderClient() }),
      exportFlyer(draft.id, {}, { sessionUser: USER, state, storageState, renderClient: renderClient() }),
    ]);

    expect(results.every((result) => result.ok)).toBe(true);
    expect(await getBalance(USER.id, { state })).toEqual({ ok: true, value: 2 });
  });

  it("refunds the credit when final render validation fails", async () => {
    const draft = await createDraft();
    const result = await exportFlyer(draft.id, {}, {
      sessionUser: USER,
      state,
      storageState,
      renderClient: renderClient({ fail: true }),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("RENDER_VALIDATION_FAILED");
      expect(result.error.issues?.[0]?.code).toBe("CRITICAL_TEXT_MISMATCH");
    }
    expect(await getBalance(USER.id, { state })).toEqual({ ok: true, value: 3 });
  });

  it("populates promotion text from description and supports renaming a flyer", async () => {
    const created = await createDraftFromTemplate(
      {
        templateId: "uploaded-brand-showcase",
        description: "30% off weekend skincare sale at Glow Studio. Free delivery on orders over ₦20,000.",
      },
      { sessionUser: USER, state, storageState },
    );

    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.content.body).toContain("30% off weekend skincare sale");
    expect(created.value.title).toBe("30% off weekend skincare sale at Glow Studio");
    expect(created.value.content.price).toBe(2_000_000);
    expect(created.value.content.businessName).toBe("Glow Studio");
    expect(created.value.content.address).toBeUndefined();

    const renamed = await renameFlyer(created.value.id, "Weekend Skincare Flash Sales Flyer", {
      sessionUser: USER,
      state,
      storageState,
    });
    expect(renamed.ok).toBe(true);
    if (renamed.ok) {
      expect(renamed.value.title).toBe("Weekend Skincare Flash Sales Flyer");
    }
  });

  it("exports the last rendered version instead of the initial imported template", async () => {
    const localRender = new LocalRenderClient();
    const created = await createDraftFromTemplate(
      { templateId: "uploaded-quickbite", format: "ig_post", themeId: "uploaded-default" },
      { sessionUser: USER, state, storageState },
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Export V1 (initial imported flyer)
    const initialExport = await exportFlyer(
      created.value.id,
      { fileType: "png", scale: 1 },
      { sessionUser: USER, state, storageState, renderClient: localRender },
    );
    expect(initialExport.ok).toBe(true);
    if (!initialExport.ok) return;

    const initialParsed = new URL(`http://localhost${initialExport.value.downloadUrl}`);
    const initialAssetId = initialParsed.pathname.split("/").pop() ?? "";
    const initialDownload = resolveSignedDownload(
      initialAssetId,
      initialParsed.searchParams.get("expires"),
      initialParsed.searchParams.get("sig"),
      { dbState: state, storageState },
    );
    expect(initialDownload.ok).toBe(true);
    if (!initialDownload.ok) return;

    // Render V2 via AI refinement without changing structured text content
    const refinedPreview = await requestPreviewRender(created.value.id, created.value.content, {
      sessionUser: USER,
      state,
      storageState,
      renderClient: localRender,
      refinementPrompt: "Bigger headline",
    });
    expect(refinedPreview.ok).toBe(true);
    if (!refinedPreview.ok) return;

    const previewParsed = new URL(`http://localhost${refinedPreview.value.previewUrl}`);
    const previewAssetId = previewParsed.pathname.split("/").pop() ?? "";
    const previewDownload = resolveSignedDownload(
      previewAssetId,
      previewParsed.searchParams.get("expires"),
      previewParsed.searchParams.get("sig"),
      { dbState: state, storageState },
    );
    expect(previewDownload.ok).toBe(true);
    if (!previewDownload.ok) return;
    expect(previewDownload.value.bytes.equals(initialDownload.value.bytes)).toBe(false);

    // Export again after rendering V2 — must export V2, not reuse or re-render V1
    const refinedExport = await exportFlyer(
      created.value.id,
      { fileType: "png", scale: 1, previewAssetId: refinedPreview.value.previewAssetId },
      { sessionUser: USER, state, storageState, renderClient: localRender },
    );
    expect(refinedExport.ok).toBe(true);
    if (!refinedExport.ok) return;
    expect(refinedExport.value.reusedExisting).toBe(false);

    const refinedExportParsed = new URL(`http://localhost${refinedExport.value.downloadUrl}`);
    const refinedExportAssetId = refinedExportParsed.pathname.split("/").pop() ?? "";
    const refinedExportDownload = resolveSignedDownload(
      refinedExportAssetId,
      refinedExportParsed.searchParams.get("expires"),
      refinedExportParsed.searchParams.get("sig"),
      { dbState: state, storageState },
    );
    expect(refinedExportDownload.ok).toBe(true);
    if (!refinedExportDownload.ok) return;

    expect(refinedExportDownload.value.bytes.equals(initialDownload.value.bytes)).toBe(false);
    expect(refinedExportDownload.value.bytes.equals(previewDownload.value.bytes)).toBe(true);

    // Re-exporting the same V2 version should reuse V2 for free
    const repeatRefinedExport = await exportFlyer(
      created.value.id,
      { fileType: "png", scale: 1, previewAssetId: refinedPreview.value.previewAssetId },
      { sessionUser: USER, state, storageState, renderClient: localRender },
    );
    expect(repeatRefinedExport.ok).toBe(true);
    if (repeatRefinedExport.ok) {
      expect(repeatRefinedExport.value.reusedExisting).toBe(true);
      expect(repeatRefinedExport.value.version.id).toBe(refinedExport.value.version.id);
    }
  });

  it("rejects exporting with another user's preview asset ID", async () => {
    const otherUser: SessionUser = {
      id: "22222222-2222-4222-8222-222222222222",
      email: "other@solar.ng",
      emailVerified: true,
    };

    const userDraft = await createDraft();
    const otherDraft = await createDraftFromTemplate(
      { templateId: "uploaded-quickbite", format: "ig_post", themeId: "uploaded-default" },
      { sessionUser: otherUser, state, storageState },
    );
    expect(otherDraft.ok).toBe(true);
    if (!otherDraft.ok) return;

    const otherPreview = await requestPreviewRender(otherDraft.value.id, otherDraft.value.content, {
      sessionUser: otherUser,
      state,
      storageState,
      renderClient: renderClient(),
    });
    expect(otherPreview.ok).toBe(true);
    if (!otherPreview.ok) return;

    const forbiddenExport = await exportFlyer(
      userDraft.id,
      { fileType: "png", scale: 1, previewAssetId: otherPreview.value.previewAssetId },
      { sessionUser: USER, state, storageState, renderClient: renderClient() },
    );
    expect(forbiddenExport.ok).toBe(false);
    if (!forbiddenExport.ok) {
      expect(forbiddenExport.error.code).toBe("FORBIDDEN");
    }
  });

  it("persists preview versions across reloads and fails honestly on unrecognized prompt without AI provider", async () => {
    const draft = await createDraft();

    const v1 = await requestPreviewRender(draft.id, draft.content, {
      sessionUser: USER,
      state,
      storageState,
      renderClient: renderClient(),
    });
    expect(v1.ok).toBe(true);
    if (!v1.ok) return;
    expect(v1.value.version.version_number).toBe(1);

    const v2 = await requestPreviewRender(draft.id, draft.content, {
      sessionUser: USER,
      state,
      storageState,
      renderClient: renderClient(),
      refinementPrompt: "More minimal",
    });
    expect(v2.ok).toBe(true);
    if (!v2.ok) return;
    expect(v2.value.version.version_number).toBe(2);

    const loaded = await getFlyerDraft(draft.id, {
      sessionUser: USER,
      state,
      storageState,
    });
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.value.versions).toHaveLength(2);
      expect(loaded.value.versions.map((v) => v.number)).toEqual([1, 2]);
      expect(loaded.value.versions[1]?.assetId).toBe(v2.value.previewAssetId);
    }

    const unconfiguredCustom = await requestPreviewRender(draft.id, draft.content, {
      sessionUser: USER,
      state,
      storageState,
      renderClient: renderClient(),
      refinementPrompt: "Add confetti fireworks and jazz vibes",
    });
    expect(unconfiguredCustom.ok).toBe(false);
    if (!unconfiguredCustom.ok) {
      expect(unconfiguredCustom.error.code).toBe("AI_UNAVAILABLE");
    }
  });
});
