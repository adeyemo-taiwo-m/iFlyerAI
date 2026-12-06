import { describe, expect, it } from "vitest";

import { fixtureContent, FIXTURE_ASSETS } from "../../render-worker/src/fixtures";
import { renderFlyer } from "../../render-worker/src/engine/render";

describe("render worker output contract", () => {
  it("renders an uploaded flyer asset at the requested format", async () => {
    const result = await renderFlyer({
      jobId: "uploaded-render",
      templateId: "uploaded-solar-energy",
      templateVersion: 1,
      format: "ig_post",
      scale: 1,
      content: fixtureContent("normal", "ig_post"),
      assets: FIXTURE_ASSETS,
      themeId: "uploaded-default",
      purpose: "export",
    });

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.outputBuffer).toBeDefined();
  });

  it("never returns bytes for an unknown catalog entry", async () => {
    const result = await renderFlyer({
      jobId: "unknown-render",
      templateId: "missing-design",
      templateVersion: 1,
      format: "ig_post",
      scale: 1,
      content: fixtureContent("normal", "ig_post"),
      assets: FIXTURE_ASSETS,
      themeId: "uploaded-default",
      purpose: "export",
    });

    expect(result.ok).toBe(false);
    expect(result.outputBuffer).toBeUndefined();
  });
});
