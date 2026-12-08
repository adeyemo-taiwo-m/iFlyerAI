import { beforeEach, describe, expect, it } from "vitest";

import {
  createDraftFromTemplate,
  exportFlyer,
  getFlyerDownloadLink,
  listUserFlyerLibrary,
  renameFlyer,
  requestPreviewRender,
} from "@/server/flyers";
import type { SessionUser } from "@/server/auth";
import { createCoreDataStoreState } from "@/server/db/client";
import type { RenderClient } from "@/server/render/client";
import { createStorageServiceState, resolveSignedDownload } from "@/server/storage";
import { ok } from "@/types/result";

const OWNER: SessionUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "owner@iflyer.ng",
  emailVerified: true,
};

const OTHER_USER: SessionUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "other@iflyer.ng",
  emailVerified: true,
};

function stubRenderClient(): RenderClient {
  return {
    async render(request) {
      return ok({
        jobId: request.jobId,
        outputBuffer: Buffer.from(`rendered:${request.jobId}`),
        warnings: [],
        errors: [],
        metrics: { durationMs: 10, minFontSizeUsed: 32 },
      });
    },
  };
}

describe("My Flyers library & on-demand downloads", () => {
  let state = createCoreDataStoreState();
  let storageState = createStorageServiceState();

  beforeEach(() => {
    state = createCoreDataStoreState();
    storageState = createStorageServiceState();
  });

  it("returns slim library items covering drafts, rendered previews, and exports without content blobs", async () => {
    const draftRes = await createDraftFromTemplate(
      { templateId: "uploaded-solar-energy", format: "ig_post", themeId: "uploaded-default", title: "Draft Flyer" },
      { sessionUser: OWNER, state, storageState },
    );
    const previewDraftRes = await createDraftFromTemplate(
      { templateId: "uploaded-solar-energy", format: "story", themeId: "uploaded-default", title: "Previewed Flyer" },
      { sessionUser: OWNER, state, storageState },
    );
    const exportedDraftRes = await createDraftFromTemplate(
      { templateId: "uploaded-solar-energy", format: "ig_post", themeId: "uploaded-default", title: "Exported / Special: Flyer" },
      { sessionUser: OWNER, state, storageState },
    );
    expect(draftRes.ok && previewDraftRes.ok && exportedDraftRes.ok).toBe(true);
    if (!draftRes.ok || !previewDraftRes.ok || !exportedDraftRes.ok) return;

    await requestPreviewRender(previewDraftRes.value.id, previewDraftRes.value.content, {
      sessionUser: OWNER,
      state,
      storageState,
      renderClient: stubRenderClient(),
    });
    await exportFlyer(
      exportedDraftRes.value.id,
      { fileType: "jpg", scale: 1 },
      { sessionUser: OWNER, state, storageState, renderClient: stubRenderClient() },
    );

    const libraryRes = await listUserFlyerLibrary({ sessionUser: OWNER, state, storageState });
    expect(libraryRes.ok).toBe(true);
    if (!libraryRes.ok) return;

    expect(libraryRes.value).toHaveLength(3);
    const byTitle = new Map(libraryRes.value.map((item) => [item.title, item]));

    const draftItem = byTitle.get("Draft Flyer");
    expect(draftItem?.status).toBe("draft");
    expect(draftItem?.hasExport).toBe(false);
    expect(draftItem?.exportCount).toBe(0);
    expect("content" in (draftItem ?? {})).toBe(false);

    const previewItem = byTitle.get("Previewed Flyer");
    expect(previewItem?.status).toBe("rendered");
    expect(previewItem?.previewUrl).toContain("/api/storage/download/");
    expect(previewItem?.hasExport).toBe(false);

    const exportedItem = byTitle.get("Exported / Special: Flyer");
    expect(exportedItem?.status).toBe("exported");
    expect(exportedItem?.hasExport).toBe(true);
    expect(exportedItem?.exportCount).toBe(1);
    expect(exportedItem?.latestExportExt).toBe("jpg");
  });

  it("generates a fresh signed attachment download link with the real extension and enforces ownership", async () => {
    const draftRes = await createDraftFromTemplate(
      { templateId: "uploaded-solar-energy", format: "ig_post", themeId: "uploaded-default", title: "Weekend / Sale?" },
      { sessionUser: OWNER, state, storageState },
    );
    expect(draftRes.ok).toBe(true);
    if (!draftRes.ok) return;

    // Unexported draft cannot be downloaded
    const beforeExport = await getFlyerDownloadLink(draftRes.value.id, {
      sessionUser: OWNER,
      state,
      storageState,
    });
    expect(beforeExport.ok).toBe(false);

    await exportFlyer(
      draftRes.value.id,
      { fileType: "jpg", scale: 1 },
      { sessionUser: OWNER, state, storageState, renderClient: stubRenderClient() },
    );
    await renameFlyer(draftRes.value.id, "Weekend / Sale?", {
      sessionUser: OWNER,
      state,
    });

    const linkRes = await getFlyerDownloadLink(draftRes.value.id, {
      sessionUser: OWNER,
      state,
      storageState,
    });
    expect(linkRes.ok).toBe(true);
    if (!linkRes.ok) return;

    expect(linkRes.value.filename).toBe("Weekend Sale.jpg");
    expect(linkRes.value.downloadUrl).toContain("download=1");
    expect(linkRes.value.downloadUrl).toContain(encodeURIComponent("Weekend Sale.jpg"));

    // Verify signed token resolves cleanly
    const parsedUrl = new URL(`http://localhost${linkRes.value.downloadUrl}`);
    const assetId = parsedUrl.pathname.split("/").pop() ?? "";
    const resolved = resolveSignedDownload(
      assetId,
      parsedUrl.searchParams.get("expires"),
      parsedUrl.searchParams.get("sig"),
      { dbState: state, storageState },
    );
    expect(resolved.ok).toBe(true);

    // Another user cannot request a download link for the owner's flyer
    const forbiddenRes = await getFlyerDownloadLink(draftRes.value.id, {
      sessionUser: OTHER_USER,
      state,
      storageState,
    });
    expect(forbiddenRes.ok).toBe(false);
  });
});
