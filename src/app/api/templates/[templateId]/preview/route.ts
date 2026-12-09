import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { FORMAT_SIZES, type FlyerFormat } from "@/schemas/format";
import type { Template } from "@/schemas/template";
import { getDefaultRenderClient } from "@/server/render/client";
import { loadTemplate } from "@/server/templates/load";

const MAX_PREVIEW_CACHE_ENTRIES = 60;
const previewCache = new Map<string, Buffer>();

function getCachedPreview(key: string): Buffer | undefined {
  const hit = previewCache.get(key);
  if (!hit) return undefined;
  // Refresh LRU order
  previewCache.delete(key);
  previewCache.set(key, hit);
  return hit;
}

function setCachedPreview(key: string, value: Buffer): void {
  if (previewCache.has(key)) {
    previewCache.delete(key);
  } else if (previewCache.size >= MAX_PREVIEW_CACHE_ENTRIES) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey !== undefined) {
      previewCache.delete(oldestKey);
    }
  }
  previewCache.set(key, value);
}

function buildSampleContent(
  template: Template,
  format: FlyerFormat,
  themeId: string,
  sample: "before" | "after",
) {
  if (sample === "before") {
    return {
      headline: "Your headline goes here",
      body: "Add your promotion details, pricing, and contact information.",
      currency: "NGN" as const,
      phone: "+2348012345678",
      businessName: "Your Business Name",
      address: "Your City, Nigeria",
      productImageAssetIds: [],
      imagePosition: { x: 0, y: 0 },
      themeId,
      format,
    };
  }

  const category = template.meta.category.toLowerCase();
  if (category === "food") {
    return {
      headline: "Weekend Jollof & Grill Feast Combo",
      body: "Order directly from the kitchen. Hot delivery across Lekki, VI, and Ikeja in 30 minutes.",
      price: 1_500_000,
      oldPrice: 2_000_000,
      currency: "NGN" as const,
      phone: "+2348031234567",
      businessName: "QuickBite Kitchen",
      address: "24 Admiralty Way, Lekki Phase 1",
      productImageAssetIds: [],
      imagePosition: { x: 0, y: 0 },
      themeId,
      format,
    };
  }

  if (category === "events") {
    return {
      headline: "Annual Dinner & Awards Night 2026",
      body: "Celebrate excellence with live music, three-course dining, and keynote recognitions.",
      price: 2_500_000,
      currency: "NGN" as const,
      phone: "+2348031234567",
      businessName: "Eko Grand Events",
      address: "Balmoral Hall, Victoria Island, Lagos",
      productImageAssetIds: [],
      imagePosition: { x: 0, y: 0 },
      themeId,
      format,
    };
  }

  return {
    headline: "5kVA Inverter + Tubeless Battery Bundle",
    body: "Reliable backup power for home and office. Installation and 2-year warranty included.",
    price: 85_000_000,
    oldPrice: 95_000_000,
    currency: "NGN" as const,
    phone: "+2348031234567",
    businessName: "Lagos Solar Hub",
    address: "14 Allen Avenue, Ikeja, Lagos",
    productImageAssetIds: [],
    imagePosition: { x: 0, y: 0 },
    themeId,
    format,
  };
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ templateId: string }> },
) {
  const { templateId } = await context.params;
  const formatParam = request.nextUrl.searchParams.get("format");
  const themeParam = request.nextUrl.searchParams.get("theme");
  const sample = request.nextUrl.searchParams.get("sample") === "before" ? "before" : "after";

  const loadedRes = await loadTemplate(templateId);
  if (!loadedRes.ok) {
    return NextResponse.json({ ok: false, error: loadedRes.error }, { status: 404 });
  }

  const { template } = loadedRes.value;
  const supportedFormats = Object.keys(template.formats) as FlyerFormat[];
  const format: FlyerFormat =
    formatParam && supportedFormats.includes(formatParam as FlyerFormat)
      ? (formatParam as FlyerFormat)
      : (supportedFormats[0] ?? "ig_post");
  const themeId =
    themeParam && template.palettes.some((p) => p.id === themeParam)
      ? themeParam
      : template.palettes[0]!.id;

  const cacheKey = `${template.meta.id}@${template.meta.version}:${format}:${themeId}:${sample}`;
  const cached = getCachedPreview(cacheKey);
  if (cached) {
    return new NextResponse(new Uint8Array(cached), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  const renderClient = getDefaultRenderClient();
  const sampleContent = buildSampleContent(template, format, themeId, sample);

  const renderRes = await renderClient.render({
    jobId: `template-thumb-${createHash("md5").update(cacheKey).digest("hex")}`,
    templateId: template.meta.id,
    templateVersion: template.meta.version,
    format,
    scale: 1,
    content: sampleContent,
    assets: { productImageUrls: [] },
    themeId,
    purpose: "preview",
    fileType: "png",
  });

  if (!renderRes.ok) {
    const dims = FORMAT_SIZES[format];
    return NextResponse.json(
      { ok: false, error: renderRes.error, width: dims.width, height: dims.height },
      { status: 422 },
    );
  }

  setCachedPreview(cacheKey, renderRes.value.outputBuffer);
  return new NextResponse(new Uint8Array(renderRes.value.outputBuffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
