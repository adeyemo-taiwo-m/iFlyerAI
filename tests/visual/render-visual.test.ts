import sharp from "sharp";
import { expect, it } from "vitest";

import { fixtureContent, FIXTURE_ASSETS } from "../../render-worker/src/fixtures";
import { renderFlyer } from "../../render-worker/src/engine/render";
import { FORMAT_SIZES, type FlyerFormat } from "../../src/schemas/format";

const designs = ["uploaded-solar-energy", "uploaded-quickbite", "uploaded-birthday"] as const;
const formats = ["ig_post", "status", "story", "fb_post", "a4"] as const;

for (const design of designs) {
  for (const format of formats) {
    it(`renders ${design} / ${format} from the uploaded catalog`, async () => {
      const result = await renderFlyer({
        jobId: `visual-${design}-${format}`,
        templateId: design,
        templateVersion: 1,
        format,
        scale: 1,
        content: fixtureContent("normal", format),
        assets: FIXTURE_ASSETS,
        themeId: "uploaded-default",
        purpose: "preview",
      });

      expect(result.ok, JSON.stringify(result.errors)).toBe(true);
      expect(result.errors).toEqual([]);
      expect(result.outputBuffer).toBeDefined();
      expect(result.metrics.minFontSizeUsed).toBeGreaterThan(0);

      const metadata = await sharp(result.outputBuffer!).metadata();
      expect({ width: metadata.width, height: metadata.height }).toEqual(FORMAT_SIZES[format as FlyerFormat]);
    });
  }
}
