import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";

import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import sharp, { type OverlayOptions } from "sharp";

import type { UploadedFlyerCatalogEntry } from "../../../src/lib/uploaded-flyer-catalog";
import type { FlyerContent } from "../../../src/schemas/flyer";
import type { RenderRevision } from "../../../src/schemas/render";
import type { Template, TemplateRegion } from "../../../src/schemas/template";
import type { LayoutDocument, LayoutField } from "../types/layout";
import { loadBundledSatoriFonts } from "./fonts";
import type { ResolvedAssetImage } from "./layout";

type SatoriNode = {
  type: string;
  props: Record<string, unknown>;
};

function h(
  type: string,
  style: Record<string, string | number | undefined>,
  children?: SatoriNode | SatoriNode[] | string | null,
): SatoriNode {
  return {
    type,
    props: {
      style,
      ...(children !== undefined && children !== null ? { children } : {}),
    },
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => `${ch}${ch}`)
          .join("")
      : clean.slice(0, 6);
  const r = Number.parseInt(full.slice(0, 2), 16) || 0;
  const g = Number.parseInt(full.slice(2, 4), 16) || 0;
  const b = Number.parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function initialsFromBusinessName(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "IF";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

function roundedMaskSvg(width: number, height: number, radius: number): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="#ffffff"/></svg>`,
  );
}

async function prepareSlotImage(input: {
  sourceBuffer: Buffer;
  slot: TemplateRegion;
  scale: 1 | 2;
  imagePosition: { x: number; y: number };
  fallbackBgHex: string;
  cornerRadius: number;
}): Promise<{ buffer: Buffer; left: number; top: number }> {
  const targetW = Math.max(1, Math.round(input.slot.w * input.scale));
  const targetH = Math.max(1, Math.round(input.slot.h * input.scale));
  const left = Math.round(input.slot.x * input.scale);
  const top = Math.round(input.slot.y * input.scale);
  const radius = Math.min(Math.round(input.cornerRadius * input.scale), Math.floor(Math.min(targetW, targetH) / 2));

  const fitMode = input.slot.fit ?? "cover";

  let fittedBuffer: Buffer;
  if (fitMode === "contain") {
    fittedBuffer = await sharp(input.sourceBuffer)
      .resize({
        width: targetW,
        height: targetH,
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();

    // Place contained image over a soft tinted panel matching the card tone
    const bgHex = input.fallbackBgHex;
    const clean = bgHex.replace("#", "");
    const r = Number.parseInt(clean.slice(0, 2), 16) || 15;
    const g = Number.parseInt(clean.slice(2, 4), 16) || 23;
    const b = Number.parseInt(clean.slice(4, 6), 16) || 42;
    fittedBuffer = await sharp({
      create: {
        width: targetW,
        height: targetH,
        channels: 4,
        background: { r, g, b, alpha: 0.14 },
      },
    })
      .composite([{ input: fittedBuffer, gravity: "centre" }])
      .png()
      .toBuffer();
  } else {
    // Cover / smart-crop with deliberate focal offset from content.imagePosition (-1..1)
    const meta = await sharp(input.sourceBuffer).metadata();
    const srcW = meta.width ?? targetW;
    const srcH = meta.height ?? targetH;
    const targetAspect = targetW / targetH;
    const srcAspect = srcW / srcH;

    let extractLeft = 0;
    let extractTop = 0;
    let extractW = srcW;
    let extractH = srcH;

    if (srcAspect > targetAspect) {
      extractW = Math.max(1, Math.round(srcH * targetAspect));
      const maxOffset = Math.max(0, srcW - extractW);
      const normX = (input.imagePosition.x + 1) / 2;
      extractLeft = Math.min(maxOffset, Math.max(0, Math.round(maxOffset * normX)));
    } else if (srcAspect < targetAspect) {
      extractH = Math.max(1, Math.round(srcW / targetAspect));
      const maxOffset = Math.max(0, srcH - extractH);
      const normY = (input.imagePosition.y + 1) / 2;
      extractTop = Math.min(maxOffset, Math.max(0, Math.round(maxOffset * normY)));
    }

    const pipeline =
      meta.width && meta.height && meta.format !== "svg"
        ? sharp(input.sourceBuffer)
            .extract({
              left: extractLeft,
              top: extractTop,
              width: extractW,
              height: extractH,
            })
            .resize({ width: targetW, height: targetH, fit: "fill" })
        : sharp(input.sourceBuffer).resize({
            width: targetW,
            height: targetH,
            fit: "cover",
            position: fitMode === "smart-crop" ? "attention" : "centre",
          });

    fittedBuffer = await pipeline.png().toBuffer();
  }

  const masked = await sharp(fittedBuffer)
    .composite([
      {
        input: roundedMaskSvg(targetW, targetH, radius),
        blend: "dest-in",
      },
    ])
    .png()
    .toBuffer();

  return { buffer: masked, left, top };
}

async function prepareLogoImage(input: {
  sourceBuffer: Buffer;
  region: TemplateRegion;
  scale: 1 | 2;
}): Promise<{ buffer: Buffer; left: number; top: number }> {
  const targetW = Math.max(1, Math.round(input.region.w * input.scale));
  const targetH = Math.max(1, Math.round(input.region.h * input.scale));
  const buffer = await sharp(input.sourceBuffer)
    .resize({
      width: targetW,
      height: targetH,
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  return {
    buffer,
    left: Math.round(input.region.x * input.scale),
    top: Math.round(input.region.y * input.scale),
  };
}

function renderTextFieldNode(field: LayoutField): SatoriNode {
  const { region } = field;
  const align = region.align ?? "left";
  const justifyContent =
    align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
  const alignItems =
    align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
  const isBadge = region.format === "badge";
  const isStrikethrough = region.format === "strikethrough";
  const fontFamily =
    region.font === "Noto Sans"
      ? "Noto Sans, Noto Sans Ext, Inter, Inter Ext"
      : "Inter, Inter Ext, Noto Sans, Noto Sans Ext";
  const padX = isBadge ? Math.round(region.w * 0.08) : 0;
  const padY = isBadge ? Math.round(region.h * 0.12) : 0;

  const lineNodes = field.renderLines.map((line, index) =>
    h(
      "div",
      {
        display: "flex",
        width: "100%",
        justifyContent,
        fontFamily,
        fontSize: field.fontSize,
        fontWeight: field.weight,
        lineHeight: field.lineHeight,
        color: field.color,
        textDecoration: isStrikethrough ? "line-through" : "none",
        whiteSpace: "pre",
        key: `${field.field}-${index}`,
      },
      line,
    ),
  );

  return h(
    "div",
    {
      position: "absolute",
      left: region.x,
      top: region.y,
      width: region.w,
      height: region.h,
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      alignItems,
      backgroundColor: isBadge ? field.backgroundColor : "transparent",
      borderRadius: isBadge ? Math.min(18, Math.round(region.h * 0.24)) : 0,
      paddingLeft: padX,
      paddingRight: padX,
      paddingTop: padY,
      paddingBottom: padY,
      overflow: "hidden",
    },
    lineNodes,
  );
}

function buildSatoriOverlayTree(input: {
  layout: LayoutDocument;
  template: Template;
  content: FlyerContent;
  hasLogo: boolean;
  productRegion?: TemplateRegion;
  revision?: RenderRevision;
}): SatoriNode {
  const { layout, content, hasLogo, productRegion, revision } = input;
  const { palette, width, height, safeArea } = layout;
  const isLandscape = layout.format === "fb_post";
  const isA4 = layout.format === "a4";
  const isMinimal = revision?.density === "minimal";
  const cardPad = isA4 ? 40 : isLandscape ? 16 : 20;
  const cardRadius = isMinimal ? (isA4 ? 24 : 14) : (isA4 ? 40 : 22);
  const accentHeight = isA4 ? 18 : 10;

  const children: SatoriNode[] = [];

  // Top brand accent strip (omitted in minimal density mode)
  if (!isMinimal) {
    children.push(
      h("div", {
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height: accentHeight,
        display: "flex",
        backgroundColor: palette.primary ?? "#1D4ED8",
      }),
    );
  }

  if (isLandscape) {
    // Landscape: solid surface panel behind text column
    const headlineRegion = layout.fields.headline?.region;
    const panelLeft = Math.max(safeArea - 8, (headlineRegion?.x ?? 56) - cardPad);
    const panelWidth = Math.min(width - safeArea - panelLeft, (headlineRegion?.w ?? 636) + cardPad * 2);
    children.push(
      h("div", {
        position: "absolute",
        left: panelLeft,
        top: safeArea,
        width: panelWidth,
        height: height - safeArea * 2,
        display: "flex",
        backgroundColor: palette.surface ?? "#FFFFFF",
        borderRadius: cardRadius,
        border: isMinimal ? "none" : `2px solid ${hexToRgba(palette.accent ?? palette.primary ?? "#1D4ED8", 0.25)}`,
      }),
    );

    // Subtle divider above contact bar
    const phoneRegion = layout.fields.phone?.region;
    if (phoneRegion && !isMinimal) {
      children.push(
        h("div", {
          position: "absolute",
          left: panelLeft + cardPad,
          top: phoneRegion.y - 8,
          width: panelWidth - cardPad * 2,
          height: 2,
          display: "flex",
          backgroundColor: hexToRgba(palette.muted ?? "#334155", 0.25),
        }),
      );
    }
  } else {
    // Portrait / A4: header surface bar + main copy & footer surface panel
    const headerRegions = [layout.fields.businessName?.region, input.template.regions[layout.format]?.logo].filter(
      (r): r is TemplateRegion => Boolean(r),
    );
    const headerTop = headerRegions.length
      ? Math.max(safeArea, Math.min(...headerRegions.map((r) => r.y)) - Math.round(cardPad * 0.6))
      : safeArea;
    const headerBottom = headerRegions.length
      ? Math.max(...headerRegions.map((r) => r.y + r.h)) + Math.round(cardPad * 0.6)
      : safeArea + 100;

    const panelLeft = safeArea;
    const panelWidth = width - safeArea * 2;

    // Header bar panel
    children.push(
      h("div", {
        position: "absolute",
        left: panelLeft,
        top: headerTop,
        width: panelWidth,
        height: Math.max(64, headerBottom - headerTop),
        display: "flex",
        backgroundColor: palette.surface ?? "#FFFFFF",
        borderRadius: cardRadius,
        border: isMinimal ? "none" : `2px solid ${hexToRgba(palette.accent ?? palette.primary ?? "#1D4ED8", 0.22)}`,
      }),
    );

    // Lower copy + price + contact surface card (below productImage window)
    const lowerTop = productRegion
      ? productRegion.y + productRegion.h + Math.round(cardPad * 0.8)
      : headerBottom + cardPad;
    const lowerBottom = height - safeArea;
    children.push(
      h("div", {
        position: "absolute",
        left: panelLeft,
        top: lowerTop,
        width: panelWidth,
        height: Math.max(180, lowerBottom - lowerTop),
        display: "flex",
        backgroundColor: palette.surface ?? "#FFFFFF",
        borderRadius: cardRadius,
        border: isMinimal ? "none" : `2px solid ${hexToRgba(palette.accent ?? palette.primary ?? "#1D4ED8", 0.22)}`,
      }),
    );

    // Contact divider line above phone/address
    const phoneRegion = layout.fields.phone?.region;
    if (phoneRegion && !isMinimal) {
      children.push(
        h("div", {
          position: "absolute",
          left: panelLeft + cardPad,
          top: phoneRegion.y - Math.round(cardPad * 0.5),
          width: panelWidth - cardPad * 2,
          height: isA4 ? 4 : 2,
          display: "flex",
          backgroundColor: hexToRgba(palette.muted ?? "#334155", 0.25),
        }),
      );
    }
  }

  // Border accent frame around product image showcase window
  if (productRegion && !isMinimal) {
    children.push(
      h("div", {
        position: "absolute",
        left: productRegion.x - 2,
        top: productRegion.y - 2,
        width: productRegion.w + 4,
        height: productRegion.h + 4,
        display: "flex",
        borderRadius: (isA4 ? 36 : 20) + 2,
        border: `2px solid ${hexToRgba(palette.accent ?? palette.primary ?? "#FFFFFF", 0.35)}`,
        backgroundColor: "transparent",
      }),
    );
  }

  // Monogram fallback badge in logo region when user has not uploaded a brand logo
  const logoRegion = input.template.regions[layout.format]?.logo;
  if (!hasLogo && logoRegion) {
    const monogramSize = Math.max(18, Math.round(Math.min(logoRegion.w, logoRegion.h) * 0.42));
    children.push(
      h(
        "div",
        {
          position: "absolute",
          left: logoRegion.x,
          top: logoRegion.y,
          width: logoRegion.w,
          height: logoRegion.h,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: palette.primary ?? "#1D4ED8",
          color: palette.onPrimary ?? "#FFFFFF",
          borderRadius: Math.min(18, Math.round(Math.min(logoRegion.w, logoRegion.h) * 0.22)),
          fontFamily: "Inter, Inter Ext, Noto Sans, Noto Sans Ext",
          fontWeight: 800,
          fontSize: monogramSize,
        },
        initialsFromBusinessName(content.businessName),
      ),
    );
  }

  // Render every laid-out text field from validated LayoutDocument
  for (const field of Object.values(layout.fields)) {
    children.push(renderTextFieldNode(field));
  }

  return h(
    "div",
    {
      position: "relative",
      width,
      height,
      display: "flex",
      backgroundColor: "transparent",
      fontFamily: "Inter, Inter Ext, Noto Sans, Noto Sans Ext",
    },
    children,
  );
}

export async function composeFlyerImage(input: {
  layout: LayoutDocument;
  template: Template;
  entry: UploadedFlyerCatalogEntry;
  content: FlyerContent;
  resolvedImages: ResolvedAssetImage[];
  scale: 1 | 2;
  output: "png" | "jpg";
  revision?: RenderRevision;
}): Promise<Buffer> {
  const { layout, template, entry, content, resolvedImages, scale, output, revision } = input;
  const outWidth = layout.width * scale;
  const outHeight = layout.height * scale;

  const assetPath = join(
    process.cwd(),
    "public",
    "flyers-images",
    basename(entry.assetPath),
  );
  const masterArtwork = await readFile(assetPath);

  // 1. Base backdrop from master template artwork with atmospheric color tint
  const bgHex = layout.palette.bg ?? "#0F172A";
  const bgClean = bgHex.replace("#", "");
  const bgR = Number.parseInt(bgClean.slice(0, 2), 16) || 15;
  const bgG = Number.parseInt(bgClean.slice(2, 4), 16) || 23;
  const bgB = Number.parseInt(bgClean.slice(4, 6), 16) || 42;

  const backdropBase = await sharp(masterArtwork)
    .resize({
      width: outWidth,
      height: outHeight,
      fit: "cover",
      position: entry.thumbnailFocalPoint,
    })
    .blur(scale === 2 ? 12 : 6)
    .png()
    .toBuffer();

  const scrimAlpha =
    revision?.backdropTone === "darker"
      ? 0.86
      : revision?.backdropTone === "lighter"
        ? 0.5
        : revision?.density === "minimal"
          ? 0.82
          : 0.72;
  const scrimOverlay = await sharp({
    create: {
      width: outWidth,
      height: outHeight,
      channels: 4,
      background: { r: bgR, g: bgG, b: bgB, alpha: scrimAlpha },
    },
  })
    .png()
    .toBuffer();

  const composites: OverlayOptions[] = [
    { input: scrimOverlay, left: 0, top: 0 },
  ];

  // 2. Hero showcase window: uploaded user product photo(s) OR crisp un-scrimmed template artwork
  const productRegion = template.regions[layout.format]?.productImage;
  const productImages = resolvedImages.filter((item) => item.field === "productImage");
  const isA4 = layout.format === "a4";
  const slotRadius = isA4 ? 36 : 20;

  if (productImages.length > 0) {
    for (const productImg of productImages) {
      const prepared = await prepareSlotImage({
        sourceBuffer: productImg.buffer,
        slot: productImg.region,
        scale,
        imagePosition: content.imagePosition,
        fallbackBgHex: layout.palette.surface ?? "#FFFFFF",
        cornerRadius: productImages.length > 1 ? Math.round(slotRadius * 0.75) : slotRadius,
      });
      composites.push({
        input: prepared.buffer,
        left: prepared.left,
        top: prepared.top,
      });
    }
  } else if (productRegion) {
    const heroArtwork = await prepareSlotImage({
      sourceBuffer: masterArtwork,
      slot: { ...productRegion, fit: "cover" },
      scale,
      imagePosition: content.imagePosition,
      fallbackBgHex: layout.palette.bg ?? "#0F172A",
      cornerRadius: slotRadius,
    });
    composites.push({
      input: heroArtwork.buffer,
      left: heroArtwork.left,
      top: heroArtwork.top,
    });
  }

  // 3. Structured typography, panels, price badge & decor via Satori -> Resvg
  const logoImage = resolvedImages.find((item) => item.field === "logo");
  const fonts = await loadBundledSatoriFonts(template.meta.license.fonts);
  const tree = buildSatoriOverlayTree({
    layout,
    template,
    content,
    hasLogo: Boolean(logoImage),
    productRegion,
    revision,
  });

  const svg = await satori(tree as unknown as React.ReactNode, {
    width: layout.width,
    height: layout.height,
    fonts,
  });

  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: outWidth },
  });
  const typographyPng = Buffer.from(resvg.render().asPng());
  composites.push({ input: typographyPng, left: 0, top: 0 });

  // 4. Transparent brand logo composited cleanly in logo region
  if (logoImage) {
    const preparedLogo = await prepareLogoImage({
      sourceBuffer: logoImage.buffer,
      region: logoImage.region,
      scale,
    });
    composites.push({
      input: preparedLogo.buffer,
      left: preparedLogo.left,
      top: preparedLogo.top,
    });
  }

  const composed = sharp(backdropBase).composite(composites);
  return output === "jpg"
    ? composed.flatten({ background: bgHex }).jpeg({ quality: 92 }).toBuffer()
    : composed.png().toBuffer();
}
