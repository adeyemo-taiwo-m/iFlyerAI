import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { fixtureContent, FIXTURE_ASSETS } from "../../render-worker/src/fixtures";
import { renderFlyer } from "../../render-worker/src/engine/render";
import { buildLayoutDocument } from "../../render-worker/src/engine/layout";
import { loadTemplate } from "../../src/server/templates/load";
import { formatCurrency } from "../../src/lib/money";
import { formatPhoneDisplay } from "../../src/lib/phone";

describe("render worker output contract", () => {
  it("composes personalized content, reports real minFontSizeUsed, and renders deterministically", async () => {
    const contentA = fixtureContent("normal", "ig_post");
    const contentB = {
      ...contentA,
      headline: "Weekend 10kVA Hybrid Solar Bundle",
      price: 120_000_000,
      oldPrice: 145_000_000,
      businessName: "Kano Power Systems",
    };

    const firstA = await renderFlyer({
      jobId: "composed-render-a1",
      templateId: "uploaded-solar-energy",
      templateVersion: 1,
      format: "ig_post",
      scale: 1,
      content: contentA,
      assets: FIXTURE_ASSETS,
      themeId: "solar-navy-gold",
      purpose: "export",
    });

    const secondA = await renderFlyer({
      jobId: "composed-render-a2",
      templateId: "uploaded-solar-energy",
      templateVersion: 1,
      format: "ig_post",
      scale: 1,
      content: contentA,
      assets: FIXTURE_ASSETS,
      themeId: "solar-navy-gold",
      purpose: "export",
    });

    const renderB = await renderFlyer({
      jobId: "composed-render-b",
      templateId: "uploaded-solar-energy",
      templateVersion: 1,
      format: "ig_post",
      scale: 1,
      content: contentB,
      assets: FIXTURE_ASSETS,
      themeId: "solar-navy-gold",
      purpose: "export",
    });

    expect(firstA.ok).toBe(true);
    expect(firstA.errors).toEqual([]);
    expect(firstA.outputBuffer).toBeDefined();
    expect(firstA.metrics.minFontSizeUsed).toBeGreaterThanOrEqual(14);

    // Deterministic output for identical structured content
    expect(firstA.outputBuffer?.equals(secondA.outputBuffer!)).toBe(true);

    // Personalized content produces genuinely distinct composed output
    expect(renderB.ok).toBe(true);
    expect(firstA.outputBuffer?.equals(renderB.outputBuffer!)).toBe(false);

    const meta = await sharp(firstA.outputBuffer!).metadata();
    expect({ width: meta.width, height: meta.height }).toEqual({ width: 1080, height: 1350 });
  });

  it("composes brand colors, transparent logo, and multiple uploaded product images within safe areas", async () => {
    const content = fixtureContent("normal", "fb_post");
    const multiAssets = {
      logoUrl: FIXTURE_ASSETS.transparentLogoUrl,
      productImageUrls: [
        FIXTURE_ASSETS.productImageUrls[0]!,
        FIXTURE_ASSETS.wideProductImageUrl,
        FIXTURE_ASSETS.smallProductImageUrl,
      ],
    };

    const templateRes = await loadTemplate("uploaded-quickbite", 1);
    expect(templateRes.ok).toBe(true);
    if (!templateRes.ok) return;

    const built = await buildLayoutDocument({
      template: templateRes.value.template,
      format: "fb_post",
      content,
      assets: multiAssets,
      themeId: "warm-citrus",
      brandColors: { primary: "#0F766E", secondary: "#115E59" },
    });

    // Critical fields match exact formatted structured input
    expect(built.layout.fields.businessName?.renderLines.join("")).toBe(content.businessName);
    expect(built.layout.fields.price?.renderLines.join("")).toBe(
      formatCurrency(content.price!, content.currency),
    );
    expect(built.layout.fields.oldPrice?.renderLines.join("")).toBe(
      formatCurrency(content.oldPrice!, content.currency),
    );
    expect(built.layout.fields.phone?.renderLines.join("")).toBe(formatPhoneDisplay(content.phone));
    expect(built.layout.fields.address?.renderLines.join("")).toBe(content.address);

    // Brand colors override primary/accent with high-contrast onPrimary
    expect(built.layout.palette.primary).toBe("#0F766E");
    expect(built.layout.palette.onPrimary).toBe("#FFFFFF");
    expect(built.layout.palette.accent).toBe("#115E59");

    // 1 logo + 3 product image sub-slots placed strictly inside safe area without stretching
    const productSlots = built.layout.images.filter((img) => img.field === "productImage");
    const logoSlots = built.layout.images.filter((img) => img.field === "logo");
    expect(productSlots).toHaveLength(3);
    expect(logoSlots).toHaveLength(1);
    expect(built.layout.images.every((img) => !img.stretched)).toBe(true);

    const baseRender = await renderFlyer({
      jobId: "multi-image-base",
      templateId: "uploaded-quickbite",
      templateVersion: 1,
      format: "fb_post",
      scale: 1,
      content,
      assets: multiAssets,
      themeId: "warm-citrus",
      purpose: "export",
    });

    const brandedRender = await renderFlyer({
      jobId: "multi-image-branded",
      templateId: "uploaded-quickbite",
      templateVersion: 1,
      format: "fb_post",
      scale: 1,
      content,
      assets: multiAssets,
      themeId: "warm-citrus",
      brandColors: { primary: "#0F766E", secondary: "#115E59" },
      purpose: "export",
    });

    expect(baseRender.ok).toBe(true);
    expect(brandedRender.ok).toBe(true);
    expect(brandedRender.outputBuffer?.equals(baseRender.outputBuffer!)).toBe(false);
    expect(brandedRender.metrics.minFontSizeUsed).toBeGreaterThanOrEqual(12);
    // Low-resolution 120x90 image produces a non-blocking warning
    expect(brandedRender.warnings.some((w) => w.code === "LOW_IMAGE_RESOLUTION")).toBe(true);
  });

  it("renders 2x scale and JPG exports cleanly", async () => {
    const result = await renderFlyer(
      {
        jobId: "jpg-2x-render",
        templateId: "uploaded-solar-energy",
        templateVersion: 1,
        format: "fb_post",
        scale: 2,
        content: fixtureContent("short", "fb_post"),
        assets: { productImageUrls: [] },
        themeId: "solar-clean-day",
        purpose: "export",
        fileType: "jpg",
      },
      { output: "jpg" },
    );

    expect(result.ok).toBe(true);
    expect(result.outputBuffer).toBeDefined();
    const meta = await sharp(result.outputBuffer!).metadata();
    expect(meta.format).toBe("jpeg");
    expect({ width: meta.width, height: meta.height }).toEqual({ width: 2400, height: 1260 });
  });

  it("renders from assets.renderedImageUrl instead of the initial template when provided", async () => {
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
    expect(expectedRefinedResult.ok).toBe(true);
    const refinedDataUrl = `data:image/png;base64,${expectedRefinedResult.outputBuffer!.toString("base64")}`;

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

    expect(renderedOverrideResult.ok).toBe(true);
    expect(renderedOverrideResult.outputBuffer?.equals(expectedRefinedResult.outputBuffer!)).toBe(true);
    expect(renderedOverrideResult.outputBuffer?.equals(initialResult.outputBuffer!)).toBe(false);
  });

  it("never returns bytes for an unknown catalog entry or wrong template version", async () => {
    const unknown = await renderFlyer({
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

    expect(unknown.ok).toBe(false);
    expect(unknown.outputBuffer).toBeUndefined();

    const wrongVersion = await renderFlyer({
      jobId: "wrong-version-render",
      templateId: "uploaded-solar-energy",
      templateVersion: 99,
      format: "ig_post",
      scale: 1,
      content: fixtureContent("normal", "ig_post"),
      assets: FIXTURE_ASSETS,
      themeId: "uploaded-default",
      purpose: "export",
    });

    expect(wrongVersion.ok).toBe(false);
    expect(wrongVersion.outputBuffer).toBeUndefined();
  });
});
