import { FORMAT_SIZES, type FlyerFormat } from "@/schemas/format";
import type { Template, TemplateField, TemplateRegion } from "@/schemas/template";

export type TemplateLayoutArchetype =
  | "hero-split"
  | "editorial-card"
  | "celebration-poster"
  | "catalog-technical";

export type ThumbnailFocalPoint =
  | "centre"
  | "north"
  | "south"
  | "attention";

export type UploadedFlyerCatalogEntry = {
  id: string;
  version: number;
  title: string;
  category: string;
  tags: string[];
  style: string;
  alt: string;
  archetype: TemplateLayoutArchetype;
  /** Optimized 480x600 WebP card thumbnail (<= 80 KB, fixed 4:5 aspect ratio). */
  thumbnailSrc: string;
  /** Optimized natural-aspect WebP preview (<= 200 KB) for full-view inspection. */
  previewSrc: string;
  /** Browser-facing card image path (points to optimized thumbnailSrc). */
  imageSrc: string;
  /** Server/render-worker full-resolution master PNG path on disk. */
  assetPath: string;
  /** Legacy public path alias retained for existing drafts/lookups. */
  legacyImageSrc: string;
  /** Natural dimensions of the master artwork for layout/aspect metadata. */
  naturalWidth: number;
  naturalHeight: number;
  /** Deliberate focal point used when cropping into fixed-ratio card frames. */
  thumbnailFocalPoint: ThumbnailFocalPoint;
  /** CSS object-position corresponding to thumbnailFocalPoint. */
  objectPositionClass: string;
  /** Curated high-contrast palettes tailored to this template's visual direction. */
  palettes: Template["palettes"];
  /** Template-specific structured content fields. */
  fields: TemplateField[];
  /** Explicit attribution, license type, source URL, and commercially licensed fonts. */
  license: Template["meta"]["license"];
  constraints: Template["constraints"];
};

const FORMAT_SAFE_AREAS: Record<FlyerFormat, number> = {
  ig_post: 48,
  status: 64,
  story: 64,
  fb_post: 36,
  a4: 120,
};

const TEMPLATE_FORMATS: Template["formats"] = Object.fromEntries(
  (Object.entries(FORMAT_SIZES) as [FlyerFormat, { width: number; height: number }][]).map(
    ([format, dimensions]) => [
      format,
      { ...dimensions, safeArea: FORMAT_SAFE_AREAS[format] },
    ],
  ),
) as Template["formats"];

function buildRegionsForFormat(
  format: FlyerFormat,
  archetype: TemplateLayoutArchetype,
): Record<string, TemplateRegion> {
  if (format === "fb_post") {
    // 1200 x 630, safeArea 36 -> usable X [36..1164], Y [36..594]
    const imageOnLeft = archetype === "editorial-card";
    const textX = imageOnLeft ? 508 : 56;
    const textW = 636;
    const imageX = imageOnLeft ? 56 : 716;
    const imageW = 428;

    return {
      logo: { x: textX, y: 48, w: 84, h: 60, fit: "contain", background: "surface" },
      businessName: {
        x: textX + 98,
        y: 52,
        w: textW - 98,
        h: 52,
        font: "Inter",
        weight: 700,
        minSize: 14,
        maxSize: 26,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "accent",
        background: "surface",
        align: "left",
      },
      headline: {
        x: textX,
        y: 120,
        w: textW,
        h: 148,
        font: "Inter",
        weight: 800,
        minSize: 18,
        maxSize: 44,
        lineHeight: 1.1,
        overflow: "shrink",
        color: "text",
        background: "surface",
        align: "left",
      },
      body: {
        x: textX,
        y: 276,
        w: textW,
        h: 92,
        font: "Noto Sans",
        weight: 400,
        minSize: 13,
        maxSize: 20,
        lineHeight: 1.25,
        overflow: "truncate",
        color: "muted",
        background: "surface",
        align: "left",
      },
      price: {
        x: textX,
        y: 380,
        w: 344,
        h: 78,
        font: "Inter",
        weight: 800,
        minSize: 18,
        maxSize: 42,
        lineHeight: 1.1,
        overflow: "shrink",
        color: "onPrimary",
        background: "primary",
        format: "badge",
        align: "center",
      },
      oldPrice: {
        x: textX + 360,
        y: 396,
        w: textW - 360,
        h: 48,
        font: "Inter",
        weight: 600,
        minSize: 14,
        maxSize: 24,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "muted",
        background: "surface",
        format: "strikethrough",
        align: "left",
      },
      phone: {
        x: textX,
        y: 478,
        w: 280,
        h: 92,
        font: "Inter",
        weight: 700,
        minSize: 15,
        maxSize: 26,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "text",
        background: "surface",
        align: "left",
      },
      address: {
        x: textX + 292,
        y: 478,
        w: textW - 292,
        h: 92,
        font: "Noto Sans",
        weight: 400,
        minSize: 12,
        maxSize: 18,
        lineHeight: 1.25,
        overflow: "shrink",
        color: "muted",
        background: "surface",
        align: "right",
      },
      productImage: {
        x: imageX,
        y: 48,
        w: imageW,
        h: 522,
        fit: archetype === "catalog-technical" ? "contain" : "cover",
        shadow: true,
        mask: "rounded-xl",
        background: "bg",
      },
    };
  }

  if (format === "a4") {
    // 2480 x 3508, safeArea 120 -> usable X [120..2360] (2240), Y [120..3388] (3268)
    const centered = archetype === "celebration-poster";
    const padX = 160;
    const innerW = 2160;
    const imageY = archetype === "catalog-technical" ? 420 : 460;
    const imageH = archetype === "celebration-poster" ? 1120 : 1220;
    const contentTop = imageY + imageH + 84;

    return {
      logo: { x: padX, y: 168, w: 260, h: 176, fit: "contain", background: "surface" },
      businessName: {
        x: padX + 296,
        y: 184,
        w: innerW - 296,
        h: 148,
        font: "Inter",
        weight: 700,
        minSize: 28,
        maxSize: 64,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "accent",
        background: "surface",
        align: "left",
      },
      productImage: {
        x: padX,
        y: imageY,
        w: innerW,
        h: imageH,
        fit: archetype === "catalog-technical" ? "contain" : "cover",
        shadow: true,
        mask: "rounded-2xl",
        background: "bg",
      },
      headline: {
        x: padX,
        y: contentTop,
        w: innerW,
        h: 440,
        font: "Inter",
        weight: 800,
        minSize: 40,
        maxSize: 120,
        lineHeight: 1.08,
        overflow: "shrink",
        color: "text",
        background: "surface",
        align: centered ? "center" : "left",
      },
      body: {
        x: padX,
        y: contentTop + 468,
        w: innerW,
        h: 312,
        font: "Noto Sans",
        weight: 400,
        minSize: 28,
        maxSize: 54,
        lineHeight: 1.3,
        overflow: "truncate",
        color: "muted",
        background: "surface",
        align: centered ? "center" : "left",
      },
      price: {
        x: padX,
        y: contentTop + 816,
        w: 1080,
        h: 224,
        font: "Inter",
        weight: 800,
        minSize: 44,
        maxSize: 112,
        lineHeight: 1.1,
        overflow: "shrink",
        color: "onPrimary",
        background: "primary",
        format: "badge",
        align: "center",
      },
      oldPrice: {
        x: padX + 1120,
        y: contentTop + 860,
        w: innerW - 1120,
        h: 136,
        font: "Inter",
        weight: 600,
        minSize: 32,
        maxSize: 64,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "muted",
        background: "surface",
        format: "strikethrough",
        align: "left",
      },
      phone: {
        x: padX,
        y: 3060,
        w: 980,
        h: 248,
        font: "Inter",
        weight: 700,
        minSize: 34,
        maxSize: 68,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "text",
        background: "surface",
        align: "left",
      },
      address: {
        x: padX + 1020,
        y: 3060,
        w: innerW - 1020,
        h: 248,
        font: "Noto Sans",
        weight: 400,
        minSize: 26,
        maxSize: 48,
        lineHeight: 1.25,
        overflow: "shrink",
        color: "muted",
        background: "surface",
        align: "right",
      },
    };
  }

  if (format === "status" || format === "story") {
    // 1080 x 1920, safeArea 64 -> usable X [64..1016] (952), Y [64..1856] (1792)
    // Story reserves extra top/bottom breathing room inside safeArea for social chrome.
    const topOffset = format === "story" ? 132 : 88;
    const bottomLimit = format === "story" ? 1788 : 1832;
    const padX = 80;
    const innerW = 920;
    const centered = archetype === "celebration-poster";
    const imageY = topOffset + 124;
    const imageH = format === "story" ? 640 : 700;
    const contentTop = imageY + imageH + 44;

    return {
      logo: { x: padX, y: topOffset, w: 120, h: 92, fit: "contain", background: "surface" },
      businessName: {
        x: padX + 138,
        y: topOffset + 10,
        w: innerW - 138,
        h: 76,
        font: "Inter",
        weight: 700,
        minSize: 16,
        maxSize: 34,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "accent",
        background: "surface",
        align: "left",
      },
      productImage: {
        x: padX,
        y: imageY,
        w: innerW,
        h: imageH,
        fit: archetype === "catalog-technical" ? "contain" : "cover",
        shadow: true,
        mask: "rounded-xl",
        background: "bg",
      },
      headline: {
        x: padX,
        y: contentTop,
        w: innerW,
        h: 248,
        font: "Inter",
        weight: 800,
        minSize: 22,
        maxSize: 64,
        lineHeight: 1.1,
        overflow: "shrink",
        color: "text",
        background: "surface",
        align: centered ? "center" : "left",
      },
      body: {
        x: padX,
        y: contentTop + 264,
        w: innerW,
        h: 176,
        font: "Noto Sans",
        weight: 400,
        minSize: 16,
        maxSize: 28,
        lineHeight: 1.3,
        overflow: "truncate",
        color: "muted",
        background: "surface",
        align: centered ? "center" : "left",
      },
      price: {
        x: padX,
        y: contentTop + 464,
        w: 480,
        h: 112,
        font: "Inter",
        weight: 800,
        minSize: 24,
        maxSize: 56,
        lineHeight: 1.1,
        overflow: "shrink",
        color: "onPrimary",
        background: "primary",
        format: "badge",
        align: "center",
      },
      oldPrice: {
        x: padX + 504,
        y: contentTop + 488,
        w: innerW - 504,
        h: 64,
        font: "Inter",
        weight: 600,
        minSize: 18,
        maxSize: 32,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "muted",
        background: "surface",
        format: "strikethrough",
        align: "left",
      },
      phone: {
        x: padX,
        y: bottomLimit - 132,
        w: 420,
        h: 116,
        font: "Inter",
        weight: 700,
        minSize: 18,
        maxSize: 34,
        lineHeight: 1.15,
        overflow: "shrink",
        color: "text",
        background: "surface",
        align: "left",
      },
      address: {
        x: padX + 440,
        y: bottomLimit - 132,
        w: innerW - 440,
        h: 116,
        font: "Noto Sans",
        weight: 400,
        minSize: 14,
        maxSize: 24,
        lineHeight: 1.25,
        overflow: "shrink",
        color: "muted",
        background: "surface",
        align: "right",
      },
    };
  }

  // Default: ig_post (1080 x 1350, safeArea 48 -> usable X [48..1032] (984), Y [48..1302] (1254))
  const padX = 68;
  const innerW = 944;
  const centered = archetype === "celebration-poster";
  const imageH = archetype === "celebration-poster" ? 410 : 450;
  const imageY = 176;
  const contentTop = imageY + imageH + 34;

  return {
    logo: { x: padX, y: 68, w: 116, h: 84, fit: "contain", background: "surface" },
    businessName: {
      x: padX + 134,
      y: 74,
      w: innerW - 134,
      h: 72,
      font: "Inter",
      weight: 700,
      minSize: 15,
      maxSize: 32,
      lineHeight: 1.15,
      overflow: "shrink",
      color: "accent",
      background: "surface",
      align: "left",
    },
    productImage: {
      x: padX,
      y: imageY,
      w: innerW,
      h: imageH,
      fit: archetype === "catalog-technical" ? "contain" : "cover",
      shadow: true,
      mask: "rounded-xl",
      background: "bg",
    },
    headline: {
      x: padX,
      y: contentTop,
      w: innerW,
      h: 204,
      font: "Inter",
      weight: 800,
      minSize: 20,
      maxSize: 56,
      lineHeight: 1.08,
      overflow: "shrink",
      color: "text",
      background: "surface",
      align: centered ? "center" : "left",
    },
    body: {
      x: padX,
      y: contentTop + 216,
      w: innerW,
      h: 132,
      font: "Noto Sans",
      weight: 400,
      minSize: 15,
      maxSize: 26,
      lineHeight: 1.28,
      overflow: "truncate",
      color: "muted",
      background: "surface",
      align: centered ? "center" : "left",
    },
    price: {
      x: padX,
      y: contentTop + 364,
      w: 472,
      h: 98,
      font: "Inter",
      weight: 800,
      minSize: 22,
      maxSize: 50,
      lineHeight: 1.1,
      overflow: "shrink",
      color: "onPrimary",
      background: "primary",
      format: "badge",
      align: "center",
    },
    oldPrice: {
      x: padX + 494,
      y: contentTop + 384,
      w: innerW - 494,
      h: 58,
      font: "Inter",
      weight: 600,
      minSize: 16,
      maxSize: 30,
      lineHeight: 1.15,
      overflow: "shrink",
      color: "muted",
      background: "surface",
      format: "strikethrough",
      align: "left",
    },
    phone: {
      x: padX,
      y: 1180,
      w: 440,
      h: 102,
      font: "Inter",
      weight: 700,
      minSize: 16,
      maxSize: 32,
      lineHeight: 1.15,
      overflow: "shrink",
      color: "text",
      background: "surface",
      align: "left",
    },
    address: {
      x: padX + 460,
      y: 1180,
      w: innerW - 460,
      h: 102,
      font: "Noto Sans",
      weight: 400,
      minSize: 14,
      maxSize: 22,
      lineHeight: 1.25,
      overflow: "shrink",
      color: "muted",
      background: "surface",
      align: "right",
    },
  };
}

function buildTemplateRegions(archetype: TemplateLayoutArchetype): Template["regions"] {
  return {
    ig_post: buildRegionsForFormat("ig_post", archetype),
    status: buildRegionsForFormat("status", archetype),
    story: buildRegionsForFormat("story", archetype),
    fb_post: buildRegionsForFormat("fb_post", archetype),
    a4: buildRegionsForFormat("a4", archetype),
  };
}

function buildTemplateDecor(archetype: TemplateLayoutArchetype): Template["decor"] {
  if (archetype === "celebration-poster") {
    return [
      { type: "shape", kind: "scrim", x: 0, y: 0, w: 1, h: 1, fill: "bg", opacity: 0.72 },
      { type: "line", kind: "accent-bar", x: 0, y: 0, w: 1, h: 10, fill: "primary", opacity: 1 },
    ];
  }
  if (archetype === "catalog-technical") {
    return [
      { type: "shape", kind: "scrim", x: 0, y: 0, w: 1, h: 1, fill: "bg", opacity: 0.82 },
      { type: "line", kind: "accent-bar", x: 0, y: 0, w: 1, h: 12, fill: "primary", opacity: 1 },
    ];
  }
  return [
    { type: "shape", kind: "scrim", x: 0, y: 0, w: 1, h: 1, fill: "bg", opacity: 0.78 },
    { type: "line", kind: "accent-bar", x: 0, y: 0, w: 1, h: 10, fill: "primary", opacity: 1 },
  ];
}

// Reusable template-specific field profiles
const FOOD_PROMO_FIELDS: TemplateField[] = [
  { key: "headline", type: "text", required: true, maxLength: 90 },
  { key: "body", type: "text", required: false, maxLength: 280 },
  { key: "price", type: "price", required: false },
  { key: "oldPrice", type: "price", required: false },
  { key: "phone", type: "phone", required: true },
  { key: "businessName", type: "text", required: true, maxLength: 80 },
  { key: "address", type: "text", required: false, maxLength: 180 },
  { key: "productImage", type: "image", required: false },
  { key: "logo", type: "logo", required: false },
];

const SOLAR_TECH_FIELDS: TemplateField[] = [
  { key: "headline", type: "text", required: true, maxLength: 110 },
  { key: "body", type: "text", required: false, maxLength: 420 },
  { key: "price", type: "price", required: false },
  { key: "oldPrice", type: "price", required: false },
  { key: "phone", type: "phone", required: true },
  { key: "businessName", type: "text", required: true, maxLength: 100 },
  { key: "address", type: "text", required: false, maxLength: 200 },
  { key: "productImage", type: "image", required: false },
  { key: "logo", type: "logo", required: false },
];

const EVENT_POSTER_FIELDS: TemplateField[] = [
  { key: "headline", type: "text", required: true, maxLength: 90 },
  { key: "body", type: "text", required: false, maxLength: 340 },
  { key: "price", type: "price", required: false },
  { key: "phone", type: "phone", required: true },
  { key: "businessName", type: "text", required: true, maxLength: 90 },
  { key: "address", type: "text", required: false, maxLength: 200 },
  { key: "productImage", type: "image", required: false },
  { key: "logo", type: "logo", required: false },
];

const CONFERENCE_FIELDS: TemplateField[] = [
  { key: "headline", type: "text", required: true, maxLength: 100 },
  { key: "body", type: "text", required: false, maxLength: 460 },
  { key: "price", type: "price", required: false },
  { key: "phone", type: "phone", required: true },
  { key: "businessName", type: "text", required: true, maxLength: 100 },
  { key: "address", type: "text", required: false, maxLength: 220 },
  { key: "productImage", type: "image", required: false },
  { key: "logo", type: "logo", required: false },
];

const SERVICE_BUSINESS_FIELDS: TemplateField[] = [
  { key: "headline", type: "text", required: true, maxLength: 95 },
  { key: "body", type: "text", required: false, maxLength: 360 },
  { key: "price", type: "price", required: false },
  { key: "oldPrice", type: "price", required: false },
  { key: "phone", type: "phone", required: true },
  { key: "businessName", type: "text", required: true, maxLength: 90 },
  { key: "address", type: "text", required: false, maxLength: 180 },
  { key: "productImage", type: "image", required: false },
  { key: "logo", type: "logo", required: false },
];

// Curated WCAG-verified palettes (each role pair >= 4.5:1)
const PALETTES = {
  warmCitrus: {
    id: "warm-citrus",
    roles: {
      bg: "#1F120A",
      surface: "#FFFDF9",
      text: "#18100A",
      muted: "#574133",
      primary: "#C2410C",
      onPrimary: "#FFFFFF",
      accent: "#9A3412",
    },
  },
  midnightEmber: {
    id: "midnight-ember",
    roles: {
      bg: "#140E0C",
      surface: "#1C1411",
      text: "#FFFBEB",
      muted: "#E7D5C4",
      primary: "#F59E0B",
      onPrimary: "#09090B",
      accent: "#FBBF24",
    },
  },
  clinicalCobalt: {
    id: "clinical-cobalt",
    roles: {
      bg: "#0A192F",
      surface: "#F8FAFC",
      text: "#0F172A",
      muted: "#334155",
      primary: "#1D4ED8",
      onPrimary: "#FFFFFF",
      accent: "#1E40AF",
    },
  },
  deepSlate: {
    id: "deep-slate",
    roles: {
      bg: "#09111F",
      surface: "#0F172A",
      text: "#F8FAFC",
      muted: "#CBD5E1",
      primary: "#38BDF8",
      onPrimary: "#09090B",
      accent: "#7DD3FC",
    },
  },
  festiveCoral: {
    id: "festive-coral",
    roles: {
      bg: "#260D17",
      surface: "#FFF9FA",
      text: "#1E0A12",
      muted: "#59283B",
      primary: "#BE123C",
      onPrimary: "#FFFFFF",
      accent: "#9F1239",
    },
  },
  celebrationPlum: {
    id: "celebration-plum",
    roles: {
      bg: "#1B0B2E",
      surface: "#23103A",
      text: "#FAF5FF",
      muted: "#E2D4F0",
      primary: "#FACC15",
      onPrimary: "#09090B",
      accent: "#FDE047",
    },
  },
  freshAqua: {
    id: "fresh-aqua",
    roles: {
      bg: "#082F49",
      surface: "#FFFFFF",
      text: "#0C2538",
      muted: "#33536B",
      primary: "#0369A1",
      onPrimary: "#FFFFFF",
      accent: "#0E7490",
    },
  },
  crispMint: {
    id: "crisp-mint",
    roles: {
      bg: "#052E2B",
      surface: "#F0FDFA",
      text: "#0F2927",
      muted: "#2D524E",
      primary: "#0F766E",
      onPrimary: "#FFFFFF",
      accent: "#115E59",
    },
  },
  royalGold: {
    id: "royal-gold",
    roles: {
      bg: "#0C0A09",
      surface: "#171412",
      text: "#FAFAF9",
      muted: "#D6D3D1",
      primary: "#EAB308",
      onPrimary: "#09090B",
      accent: "#FACC15",
    },
  },
  velvetBurgundy: {
    id: "velvet-burgundy",
    roles: {
      bg: "#240812",
      surface: "#2E0C18",
      text: "#FFF5F7",
      muted: "#F3CFD9",
      primary: "#F59E0B",
      onPrimary: "#09090B",
      accent: "#FBBF24",
    },
  },
  heritageTerracotta: {
    id: "heritage-terracotta",
    roles: {
      bg: "#271208",
      surface: "#FFFBF5",
      text: "#1F120A",
      muted: "#573B2A",
      primary: "#9A3412",
      onPrimary: "#FFFFFF",
      accent: "#7C2D12",
    },
  },
  electricTurf: {
    id: "electric-turf",
    roles: {
      bg: "#052E16",
      surface: "#0A2416",
      text: "#F0FDF4",
      muted: "#BBF7D0",
      primary: "#22C55E",
      onPrimary: "#052E16",
      accent: "#4ADE80",
    },
  },
  executiveNavy: {
    id: "executive-navy",
    roles: {
      bg: "#0B1F3A",
      surface: "#FFFFFF",
      text: "#0B1F3A",
      muted: "#334155",
      primary: "#1E3A8A",
      onPrimary: "#FFFFFF",
      accent: "#1D4ED8",
    },
  },
  solarNavyGold: {
    id: "solar-navy-gold",
    roles: {
      bg: "#0B1F3A",
      surface: "#0F2747",
      text: "#FFFFFF",
      muted: "#CBD5E1",
      primary: "#F59E0B",
      onPrimary: "#09090B",
      accent: "#FBBF24",
    },
  },
  solarCleanDay: {
    id: "solar-clean-day",
    roles: {
      bg: "#0B1F3A",
      surface: "#FFFFFF",
      text: "#0F172A",
      muted: "#334155",
      primary: "#0F766E",
      onPrimary: "#FFFFFF",
      accent: "#0369A1",
    },
  },
  solarEcoGreen: {
    id: "solar-eco-green",
    roles: {
      bg: "#062C22",
      surface: "#F8FAFC",
      text: "#062C22",
      muted: "#2E5448",
      primary: "#15803D",
      onPrimary: "#FFFFFF",
      accent: "#166534",
    },
  },
} as const;

export const CATALOG_PALETTE_IDS = [
  "uploaded-default",
  ...Object.values(PALETTES).map((palette) => palette.id),
] as const;

/**
 * Curated flyer design catalog. Every entry points at verified master artwork
 * in public/flyers-images/ plus generated WebP thumbnails (<= 80 KB) and previews (<= 200 KB).
 */
export const UPLOADED_FLYER_TEMPLATES: readonly UploadedFlyerCatalogEntry[] = [
  {
    id: "uploaded-quickbite",
    version: 1,
    title: "Food App Flyer",
    category: "Food",
    tags: ["food", "app", "launch", "delivery"],
    style: "bold and energetic",
    alt: "QuickBite food app promotional flyer",
    archetype: "hero-split",
    thumbnailSrc: "/flyers-thumbs/uploaded-quickbite.webp",
    previewSrc: "/flyers-previews/uploaded-quickbite.webp",
    imageSrc: "/flyers-thumbs/uploaded-quickbite.webp",
    assetPath: "public/flyers-images/QuickBite.png",
    legacyImageSrc: "/flyers-images/QuickBite.png",
    naturalWidth: 2736,
    naturalHeight: 3420,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.warmCitrus, PALETTES.midnightEmber],
    fields: FOOD_PROMO_FIELDS,
    license: {
      author: "iFlyerAI Studio — Food & Hospitality Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-quickbite",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-quickbite-launch",
    version: 1,
    title: "QuickBite Launch Flyer",
    category: "Food",
    tags: ["food", "app", "launch", "restaurant"],
    style: "warm and editorial",
    alt: "QuickBite launch promotional flyer",
    archetype: "hero-split",
    thumbnailSrc: "/flyers-thumbs/uploaded-quickbite-launch.webp",
    previewSrc: "/flyers-previews/uploaded-quickbite-launch.webp",
    imageSrc: "/flyers-thumbs/uploaded-quickbite-launch.webp",
    assetPath: "public/flyers-images/QuickBite launch.png",
    legacyImageSrc: "/flyers-images/QuickBite launch.png",
    naturalWidth: 3648,
    naturalHeight: 4560,
    thumbnailFocalPoint: "north",
    objectPositionClass: "object-top",
    palettes: [PALETTES.midnightEmber, PALETTES.warmCitrus],
    fields: FOOD_PROMO_FIELDS,
    license: {
      author: "iFlyerAI Studio — Food & Hospitality Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-quickbite-launch",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-ai-medicine",
    version: 1,
    title: "AI in Medicine Flyer",
    category: "Business",
    tags: ["technology", "health", "conference", "webinar"],
    style: "clean and informative",
    alt: "AI in medicine event flyer",
    archetype: "editorial-card",
    thumbnailSrc: "/flyers-thumbs/uploaded-ai-medicine.webp",
    previewSrc: "/flyers-previews/uploaded-ai-medicine.webp",
    imageSrc: "/flyers-thumbs/uploaded-ai-medicine.webp",
    assetPath: "public/flyers-images/AI IN Medicine.png",
    legacyImageSrc: "/flyers-images/AI IN Medicine.png",
    naturalWidth: 2160,
    naturalHeight: 2700,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.clinicalCobalt, PALETTES.deepSlate],
    fields: CONFERENCE_FIELDS,
    license: {
      author: "iFlyerAI Studio — Business & Conferences Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-ai-medicine",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-birthday",
    version: 1,
    title: "Birthday Flyer",
    category: "Events",
    tags: ["birthday", "celebration", "party"],
    style: "bright and celebratory",
    alt: "Birthday celebration flyer",
    archetype: "celebration-poster",
    thumbnailSrc: "/flyers-thumbs/uploaded-birthday.webp",
    previewSrc: "/flyers-previews/uploaded-birthday.webp",
    imageSrc: "/flyers-thumbs/uploaded-birthday.webp",
    assetPath: "public/flyers-images/Birthday.png",
    legacyImageSrc: "/flyers-images/Birthday.png",
    naturalWidth: 3072,
    naturalHeight: 3840,
    thumbnailFocalPoint: "north",
    objectPositionClass: "object-top",
    palettes: [PALETTES.festiveCoral, PALETTES.celebrationPlum],
    fields: EVENT_POSTER_FIELDS,
    license: {
      author: "iFlyerAI Studio — Events & Celebration Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-birthday",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-birthday-n",
    version: 1,
    title: "Birthday Celebration Flyer",
    category: "Events",
    tags: ["birthday", "celebration", "party"],
    style: "playful and expressive",
    alt: "Birthday celebration design flyer",
    archetype: "celebration-poster",
    thumbnailSrc: "/flyers-thumbs/uploaded-birthday-n.webp",
    previewSrc: "/flyers-previews/uploaded-birthday-n.webp",
    imageSrc: "/flyers-thumbs/uploaded-birthday-n.webp",
    assetPath: "public/flyers-images/Birthday n.png",
    legacyImageSrc: "/flyers-images/Birthday n.png",
    naturalWidth: 2048,
    naturalHeight: 2560,
    thumbnailFocalPoint: "north",
    objectPositionClass: "object-top",
    palettes: [PALETTES.celebrationPlum, PALETTES.festiveCoral],
    fields: EVENT_POSTER_FIELDS,
    license: {
      author: "iFlyerAI Studio — Events & Celebration Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-birthday-n",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-cleaning",
    version: 1,
    title: "Home Cleaning Flyer",
    category: "Business",
    tags: ["cleaning", "home", "service", "laundry"],
    style: "fresh and trustworthy",
    alt: "Home cleaning service flyer",
    archetype: "editorial-card",
    thumbnailSrc: "/flyers-thumbs/uploaded-cleaning.webp",
    previewSrc: "/flyers-previews/uploaded-cleaning.webp",
    imageSrc: "/flyers-thumbs/uploaded-cleaning.webp",
    assetPath: "public/flyers-images/Claning Design.png",
    legacyImageSrc: "/flyers-images/Claning Design.png",
    naturalWidth: 1620,
    naturalHeight: 2025,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.freshAqua, PALETTES.crispMint],
    fields: SERVICE_BUSINESS_FIELDS,
    license: {
      author: "iFlyerAI Studio — Business & Services Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-cleaning",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-dinner-award",
    version: 1,
    title: "Dinner Award Flyer",
    category: "Events",
    tags: ["dinner", "award", "celebration", "gala"],
    style: "premium and dramatic",
    alt: "Dinner and award night flyer",
    archetype: "celebration-poster",
    thumbnailSrc: "/flyers-thumbs/uploaded-dinner-award.webp",
    previewSrc: "/flyers-previews/uploaded-dinner-award.webp",
    imageSrc: "/flyers-thumbs/uploaded-dinner-award.webp",
    assetPath: "public/flyers-images/Dinner and Award Night Main flyer.png",
    legacyImageSrc: "/flyers-images/Dinner and Award Night Main flyer.png",
    naturalWidth: 2160,
    naturalHeight: 2700,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.royalGold, PALETTES.velvetBurgundy],
    fields: EVENT_POSTER_FIELDS,
    license: {
      author: "iFlyerAI Studio — Events & Celebration Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-dinner-award",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-ajoyo",
    version: 1,
    title: "Celebration Flyer",
    category: "Events",
    tags: ["celebration", "culture", "event", "heritage"],
    style: "rich and celebratory",
    alt: "Ajoyo celebration flyer",
    archetype: "celebration-poster",
    thumbnailSrc: "/flyers-thumbs/uploaded-ajoyo.webp",
    previewSrc: "/flyers-previews/uploaded-ajoyo.webp",
    imageSrc: "/flyers-thumbs/uploaded-ajoyo.webp",
    assetPath: "public/flyers-images/ÀJỌYỌ̀ ÌBÁṢEPỌ̀.png",
    legacyImageSrc: "/flyers-images/ÀJỌYỌ̀ ÌBÁṢEPỌ̀.png",
    naturalWidth: 2160,
    naturalHeight: 2700,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.heritageTerracotta, PALETTES.royalGold],
    fields: EVENT_POSTER_FIELDS,
    license: {
      author: "iFlyerAI Studio — Events & Celebration Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-ajoyo",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-games-day",
    version: 1,
    title: "Games Day Flyer",
    category: "Events",
    tags: ["games", "sports", "event", "community"],
    style: "playful and energetic",
    alt: "Games day event flyer",
    archetype: "celebration-poster",
    thumbnailSrc: "/flyers-thumbs/uploaded-games-day.webp",
    previewSrc: "/flyers-previews/uploaded-games-day.webp",
    imageSrc: "/flyers-thumbs/uploaded-games-day.webp",
    assetPath: "public/flyers-images/Games day.png",
    legacyImageSrc: "/flyers-images/Games day.png",
    naturalWidth: 2560,
    naturalHeight: 2560,
    thumbnailFocalPoint: "attention",
    objectPositionClass: "object-center",
    palettes: [PALETTES.electricTurf, PALETTES.deepSlate],
    fields: EVENT_POSTER_FIELDS,
    license: {
      author: "iFlyerAI Studio — Events & Celebration Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-games-day",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-programme",
    version: 1,
    title: "Summit Flyer",
    category: "Business",
    tags: ["summit", "conference", "programme", "leadership"],
    style: "structured and professional",
    alt: "Leadership summit programme flyer",
    archetype: "editorial-card",
    thumbnailSrc: "/flyers-thumbs/uploaded-programme.webp",
    previewSrc: "/flyers-previews/uploaded-programme.webp",
    imageSrc: "/flyers-thumbs/uploaded-programme.webp",
    assetPath: "public/flyers-images/Programme.png",
    legacyImageSrc: "/flyers-images/Programme.png",
    naturalWidth: 2160,
    naturalHeight: 2700,
    thumbnailFocalPoint: "north",
    objectPositionClass: "object-top",
    palettes: [PALETTES.executiveNavy, PALETTES.deepSlate],
    fields: CONFERENCE_FIELDS,
    license: {
      author: "iFlyerAI Studio — Business & Conferences Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-programme",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-solar-carousel-1",
    version: 1,
    title: "Solar Carousel Flyer",
    category: "Business",
    tags: ["solar", "energy", "inverter", "power"],
    style: "clear and technical",
    alt: "Solar energy promotional flyer",
    archetype: "catalog-technical",
    thumbnailSrc: "/flyers-thumbs/uploaded-solar-carousel-1.webp",
    previewSrc: "/flyers-previews/uploaded-solar-carousel-1.webp",
    imageSrc: "/flyers-thumbs/uploaded-solar-carousel-1.webp",
    assetPath: "public/flyers-images/Solar Carousel 1.png",
    legacyImageSrc: "/flyers-images/Solar Carousel 1.png",
    naturalWidth: 2160,
    naturalHeight: 2700,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.solarNavyGold, PALETTES.solarCleanDay, PALETTES.solarEcoGreen],
    fields: SOLAR_TECH_FIELDS,
    license: {
      author: "iFlyerAI Studio — Solar & Power Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-solar-carousel-1",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-solar-carousel-5",
    version: 1,
    title: "Solar Product Flyer",
    category: "Business",
    tags: ["solar", "energy", "product", "battery"],
    style: "clean and product-led",
    alt: "Solar product promotional flyer",
    archetype: "catalog-technical",
    thumbnailSrc: "/flyers-thumbs/uploaded-solar-carousel-5.webp",
    previewSrc: "/flyers-previews/uploaded-solar-carousel-5.webp",
    imageSrc: "/flyers-thumbs/uploaded-solar-carousel-5.webp",
    assetPath: "public/flyers-images/Solar Carousel 5.png",
    legacyImageSrc: "/flyers-images/Solar Carousel 5.png",
    naturalWidth: 2160,
    naturalHeight: 2700,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.solarCleanDay, PALETTES.solarNavyGold, PALETTES.solarEcoGreen],
    fields: SOLAR_TECH_FIELDS,
    license: {
      author: "iFlyerAI Studio — Solar & Power Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-solar-carousel-5",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-solar-energy",
    version: 1,
    title: "Solar Flyer",
    category: "Business",
    tags: ["solar", "energy", "inverter", "package"],
    style: "clean and trustworthy",
    alt: "Solar energy flyer",
    archetype: "catalog-technical",
    thumbnailSrc: "/flyers-thumbs/uploaded-solar-energy.webp",
    previewSrc: "/flyers-previews/uploaded-solar-energy.webp",
    imageSrc: "/flyers-thumbs/uploaded-solar-energy.webp",
    assetPath: "public/flyers-images/Solar Energy.png",
    legacyImageSrc: "/flyers-images/Solar Energy.png",
    naturalWidth: 2160,
    naturalHeight: 2700,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.solarNavyGold, PALETTES.solarCleanDay, PALETTES.solarEcoGreen],
    fields: SOLAR_TECH_FIELDS,
    license: {
      author: "iFlyerAI Studio — Solar & Power Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-solar-energy",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-solar-supply",
    version: 1,
    title: "Inverter Flyer",
    category: "Business",
    tags: ["solar", "inverter", "power", "backup"],
    style: "technical and confident",
    alt: "Solar inverter promotional flyer",
    archetype: "catalog-technical",
    thumbnailSrc: "/flyers-thumbs/uploaded-solar-supply.webp",
    previewSrc: "/flyers-previews/uploaded-solar-supply.webp",
    imageSrc: "/flyers-thumbs/uploaded-solar-supply.webp",
    assetPath: "public/flyers-images/Solar Supply.png",
    legacyImageSrc: "/flyers-images/Solar Supply.png",
    naturalWidth: 2160,
    naturalHeight: 2700,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.solarEcoGreen, PALETTES.solarNavyGold, PALETTES.solarCleanDay],
    fields: SOLAR_TECH_FIELDS,
    license: {
      author: "iFlyerAI Studio — Solar & Power Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-solar-supply",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
  {
    id: "uploaded-solar",
    version: 1,
    title: "Solar Solutions Flyer",
    category: "Business",
    tags: ["solar", "energy", "solutions", "installation"],
    style: "modern and direct",
    alt: "Solar solutions flyer",
    archetype: "catalog-technical",
    thumbnailSrc: "/flyers-thumbs/uploaded-solar.webp",
    previewSrc: "/flyers-previews/uploaded-solar.webp",
    imageSrc: "/flyers-thumbs/uploaded-solar.webp",
    assetPath: "public/flyers-images/Solar.png",
    legacyImageSrc: "/flyers-images/Solar.png",
    naturalWidth: 1620,
    naturalHeight: 2025,
    thumbnailFocalPoint: "centre",
    objectPositionClass: "object-center",
    palettes: [PALETTES.solarCleanDay, PALETTES.solarNavyGold, PALETTES.solarEcoGreen],
    fields: SOLAR_TECH_FIELDS,
    license: {
      author: "iFlyerAI Studio — Solar & Power Collection",
      type: "Commercial royalty-free (iFlyerAI curated catalog)",
      fonts: ["Inter", "Noto Sans"],
      source: "https://iflyerai.app/catalog/uploaded-solar",
    },
    constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
  },
] as const;

// Existing drafts may still contain IDs from the removed filesystem catalog.
// Keep those records readable without exposing the retired IDs as new designs.
const LEGACY_TEMPLATE_ALIASES: Record<string, string> = {
  "solar-bold-001": "uploaded-birthday",
  "solar-clean-002": "uploaded-cleaning",
  "solar-dark-003": "uploaded-ajoyo",
  "solar-minimal-004": "uploaded-quickbite-launch",
  "solar-coral-005": "uploaded-quickbite",
  "solar-eco-006": "uploaded-programme",
  "solar-royal-007": "uploaded-dinner-award",
  "solar-sand-008": "uploaded-games-day",
  "solar-lime-009": "uploaded-ai-medicine",
  "solar-sunset-010": "uploaded-birthday-n",
  "solar-ocean-011": "uploaded-solar-energy",
  "solar-cream-012": "uploaded-solar-supply",
  "solar-indigo-013": "uploaded-solar",
  "solar-fresh-014": "uploaded-solar-carousel-1",
  "solar-premium-015": "uploaded-brand-showcase",
};

export const LEGACY_BRAND_SHOWCASE: UploadedFlyerCatalogEntry = {
  id: "uploaded-brand-showcase",
  version: 1,
  title: "Brand Showcase Flyer",
  category: "Business",
  tags: ["brand", "business", "promo"],
  style: "premium and polished",
  alt: "Brand showcase flyer",
  archetype: "hero-split",
  thumbnailSrc: "/flyers-thumbs/uploaded-brand-showcase.webp",
  previewSrc: "/flyers-previews/uploaded-brand-showcase.webp",
  imageSrc: "/flyers-thumbs/uploaded-brand-showcase.webp",
  assetPath: "public/flyers-images/brand-flyer.png",
  legacyImageSrc: "/flyers-images/brand-flyer.png",
  naturalWidth: 1121,
  naturalHeight: 1403,
  thumbnailFocalPoint: "centre",
  objectPositionClass: "object-center",
  palettes: [PALETTES.executiveNavy, PALETTES.royalGold],
  fields: SERVICE_BUSINESS_FIELDS,
  license: {
    author: "iFlyerAI Studio — Brand Showcase Collection",
    type: "Commercial royalty-free (iFlyerAI curated catalog)",
    fonts: ["Inter", "Noto Sans"],
    source: "https://iflyerai.app/catalog/uploaded-brand-showcase",
  },
  constraints: { minContrast: 4.5, maxHeadlineLines: 3 },
};

const ALL_CATALOG_ENTRIES: readonly UploadedFlyerCatalogEntry[] = [
  ...UPLOADED_FLYER_TEMPLATES,
  LEGACY_BRAND_SHOWCASE,
];

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(",")}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableSerialize((value as Record<string, unknown>)[key])}`)
    .join(",")}}`;
}

/**
 * Deterministic structural fingerprint for template versioning and immutability checks.
 * Uses FNV-1a 64-bit hex digest so it works identically in Node and browser runtimes.
 */
export function computeTemplateDefinitionHash(
  template: Template,
  assetPath?: string,
): string {
  const payload = stableSerialize({
    id: template.meta.id,
    version: template.meta.version,
    formats: template.formats,
    palettes: template.palettes,
    fields: template.fields,
    regions: template.regions,
    decor: template.decor,
    constraints: template.constraints,
    license: template.meta.license,
    assetPath: assetPath ?? null,
  });

  const fnvPrime = BigInt("0x100000001b3");
  let hashA = BigInt("0xcbf29ce484222325");
  let hashB = fnvPrime;
  const mask = BigInt("0xffffffffffffffff");
  for (let index = 0; index < payload.length; index += 1) {
    const code = BigInt(payload.charCodeAt(index));
    hashA = ((hashA ^ code) * fnvPrime) & mask;
    hashB = ((hashB ^ (code + BigInt(index))) * fnvPrime) & mask;
  }
  return `tpl:${template.meta.id}@v${template.meta.version}:${hashA.toString(16).padStart(16, "0")}${hashB.toString(16).padStart(16, "0")}`;
}

export function getUploadedFlyerTemplateEntry(
  templateId: string,
): UploadedFlyerCatalogEntry | undefined {
  const canonicalId = LEGACY_TEMPLATE_ALIASES[templateId] ?? templateId;
  if (canonicalId === LEGACY_BRAND_SHOWCASE.id) return LEGACY_BRAND_SHOWCASE;
  return UPLOADED_FLYER_TEMPLATES.find((entry) => entry.id === canonicalId);
}

export function createUploadedFlyerTemplate(entry: UploadedFlyerCatalogEntry): Template {
  return {
    meta: {
      id: entry.id,
      version: entry.version,
      title: entry.title,
      category: entry.category,
      tags: [...entry.tags],
      style: entry.style,
      license: {
        author: entry.license.author,
        type: entry.license.type,
        fonts: [...entry.license.fonts],
        ...(entry.license.source ? { source: entry.license.source } : {}),
      },
    },
    formats: TEMPLATE_FORMATS,
    palettes: entry.palettes.map((palette) => ({
      id: palette.id,
      roles: { ...palette.roles },
    })),
    fields: entry.fields.map((field) => ({ ...field })),
    regions: buildTemplateRegions(entry.archetype),
    decor: buildTemplateDecor(entry.archetype),
    constraints: { ...entry.constraints },
  };
}

export function getUploadedFlyerTemplate(templateId: string): Template | undefined {
  const entry = getUploadedFlyerTemplateEntry(templateId);
  return entry ? createUploadedFlyerTemplate(entry) : undefined;
}

export function getUploadedFlyerAsset(templateId: string): UploadedFlyerCatalogEntry | undefined {
  return getUploadedFlyerTemplateEntry(templateId);
}

export function getUploadedFlyerAssetByImageSrc(
  imageSrc: string,
): UploadedFlyerCatalogEntry | undefined {
  const pathOnly = imageSrc.split("?")[0]?.split("#")[0]?.trim() ?? "";
  if (!pathOnly) return undefined;
  let normalized = pathOnly;
  try {
    normalized = decodeURIComponent(pathOnly);
  } catch {
    return undefined;
  }
  return ALL_CATALOG_ENTRIES.find(
    (entry) =>
      entry.imageSrc === normalized ||
      entry.thumbnailSrc === normalized ||
      entry.previewSrc === normalized ||
      entry.legacyImageSrc === normalized,
  );
}

export function uploadedFlyerFormats(): FlyerFormat[] {
  return Object.keys(FORMAT_SIZES) as FlyerFormat[];
}
