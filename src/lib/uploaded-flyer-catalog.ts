import { FORMAT_SIZES, type FlyerFormat } from "@/schemas/format";
import type { Template } from "@/schemas/template";

export type UploadedFlyerCatalogEntry = {
  id: string;
  title: string;
  category: string;
  tags: string[];
  style: string;
  alt: string;
  imageSrc: string;
  assetPath: string;
};

/**
 * Flyer artwork is now the product's design catalog. Keep this list explicit so
 * every preview and render points at an asset that is actually in public/.
 */
export const UPLOADED_FLYER_TEMPLATES: readonly UploadedFlyerCatalogEntry[] = [
  {
    id: "uploaded-quickbite",
    title: "Food App Flyer",
    category: "Food",
    tags: ["food", "app", "launch"],
    style: "bold and energetic",
    alt: "QuickBite food app promotional flyer",
    imageSrc: "/flyers-images/QuickBite.png",
    assetPath: "public/flyers-images/QuickBite.png",
  },
  {
    id: "uploaded-quickbite-launch",
    title: "QuickBite Launch Flyer",
    category: "Food",
    tags: ["food", "app", "launch"],
    style: "warm and editorial",
    alt: "QuickBite launch promotional flyer",
    imageSrc: "/flyers-images/QuickBite launch.png",
    assetPath: "public/flyers-images/QuickBite launch.png",
  },
  {
    id: "uploaded-ai-medicine",
    title: "AI in Medicine Flyer",
    category: "Business",
    tags: ["technology", "health", "conference"],
    style: "clean and informative",
    alt: "AI in medicine event flyer",
    imageSrc: "/flyers-images/AI IN Medicine.png",
    assetPath: "public/flyers-images/AI IN Medicine.png",
  },
  {
    id: "uploaded-birthday",
    title: "Birthday Flyer",
    category: "Events",
    tags: ["birthday", "celebration", "party"],
    style: "bright and celebratory",
    alt: "Birthday celebration flyer",
    imageSrc: "/flyers-images/Birthday.png",
    assetPath: "public/flyers-images/Birthday.png",
  },
  {
    id: "uploaded-birthday-n",
    title: "Birthday Celebration Flyer",
    category: "Events",
    tags: ["birthday", "celebration", "party"],
    style: "playful and expressive",
    alt: "Birthday celebration design flyer",
    imageSrc: "/flyers-images/Birthday n.png",
    assetPath: "public/flyers-images/Birthday n.png",
  },
  {
    id: "uploaded-cleaning",
    title: "Home Cleaning Flyer",
    category: "Business",
    tags: ["cleaning", "home", "service"],
    style: "fresh and trustworthy",
    alt: "Home cleaning service flyer",
    imageSrc: "/flyers-images/Claning Design.png",
    assetPath: "public/flyers-images/Claning Design.png",
  },
  {
    id: "uploaded-dinner-award",
    title: "Dinner Award Flyer",
    category: "Events",
    tags: ["dinner", "award", "celebration"],
    style: "premium and dramatic",
    alt: "Dinner and award night flyer",
    imageSrc: "/flyers-images/Dinner and Award Night Main flyer.png",
    assetPath: "public/flyers-images/Dinner and Award Night Main flyer.png",
  },
  {
    id: "uploaded-ajoyo",
    title: "Celebration Flyer",
    category: "Events",
    tags: ["celebration", "culture", "event"],
    style: "rich and celebratory",
    alt: "Ajoyo celebration flyer",
    imageSrc: "/flyers-images/ÀJỌYỌ̀ ÌBÁṢEPỌ̀.png",
    assetPath: "public/flyers-images/ÀJỌYỌ̀ ÌBÁṢEPỌ̀.png",
  },
  {
    id: "uploaded-games-day",
    title: "Games Day Flyer",
    category: "Events",
    tags: ["games", "sports", "event"],
    style: "playful and energetic",
    alt: "Games day event flyer",
    imageSrc: "/flyers-images/Games day.png",
    assetPath: "public/flyers-images/Games day.png",
  },
  {
    id: "uploaded-programme",
    title: "Summit Flyer",
    category: "Business",
    tags: ["summit", "conference", "programme"],
    style: "structured and professional",
    alt: "Leadership summit programme flyer",
    imageSrc: "/flyers-images/Programme.png",
    assetPath: "public/flyers-images/Programme.png",
  },
  {
    id: "uploaded-solar-carousel-1",
    title: "Solar Carousel Flyer",
    category: "Business",
    tags: ["solar", "energy", "inverter"],
    style: "clear and technical",
    alt: "Solar energy promotional flyer",
    imageSrc: "/flyers-images/Solar Carousel 1.png",
    assetPath: "public/flyers-images/Solar Carousel 1.png",
  },
  {
    id: "uploaded-solar-carousel-5",
    title: "Solar Product Flyer",
    category: "Business",
    tags: ["solar", "energy", "product"],
    style: "clean and product-led",
    alt: "Solar product promotional flyer",
    imageSrc: "/flyers-images/Solar Carousel 5.png",
    assetPath: "public/flyers-images/Solar Carousel 5.png",
  },
  {
    id: "uploaded-solar-energy",
    title: "Solar Flyer",
    category: "Business",
    tags: ["solar", "energy", "inverter"],
    style: "clean and trustworthy",
    alt: "Solar energy flyer",
    imageSrc: "/flyers-images/Solar Energy.png",
    assetPath: "public/flyers-images/Solar Energy.png",
  },
  {
    id: "uploaded-solar-supply",
    title: "Inverter Flyer",
    category: "Business",
    tags: ["solar", "inverter", "power"],
    style: "technical and confident",
    alt: "Solar inverter promotional flyer",
    imageSrc: "/flyers-images/Solar Supply.png",
    assetPath: "public/flyers-images/Solar Supply.png",
  },
  {
    id: "uploaded-solar",
    title: "Solar Solutions Flyer",
    category: "Business",
    tags: ["solar", "energy", "solutions"],
    style: "modern and direct",
    alt: "Solar solutions flyer",
    imageSrc: "/flyers-images/Solar.png",
    assetPath: "public/flyers-images/Solar.png",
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

const LEGACY_BRAND_SHOWCASE: UploadedFlyerCatalogEntry = {
  id: "uploaded-brand-showcase",
  title: "Brand Showcase Flyer",
  category: "Business",
  tags: ["brand", "business", "promo"],
  style: "premium and polished",
  alt: "Brand showcase flyer",
  imageSrc: "/flyers-images/brand-flyer.png",
  assetPath: "public/flyers-images/brand-flyer.png",
};

const TEMPLATE_FORMATS: Template["formats"] = Object.fromEntries(
  Object.entries(FORMAT_SIZES).map(([format, dimensions]) => [
    format,
    { ...dimensions, safeArea: 48 },
  ]),
) as Template["formats"];

const TEMPLATE_REGIONS: Template["regions"] = Object.fromEntries(
  Object.keys(FORMAT_SIZES).map((format) => [format, {}]),
) as Template["regions"];

const TEMPLATE_FIELDS: Template["fields"] = [
  { key: "headline", type: "text", required: true, maxLength: 120 },
  { key: "body", type: "text", required: false, maxLength: 500 },
  { key: "price", type: "price", required: false },
  { key: "phone", type: "phone", required: true },
  { key: "businessName", type: "text", required: true, maxLength: 120 },
  { key: "address", type: "text", required: false, maxLength: 240 },
  { key: "productImage", type: "image", required: false },
  { key: "logo", type: "logo", required: false },
];

const TEMPLATE_PALETTES: Template["palettes"] = [
  {
    id: "uploaded-default",
    roles: {
      bg: "#ffffff",
      text: "#09090b",
      primary: "#2563eb",
      accent: "#2563eb",
    },
  },
];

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
      version: 1,
      title: entry.title,
      category: entry.category,
      tags: [...entry.tags],
      style: entry.style,
      license: {
        author: "iFlyerAI uploaded artwork",
        type: "User-provided artwork",
        fonts: ["Inter"],
      },
    },
    formats: TEMPLATE_FORMATS,
    palettes: TEMPLATE_PALETTES,
    fields: TEMPLATE_FIELDS,
    regions: TEMPLATE_REGIONS,
    decor: [],
    constraints: {
      minContrast: 4.5,
      maxHeadlineLines: 3,
    },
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
  if (normalized === LEGACY_BRAND_SHOWCASE.imageSrc) return LEGACY_BRAND_SHOWCASE;
  return UPLOADED_FLYER_TEMPLATES.find((entry) => entry.imageSrc === normalized);
}

export function uploadedFlyerFormats(): FlyerFormat[] {
  return Object.keys(FORMAT_SIZES) as FlyerFormat[];
}
