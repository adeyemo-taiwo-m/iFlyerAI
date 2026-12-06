import { getUploadedFlyerTemplateEntry } from "@/lib/uploaded-flyer-catalog";
import type { TemplateSummary } from "@/server/templates";

export type TemplateFlyerPresentation = {
  title: string;
  category: string;
  tags: string[];
  imageSrc: string;
};

const flyerImage = (filename: string) =>
  `/flyers-images/${encodeURIComponent(filename)}`;

const LEGACY_TEMPLATE_FLYER_PREVIEWS: Record<string, TemplateFlyerPresentation> = {
  "solar-bold-001": {
    title: "Vic Birthday Design Flyer",
    category: "Events",
    tags: ["birthday", "celebration", "portrait", "events"],
    imageSrc: flyerImage("Birthday.png"),
  },
  "solar-clean-002": {
    title: "Home Washing Flyer",
    category: "Business",
    tags: ["cleaning", "services", "home", "business"],
    imageSrc: flyerImage("Claning Design.png"),
  },
  "solar-dark-003": {
    title: "Celebration Flyer",
    category: "Events",
    tags: ["celebration", "culture", "night", "events"],
    imageSrc: flyerImage("\u00C0J\u1ECCY\u1ECC\u0300 \u00CCB\u00C1\u1E62EP\u1ECC\u0300.png"),
  },
  "solar-minimal-004": {
    title: "Food App Launch Flyer",
    category: "Food",
    tags: ["food", "delivery", "app", "launch", "sales"],
    imageSrc: flyerImage("QuickBite launch.png"),
  },
  "solar-coral-005": {
    title: "Food App Promo Flyer",
    category: "Food",
    tags: ["food", "restaurant", "promo", "sales"],
    imageSrc: flyerImage("QuickBite.png"),
  },
  "solar-eco-006": {
    title: "Leadership Summit Flyer",
    category: "Events",
    tags: ["summit", "conference", "programme", "events"],
    imageSrc: flyerImage("Programme.png"),
  },
  "solar-royal-007": {
    title: "Dinner Award Flyer",
    category: "Events",
    tags: ["dinner", "award", "gala", "luxury", "events"],
    imageSrc: flyerImage("Dinner and Award Night Main flyer.png"),
  },
  "solar-sand-008": {
    title: "Games Day Flyer",
    category: "Events",
    tags: ["games", "campus", "fun", "events"],
    imageSrc: flyerImage("Games day.png"),
  },
  "solar-lime-009": {
    title: "AI in Medicine Flyer",
    category: "Business",
    tags: ["ai", "medicine", "tech", "webinar", "business"],
    imageSrc: flyerImage("AI IN Medicine.png"),
  },
  "solar-sunset-010": {
    title: "Birthday Portrait Flyer",
    category: "Events",
    tags: ["birthday", "portrait", "celebration", "events"],
    imageSrc: flyerImage("Birthday n.png"),
  },
  "solar-ocean-011": {
    title: "Solar Energy Flyer",
    category: "Business",
    tags: ["solar", "energy", "panel", "inverter", "sales"],
    imageSrc: flyerImage("Solar Energy.png"),
  },
  "solar-cream-012": {
    title: "Inverter Supply Flyer",
    category: "Business",
    tags: ["inverter", "solar", "battery", "supply", "sales"],
    imageSrc: flyerImage("Solar Supply.png"),
  },
  "solar-indigo-013": {
    title: "Solar Flyer",
    category: "Business",
    tags: ["solar", "inverter", "guide", "business"],
    imageSrc: flyerImage("Solar.png"),
  },
  "solar-fresh-014": {
    title: "Solar Power Guide Flyer",
    category: "Business",
    tags: ["solar", "carousel", "power", "business"],
    imageSrc: flyerImage("Solar Carousel 1.png"),
  },
  "solar-premium-015": {
    title: "Brand Showcase Flyer",
    category: "Business",
    tags: ["brand", "business", "promo", "sales"],
    imageSrc: flyerImage("brand-flyer.png"),
  },
};

export function getTemplateFlyerPreview(
  templateId: string,
): TemplateFlyerPresentation | null {
  const uploaded = getUploadedFlyerTemplateEntry(templateId);
  if (uploaded) {
    return {
      title: uploaded.title,
      category: uploaded.category,
      tags: [...uploaded.tags],
      imageSrc: encodeURI(uploaded.imageSrc),
    };
  }
  return LEGACY_TEMPLATE_FLYER_PREVIEWS[templateId] ?? null;
}

export function applyTemplateFlyerPresentation(
  template: TemplateSummary,
): TemplateSummary & { previewImageSrc: string | null } {
  const mapped = getTemplateFlyerPreview(template.id);
  if (mapped) {
    return {
      ...template,
      title: mapped.title,
      category: mapped.category,
      tags: Array.from(new Set([...mapped.tags, ...template.tags])),
      previewImageSrc: mapped.imageSrc,
    };
  }
  if (template.imageSrc) {
    return {
      ...template,
      previewImageSrc: encodeURI(template.imageSrc),
    };
  }
  return { ...template, previewImageSrc: null };
}
