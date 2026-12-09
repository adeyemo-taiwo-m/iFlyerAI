import sharp from "sharp";

import { contrastRatio } from "../../../src/lib/contrast";
import { formatCurrency } from "../../../src/lib/money";
import { formatPhoneDisplay } from "../../../src/lib/phone";
import { CRITICAL_FIELD_KEYS } from "../../../src/schemas/critical";
import type { FlyerContent } from "../../../src/schemas/flyer";
import type { FlyerFormat } from "../../../src/schemas/format";
import type { RenderRevision } from "../../../src/schemas/render";
import type { Template, TemplateRegion } from "../../../src/schemas/template";
import type { RenderIssue, RenderRequest } from "../../../src/types/render";
import type { LayoutDocument, LayoutField, LayoutImage } from "../types/layout";
import { fitText } from "./fit";
import { resolveBundledFontPath } from "./fonts";

export type ResolvedAssetImage = {
  field: "logo" | "productImage";
  buffer: Buffer;
  region: TemplateRegion;
  sourceWidth?: number;
  sourceHeight?: number;
};

export type BuiltLayoutResult = {
  layout: LayoutDocument;
  minFontSizeUsed: number;
  resolvedImages: ResolvedAssetImage[];
};

const BASE64_DATA_IMAGE_PATTERN =
  /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,([A-Za-z0-9+/=\s]+)$/i;
const RAW_SVG_DATA_URL_PATTERN = /^data:image\/svg\+xml(?:;charset=[^;,]+)?,(.+)$/i;

export function decodeAssetDataUrl(value: string): Buffer | null {
  const trimmed = value.trim();
  const base64Match = BASE64_DATA_IMAGE_PATTERN.exec(trimmed);
  if (base64Match?.[2]) {
    const buffer = Buffer.from(base64Match[2].replace(/\s+/g, ""), "base64");
    return buffer.length > 0 ? buffer : null;
  }

  const rawSvgMatch = RAW_SVG_DATA_URL_PATTERN.exec(trimmed);
  if (rawSvgMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(rawSvgMatch[1]);
      const buffer = Buffer.from(decoded, "utf8");
      return buffer.length > 0 ? buffer : null;
    } catch {
      return null;
    }
  }

  return null;
}

function pickContrastingInk(backgroundHex: string): string {
  try {
    const whiteRatio = contrastRatio("#FFFFFF", backgroundHex);
    const darkRatio = contrastRatio("#09090B", backgroundHex);
    return whiteRatio >= darkRatio ? "#FFFFFF" : "#09090B";
  } catch {
    return "#FFFFFF";
  }
}

function mixHexColors(baseHex: string, targetHex: string, ratio: number): string {
  const parse = (hex: string) => {
    const clean = hex.replace("#", "").trim();
    const full =
      clean.length === 3
        ? clean
            .split("")
            .map((ch) => `${ch}${ch}`)
            .join("")
        : clean.slice(0, 6);
    return [
      Number.parseInt(full.slice(0, 2), 16) || 0,
      Number.parseInt(full.slice(2, 4), 16) || 0,
      Number.parseInt(full.slice(4, 6), 16) || 0,
    ] as const;
  };
  const [r1, g1, b1] = parse(baseHex);
  const [r2, g2, b2] = parse(targetHex);
  const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
  const r = clamp(r1 * (1 - ratio) + r2 * ratio);
  const g = clamp(g1 * (1 - ratio) + g2 * ratio);
  const b = clamp(b1 * (1 - ratio) + b2 * ratio);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function resolvePalette(
  template: Template,
  themeId: string,
  brandColors?: RenderRequest["brandColors"],
  revision?: RenderRevision,
): Record<string, string> {
  const matched =
    template.palettes.find((palette) => palette.id === themeId) ??
    template.palettes[0]!;

  const roles: Record<string, string> = {
    bg: "#0F172A",
    surface: "#FFFFFF",
    text: "#0F172A",
    muted: "#334155",
    primary: "#1D4ED8",
    onPrimary: "#FFFFFF",
    accent: "#1D4ED8",
    ...matched.roles,
  };

  if (brandColors?.primary) {
    roles.primary = brandColors.primary;
    roles.onPrimary = pickContrastingInk(brandColors.primary);
  }
  if (brandColors?.secondary) {
    roles.accent = brandColors.secondary;
  }

  if (revision?.backdropTone === "darker") {
    roles.bg = mixHexColors(roles.bg, "#020617", 0.6);
  } else if (revision?.backdropTone === "lighter") {
    roles.bg = mixHexColors(roles.bg, "#F8FAFC", 0.6);
  }

  if (!matched.roles.onPrimary) {
    roles.onPrimary = pickContrastingInk(roles.primary);
  }

  return roles;
}

function resolveColorToken(
  token: string | undefined,
  palette: Record<string, string>,
  fallback: string,
): string {
  if (!token) return fallback;
  if (token.startsWith("#")) return token;
  return palette[token] ?? fallback;
}

function fieldValueForContent(fieldKey: string, content: FlyerContent): string | undefined {
  switch (fieldKey) {
    case "headline":
      return content.headline;
    case "body":
      return content.body ?? content.offer;
    case "price":
      return content.price === undefined
        ? undefined
        : formatCurrency(content.price, content.currency);
    case "oldPrice":
      return content.oldPrice === undefined
        ? undefined
        : formatCurrency(content.oldPrice, content.currency);
    case "phone":
      return formatPhoneDisplay(content.phone);
    case "businessName":
      return content.businessName;
    case "address":
      return content.address?.trim() ? content.address : undefined;
    default:
      return undefined;
  }
}

function maxLinesForField(
  fieldKey: string,
  format: FlyerFormat,
  template: Template,
): number {
  switch (fieldKey) {
    case "headline":
      return format === "fb_post"
        ? Math.min(2, template.constraints.maxHeadlineLines)
        : template.constraints.maxHeadlineLines;
    case "price":
    case "oldPrice":
    case "phone":
      return 1;
    case "businessName":
      return 2;
    case "address":
      return 2;
    case "body":
      return format === "fb_post" ? 3 : 4;
    default:
      return 3;
  }
}

export function computeProductImageSlots(
  region: TemplateRegion,
  count: number,
  format: FlyerFormat,
): TemplateRegion[] {
  const clampedCount = Math.min(Math.max(count, 1), 4);
  if (clampedCount === 1) return [region];

  const gap = format === "a4" ? 28 : 14;

  if (clampedCount === 2) {
    if (region.w >= region.h) {
      const slotW = Math.floor((region.w - gap) / 2);
      return [
        { ...region, w: slotW },
        { ...region, x: region.x + slotW + gap, w: region.w - slotW - gap },
      ];
    }
    const slotH = Math.floor((region.h - gap) / 2);
    return [
      { ...region, h: slotH },
      { ...region, y: region.y + slotH + gap, h: region.h - slotH - gap },
    ];
  }

  if (clampedCount === 3) {
    const leftW = Math.floor((region.w - gap) * 0.58);
    const rightW = region.w - leftW - gap;
    const rightH = Math.floor((region.h - gap) / 2);
    return [
      { ...region, w: leftW },
      { ...region, x: region.x + leftW + gap, w: rightW, h: rightH },
      {
        ...region,
        x: region.x + leftW + gap,
        y: region.y + rightH + gap,
        w: rightW,
        h: region.h - rightH - gap,
      },
    ];
  }

  // 4-up 2x2 grid strictly inside region
  const cellW = Math.floor((region.w - gap) / 2);
  const cellH = Math.floor((region.h - gap) / 2);
  const rightW = region.w - cellW - gap;
  const bottomH = region.h - cellH - gap;
  return [
    { ...region, w: cellW, h: cellH },
    { ...region, x: region.x + cellW + gap, w: rightW, h: cellH },
    { ...region, y: region.y + cellH + gap, w: cellW, h: bottomH },
    {
      ...region,
      x: region.x + cellW + gap,
      y: region.y + cellH + gap,
      w: rightW,
      h: bottomH,
    },
  ];
}

async function inspectImageDimensions(
  buffer: Buffer,
): Promise<{ width?: number; height?: number }> {
  try {
    const meta = await sharp(buffer).metadata();
    return { width: meta.width, height: meta.height };
  } catch {
    return {};
  }
}

function deriveRevisionFromPrompt(prompt?: string): RenderRevision | undefined {
  const normalized = prompt?.trim().toLowerCase();
  if (!normalized) return undefined;

  const emphasis: NonNullable<RenderRevision["emphasis"]> = {};
  if (/\b(?:bigger|larger|bold|prominent)\b.*\bheadline\b|\bheadline\b.*\b(?:bigger|larger|bold)\b/.test(normalized)) {
    emphasis.headline = "high";
  }
  if (/\b(?:bigger|larger|highlight|bold)\b.*\bprice\b|\bprice\b.*\b(?:bigger|larger|highlight)\b/.test(normalized)) {
    emphasis.price = "high";
  }
  if (/\b(?:bigger|larger|clearer)\b.*\b(?:phone|contact|number)\b/.test(normalized)) {
    emphasis.phone = "high";
  }

  let backdropTone: RenderRevision["backdropTone"];
  if (/\b(?:dark|darker|night|dramatic)\b/.test(normalized)) {
    backdropTone = "darker";
  } else if (/\b(?:light|lighter|bright|brighter|clean)\b/.test(normalized)) {
    backdropTone = "lighter";
  }

  let density: RenderRevision["density"];
  if (/\b(?:minimal|cleaner|simpler)\b/.test(normalized)) {
    density = "minimal";
  }

  if (Object.keys(emphasis).length === 0 && !backdropTone && !density) {
    return { emphasis: { headline: "high" } };
  }

  return {
    ...(Object.keys(emphasis).length > 0 ? { emphasis } : {}),
    ...(backdropTone ? { backdropTone } : {}),
    ...(density ? { density } : {}),
  };
}

export async function buildLayoutDocument(input: {
  template: Template;
  format: FlyerFormat;
  content: FlyerContent;
  assets: RenderRequest["assets"];
  themeId: string;
  brandColors?: RenderRequest["brandColors"];
  revision?: RenderRevision;
  revisionPrompt?: string;
}): Promise<BuiltLayoutResult> {
  const { template, format, content, assets, themeId, brandColors } = input;
  const revision = input.revision ?? deriveRevisionFromPrompt(input.revisionPrompt);
  const formatDef = template.formats[format]!;
  const formatRegions = template.regions[format] ?? {};
  const palette = resolvePalette(template, themeId, brandColors, revision);

  const fields: Record<string, LayoutField> = {};
  const images: LayoutImage[] = [];
  const resolvedImages: ResolvedAssetImage[] = [];
  const warnings: RenderIssue[] = [];
  const errors: RenderIssue[] = [];

  const templateFieldMap = new Map(template.fields.map((field) => [field.key, field]));
  const orderedFieldKeys = Array.from(
    new Set([
      ...template.fields.map((field) => field.key),
      "headline",
      "body",
      "price",
      "oldPrice",
      "phone",
      "businessName",
      "address",
      "logo",
      "productImage",
    ]),
  );

  let minFontSizeUsed = Number.POSITIVE_INFINITY;

  for (const fieldKey of orderedFieldKeys) {
    const fieldDef = templateFieldMap.get(fieldKey);
    const region = formatRegions[fieldKey];
    const isImageField =
      fieldDef?.type === "image" ||
      fieldDef?.type === "logo" ||
      fieldKey === "logo" ||
      fieldKey === "productImage";

    if (isImageField) {
      if (!region) continue;

      if (fieldKey === "logo" && assets.logoUrl) {
        const buffer = decodeAssetDataUrl(assets.logoUrl);
        if (buffer) {
          const dims = await inspectImageDimensions(buffer);
          const layoutImage: LayoutImage = {
            field: "logo",
            region,
            sourceWidth: dims.width,
            sourceHeight: dims.height,
            stretched: false,
            source: assets.logoUrl,
          };
          images.push(layoutImage);
          resolvedImages.push({
            field: "logo",
            buffer,
            region,
            sourceWidth: dims.width,
            sourceHeight: dims.height,
          });
        } else {
          warnings.push({
            code: "INVALID_IMAGE_ASSET",
            field: "logo",
            message: "Logo image could not be decoded and was skipped.",
            severity: "warning",
          });
        }
      }

      if (fieldKey === "productImage" && assets.productImageUrls.length > 0) {
        const decodedEntries: { url: string; buffer: Buffer }[] = [];
        for (const url of assets.productImageUrls.slice(0, 4)) {
          const buffer = decodeAssetDataUrl(url);
          if (buffer) {
            decodedEntries.push({ url, buffer });
          } else {
            warnings.push({
              code: "INVALID_IMAGE_ASSET",
              field: "productImage",
              message: "One uploaded product photo could not be decoded and was skipped.",
              severity: "warning",
            });
          }
        }

        if (decodedEntries.length > 0) {
          const slots = computeProductImageSlots(region, decodedEntries.length, format);
          for (let index = 0; index < decodedEntries.length; index += 1) {
            const item = decodedEntries[index]!;
            const slotRegion = slots[index]!;
            const dims = await inspectImageDimensions(item.buffer);
            images.push({
              field: "productImage",
              region: slotRegion,
              sourceWidth: dims.width,
              sourceHeight: dims.height,
              stretched: false,
              source: item.url,
            });
            resolvedImages.push({
              field: "productImage",
              buffer: item.buffer,
              region: slotRegion,
              sourceWidth: dims.width,
              sourceHeight: dims.height,
            });
          }
        }
      }

      continue;
    }

    const textValue = fieldValueForContent(fieldKey, content);
    if (textValue === undefined || textValue.length === 0) continue;

    if (!region) {
      if (fieldDef?.required) {
        errors.push({
          code: "REGION_MISSING",
          field: fieldKey,
          message: `Template ${template.meta.id} does not define a ${fieldKey} region for ${format}.`,
          severity: "error",
        });
      }
      continue;
    }

    const fieldEmphasis =
      revision?.emphasis?.[fieldKey as keyof NonNullable<RenderRevision["emphasis"]>];
    const baseWeight = region.weight ?? 400;
    const weight =
      fieldEmphasis === "high"
        ? 800
        : fieldEmphasis === "low"
          ? 400
          : baseWeight;
    const fontName = region.font ?? template.meta.license.fonts[0] ?? "Inter";
    const fontPath = resolveBundledFontPath(fontName, weight, "latin");
    const required = Boolean(fieldDef?.required);
    const critical = (CRITICAL_FIELD_KEYS as readonly string[]).includes(fieldKey);
    const maxLines = maxLinesForField(fieldKey, format, template);

    // Reserve internal horizontal/vertical padding for badge regions (e.g. price pill)
    const padX = region.format === "badge" ? Math.round(region.w * 0.08) : 0;
    const padY = region.format === "badge" ? Math.round(region.h * 0.14) : 0;
    const adjustedMaxSize =
      fieldEmphasis === "high"
        ? Math.round((region.maxSize ?? 48) * 1.28)
        : fieldEmphasis === "low"
          ? Math.max(region.minSize ?? 12, Math.round((region.maxSize ?? 48) * 0.82))
          : region.maxSize;
    const adjustedLineHeight =
      fieldEmphasis === "high"
        ? Math.max(1.04, (region.lineHeight ?? 1.2) - 0.08)
        : region.lineHeight;
    const fitRegion: TemplateRegion = {
      ...region,
      ...(adjustedMaxSize !== undefined ? { maxSize: adjustedMaxSize } : {}),
      ...(adjustedLineHeight !== undefined ? { lineHeight: adjustedLineHeight } : {}),
      w: Math.max(16, region.w - padX * 2),
      h: Math.max(16, region.h - padY * 2),
    };

    const fitted = fitText({
      field: fieldKey,
      text: textValue,
      region: fitRegion,
      fontPath,
      required,
      critical,
      maxLines,
    });

    warnings.push(...fitted.warnings);
    errors.push(...fitted.errors);

    const foreground = resolveColorToken(
      region.color,
      palette,
      palette.text ?? "#0F172A",
    );
    const backgroundColor = resolveColorToken(
      region.background,
      palette,
      palette.surface ?? "#FFFFFF",
    );

    fields[fieldKey] = {
      field: fieldKey,
      value: textValue,
      sourceText: fitted.sourceText,
      lines: fitted.lines,
      renderLines: fitted.renderLines,
      fontSize: fitted.fontSize,
      lineHeight: fitted.lineHeight,
      width: fitted.width,
      height: fitted.height,
      region,
      required,
      critical,
      color: foreground,
      backgroundColor,
      weight,
      overflowed: fitted.overflowed,
    };

    if (fitted.fontSize < minFontSizeUsed) {
      minFontSizeUsed = fitted.fontSize;
    }
  }

  return {
    layout: {
      format,
      width: formatDef.width,
      height: formatDef.height,
      safeArea: formatDef.safeArea,
      palette,
      fields,
      images,
      warnings,
      errors,
    },
    minFontSizeUsed: Number.isFinite(minFontSizeUsed) ? minFontSizeUsed : 0,
    resolvedImages,
  };
}
