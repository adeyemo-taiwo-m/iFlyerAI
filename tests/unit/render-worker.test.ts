import { readFile } from "node:fs/promises";
import { join } from "node:path";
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

  it("renders from assets.renderedImageUrl instead of the initial template when provided", async () => {
    const refinedBytes = await readFile(join(process.cwd(), "public", "flyers-images", "Solar Energy.png"));
    const refinedDataUrl = `data:image/png;base64,${refinedBytes.toString("base64")}`;

    const initialResult = await renderFlyer({
      jobId: "initial-template-render",
      templateId: "uploaded-quickbite",
      templateVersion: 1,
      format: "ig_post",
      scale: 1,
      content: fixtureContent("normal", "ig_post"),
      assets: FIXTURE_ASSETS,
      themeId: "uploaded-default",
      purpose: "export",
    });

    const renderedOverrideResult = await renderFlyer({
      jobId: "rendered-override-export",
      templateId: "uploaded-quickbite",
      templateVersion: 1,
      format: "ig_post",
      scale: 1,
      content: fixtureContent("normal", "ig_post"),
      assets: { ...FIXTURE_ASSETS, renderedImageUrl: refinedDataUrl },
      themeId: "uploaded-default",
      purpose: "export",
    });

    const expectedRefinedResult = await renderFlyer({
      jobId: "expected-refined-render",
      templateId: "uploaded-solar-energy",
      templateVersion: 1,
      format: "ig_post",
      scale: 1,
      content: fixtureContent("normal", "ig_post"),
      assets: FIXTURE_ASSETS,
      themeId: "uploaded-default",
      purpose: "export",
    });

    expect(initialResult.ok).toBe(true);
    expect(renderedOverrideResult.ok).toBe(true);
    expect(expectedRefinedResult.ok).toBe(true);
    expect(renderedOverrideResult.outputBuffer?.equals(expectedRefinedResult.outputBuffer!)).toBe(true);
    expect(renderedOverrideResult.outputBuffer?.equals(initialResult.outputBuffer!)).toBe(false);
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
