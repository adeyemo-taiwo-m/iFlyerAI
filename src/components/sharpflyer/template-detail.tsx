"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Heart,
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  Maximize2,
  Palette,
  Phone,
  ShieldCheck,
  Sparkles,
  Tag,
  Type,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";

import { useDesignAction as createDesignAction } from "@/app/actions/flyers";
import { FlyerCreationLoading } from "@/components/sharpflyer/flyer-creation-loading";
import { getTemplateCategoryIcon } from "@/components/sharpflyer/template-category-icons";
import { TemplateTile } from "@/components/sharpflyer/template-tile";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getUploadedFlyerAsset } from "@/lib/uploaded-flyer-catalog";
import { cn } from "@/lib/utils";
import { FORMAT_SIZES, type FlyerFormat } from "@/schemas/format";
import type { Template, TemplateField } from "@/schemas/template";
import type { TemplateSummary } from "@/server/templates";

const FAVORITES_STORAGE_KEY = "sharpflyer:favorite-flyers:v1";
const FAVORITES_CHANGE_EVENT = "sharpflyer:favorites-changed";
const EMPTY_FAVORITES_RAW = "[]";
const BRIEF_MAX_LENGTH = 500;

export type TemplateDetailBrandSummary = {
  businessName: string;
  primaryColor: string | null;
  secondaryColor: string | null;
  hasLogo: boolean;
};

type FormatMeta = {
  label: string;
  shortLabel: string;
  ratio: string;
  useCase: string;
  glyphClassName: string;
};

const FORMAT_META: Record<FlyerFormat, FormatMeta> = {
  ig_post: {
    label: "Instagram Post",
    shortLabel: "4:5",
    ratio: "4:5",
    useCase: "Portrait feed",
    glyphClassName: "h-[17px] w-[14px]",
  },
  status: {
    label: "WhatsApp Status",
    shortLabel: "9:16",
    ratio: "9:16",
    useCase: "Vertical status",
    glyphClassName: "h-[18px] w-[11px]",
  },
  story: {
    label: "Story",
    shortLabel: "Story",
    ratio: "9:16",
    useCase: "Full-screen vertical",
    glyphClassName: "h-[18px] w-[11px]",
  },
  fb_post: {
    label: "Facebook Post",
    shortLabel: "1.91:1",
    ratio: "1.91:1",
    useCase: "Wide landscape",
    glyphClassName: "h-[11px] w-[20px]",
  },
  a4: {
    label: "A4 Print",
    shortLabel: "A4",
    ratio: "A4",
    useCase: "High-res print",
    glyphClassName: "h-[18px] w-[13px]",
  },
};

const FORMAT_ORDER: readonly FlyerFormat[] = [
  "ig_post",
  "status",
  "story",
  "fb_post",
  "a4",
];

function subscribeFavorites(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(FAVORITES_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(FAVORITES_CHANGE_EVENT, handler);
  };
}

function readFavoritesSnapshot(): string {
  if (typeof window === "undefined") return EMPTY_FAVORITES_RAW;
  try {
    return window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? EMPTY_FAVORITES_RAW;
  } catch {
    return EMPTY_FAVORITES_RAW;
  }
}

function getServerFavoritesSnapshot(): string {
  return EMPTY_FAVORITES_RAW;
}

function parseFavoriteIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function formatPaletteName(paletteId: string): string {
  return paletteId
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function describeField(field: TemplateField): {
  label: string;
  icon: typeof Type;
  critical: boolean;
} {
  const key = field.key.toLowerCase();
  if (key === "headline") return { label: "Headline", icon: Type, critical: false };
  if (key === "body" || key === "offer") {
    return { label: "Offer details", icon: Type, critical: false };
  }
  if (field.type === "price" || key === "price") {
    return { label: "Price", icon: Tag, critical: true };
  }
  if (field.type === "phone" || key === "phone") {
    return { label: "Phone / WhatsApp", icon: Phone, critical: true };
  }
  if (key === "businessname") {
    return { label: "Business name", icon: Building2, critical: true };
  }
  if (key === "address") {
    return { label: "Location / Address", icon: MapPin, critical: true };
  }
  if (field.type === "logo" || key === "logo") {
    return { label: "Brand logo", icon: BadgeCheck, critical: true };
  }
  if (field.type === "image" || key.includes("image")) {
    return { label: "Product photo", icon: ImageIcon, critical: false };
  }
  return {
    label: capitalize(field.key.replace(/([A-Z])/g, " $1").trim()),
    icon: Type,
    critical: false,
  };
}

export function TemplateDetail({
  template,
  relatedTemplates = [],
  brandSummary = null,
}: {
  template: Template;
  relatedTemplates?: TemplateSummary[];
  brandSummary?: TemplateDetailBrandSummary | null;
}) {
  const router = useRouter();
  const availableFormats = React.useMemo(() => {
    const keys = Object.keys(template.formats) as FlyerFormat[];
    return [
      ...FORMAT_ORDER.filter((item) => keys.includes(item)),
      ...keys.filter((item) => !FORMAT_ORDER.includes(item)),
    ];
  }, [template.formats]);

  const defaultFormat = availableFormats.includes("ig_post")
    ? "ig_post"
    : (availableFormats[0] ?? "ig_post");

  const [format, setFormat] = React.useState<FlyerFormat>(defaultFormat);
  const [themeId, setThemeId] = React.useState(template.palettes[0]?.id ?? "");
  const [applyBrandKit, setApplyBrandKit] = React.useState(true);
  const [briefOpen, setBriefOpen] = React.useState(false);
  const [brief, setBrief] = React.useState("");
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [lightboxZoomed, setLightboxZoomed] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [creationLoadingOpen, setCreationLoadingOpen] = React.useState(false);
  const creationRequestRef = React.useRef(0);

  const favoritesRaw = React.useSyncExternalStore(
    subscribeFavorites,
    readFavoritesSnapshot,
    getServerFavoritesSnapshot,
  );
  const isFavorite = React.useMemo(
    () => parseFavoriteIds(favoritesRaw).includes(template.meta.id),
    [favoritesRaw, template.meta.id],
  );

  const toggleFavorite = React.useCallback(() => {
    const current = parseFavoriteIds(readFavoritesSnapshot());
    const alreadySaved = current.includes(template.meta.id);
    const next = alreadySaved
      ? current.filter((id) => id !== template.meta.id)
      : [...current, template.meta.id];
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(FAVORITES_CHANGE_EVENT));
      toast.success(alreadySaved ? "Removed from saved designs" : "Saved to favorites");
    } catch {
      // Ignore restricted storage errors.
    }
  }, [template.meta.id]);

  const handleCopyLink = React.useCallback(async () => {
    try {
      const url = window.location.href;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      toast.success("Design link copied");
      window.setTimeout(() => setCopiedLink(false), 2_000);
    } catch {
      toast.error("Could not copy the link");
    }
  }, []);

  const cancelCreation = React.useCallback(() => {
    creationRequestRef.current += 1;
    setCreationLoadingOpen(false);
    setSubmitting(false);
  }, []);

  async function handleUseDesign() {
    setError(null);
    const requestId = ++creationRequestRef.current;
    setSubmitting(true);
    setCreationLoadingOpen(true);

    try {
      const trimmedBrief = brief.trim();
      const [result] = await Promise.all([
        createDesignAction({
          templateId: template.meta.id,
          format,
          themeId,
          applyBrandKit,
          description: trimmedBrief || undefined,
        }),
        new Promise((resolve) => window.setTimeout(resolve, 1_100)),
      ]);

      if (requestId !== creationRequestRef.current) return;
      setCreationLoadingOpen(false);
      if (!result.ok) {
        setError(result.error.message);
        setSubmitting(false);
        return;
      }
      router.push(`/app/create/${result.value.draftId}`);
    } catch {
      if (requestId !== creationRequestRef.current) return;
      setCreationLoadingOpen(false);
      setError("We could not start this flyer. Try again.");
      setSubmitting(false);
    }
  }

  const dimensions = FORMAT_SIZES[format];
  const formatMeta = FORMAT_META[format];
  const activeFormatSpec = template.formats[format];
  const uploadedAsset = getUploadedFlyerAsset(template.meta.id);
  const displayTitle = template.meta.title;
  const displayCategory = capitalize(template.meta.category);
  const displayTags = template.meta.tags;

  const activePalette =
    template.palettes.find((palette) => palette.id === themeId) ??
    template.palettes[0];
  const paletteSwatches = activePalette
    ? Array.from(new Set(Object.values(activePalette.roles))).slice(0, 4)
    : [];
  const hasMultiplePalettes = template.palettes.length > 1;
  const previewSrc = uploadedAsset
    ? encodeURI(uploadedAsset.imageSrc)
    : `/api/templates/${template.meta.id}/preview?format=${format}&theme=${themeId}`;

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col px-5 pb-20 pt-5 md:px-8 lg:px-10 lg:pt-7">
      {/* Contextual Breadcrumb & Quick Actions */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
          <Link
            href="/app/templates"
            className="shrink-0 font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Templates
          </Link>
          <ChevronRight
            className="size-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100"
            strokeWidth={1.5}
            absoluteStrokeWidth
            aria-hidden="true"
          />
          <Link
            href={`/app/templates?category=${encodeURIComponent(template.meta.category.toLowerCase())}`}
            className="shrink-0 font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {displayCategory}
          </Link>
          <ChevronRight
            className="size-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100"
            strokeWidth={1.5}
            absoluteStrokeWidth
            aria-hidden="true"
          />
          <span className="truncate font-medium text-foreground" aria-current="page">
            {displayTitle}
          </span>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-pressed={isFavorite}
            onClick={toggleFavorite}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full bg-background ps-3.5 pe-4 text-[13px] font-medium transition-colors surface-card-interactive outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
              isFavorite ? "text-danger-text" : "text-foreground",
            )}
          >
            <Heart
              className={cn("size-4 shrink-0", isFavorite && "fill-current")}
              strokeWidth={2}
              absoluteStrokeWidth
              aria-hidden="true"
            />
            <span>{isFavorite ? "Saved" : "Save"}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-background ps-3.5 pe-4 text-[13px] font-medium text-foreground transition-colors surface-card-interactive outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
          >
            {copiedLink ? (
              <Check
                className="size-4 shrink-0 text-success-text"
                strokeWidth={2}
                absoluteStrokeWidth
                aria-hidden="true"
              />
            ) : (
              <Link2
                className="size-4 shrink-0 text-muted-foreground"
                strokeWidth={2}
                absoluteStrokeWidth
                aria-hidden="true"
              />
            )}
            <span>{copiedLink ? "Copied" : "Share"}</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Studio Workspace */}
      <div className="flex flex-col gap-7 lg:flex-row lg:items-start lg:gap-8 xl:gap-10">
        {/* Left Sticky Artwork Showcase Stage */}
        <section
          aria-label="Flyer artwork preview"
          className="flex min-w-0 flex-1 flex-col gap-4 lg:sticky lg:top-[76px]"
        >
          {/* Outer 28px radius = 15px inner + 12px padding (p-3) + 1px transparent border */}
          <div className="rounded-[28px] bg-background p-3 surface-card">
            <div className="flex flex-col rounded-[15px] bg-result-canvas">
              {/* Stage Top Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 sm:px-5 sm:pt-4">
                <div className="inline-flex items-center gap-2 rounded-full bg-background px-3 py-1.5 text-[12px] font-medium text-foreground surface-card">
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center justify-center text-brand"
                  >
                    <span
                      className={cn(
                        "block rounded-[3px] border-[1.5px] border-current",
                        formatMeta.glyphClassName,
                      )}
                    />
                  </span>
                  <span>{formatMeta.label}</span>
                  <span className="text-muted-foreground tabular">
                    {dimensions.width} × {dimensions.height}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoomed(false);
                    setLightboxOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-background ps-3 pe-3.5 text-[12px] font-medium text-foreground surface-card-interactive outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
                >
                  <Maximize2
                    className="size-3.5 shrink-0 text-muted-foreground"
                    strokeWidth={2}
                    absoluteStrokeWidth
                    aria-hidden="true"
                  />
                  <span>Inspect</span>
                </button>
              </div>

              {/* Centered Flyer Artwork Canvas */}
              <div className="flex items-center justify-center px-5 py-6 sm:px-9 sm:py-9">
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoomed(false);
                    setLightboxOpen(true);
                  }}
                  aria-label={`Inspect ${displayTitle} full-size preview`}
                  className="group relative flex w-full max-w-[440px] items-center justify-center rounded-[16px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-result-canvas"
                >
                  {uploadedAsset ? (
                    <Image
                      src={previewSrc}
                      alt={uploadedAsset.alt || `${displayTitle} preview`}
                      width={1080}
                      height={1350}
                      priority
                      sizes="(max-width: 1024px) 100vw, 440px"
                      className="h-auto max-h-[64dvh] w-auto max-w-full rounded-[14px] object-contain shadow-3 content-image-edge transition-transform duration-200 ease-standard group-hover:scale-[1.01]"
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={previewSrc}
                      alt={`${displayTitle} preview`}
                      width={dimensions.width}
                      height={dimensions.height}
                      className="max-h-[60dvh] w-full max-w-[520px] rounded-[14px] object-contain shadow-3 content-image-edge transition-transform duration-200 ease-standard group-hover:scale-[1.01]"
                    />
                  )}
                </button>
              </div>
            </div>

            {/* Stage Footer Utility Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-1 pt-3">
              {/* Concentric quick ratio switcher: 14px outer = 9px inner + 4px p-1 + 1px border */}
              <div
                role="group"
                aria-label="Quick format preview switcher"
                className="inline-flex flex-wrap items-center gap-1 rounded-[14px] border border-transparent bg-surface p-1"
              >
                {availableFormats.map((item) => {
                  const selected = item === format;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFormat(item)}
                      className={cn(
                        "inline-flex h-8 items-center justify-center rounded-[9px] px-2.5 text-[12px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "bg-background text-foreground surface-card"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {FORMAT_META[item].shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex items-center gap-1.5 text-[12px] font-normal text-muted-foreground">
                <ShieldCheck
                  className="size-4 shrink-0 text-success-text"
                  strokeWidth={1.5}
                  absoluteStrokeWidth
                  aria-hidden="true"
                />
                <span>
                  {activeFormatSpec ? `${activeFormatSpec.safeArea}px safe margin` : "Print-ready"} · High-res PNG
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Right Design Configuration & Specs Inspector */}
        <aside className="flex w-full shrink-0 flex-col gap-5 lg:w-[416px] xl:w-[436px]">
          {/* Identity & Metadata Block */}
          <header className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-3 py-1 text-[12px] font-medium text-brand-text">
                {React.createElement(getTemplateCategoryIcon(template.meta.category), {
                  className: "size-3.5 shrink-0",
                  strokeWidth: 2,
                  absoluteStrokeWidth: true,
                  "aria-hidden": true,
                })}
                <span>{displayCategory}</span>
              </span>
              <span className="text-[12px] font-normal text-muted-foreground">
                {capitalize(template.meta.style)}
              </span>
            </div>

            <h1 className="text-[28px] font-semibold leading-[1.18] tracking-[-0.025em] text-foreground sm:text-[32px]">
              {displayTitle}
            </h1>

            <p className="text-[14px] font-normal leading-[1.55] text-muted-foreground">
              {capitalize(template.meta.style)} layout ready for{" "}
              {displayTags.join(", ")} promotions across WhatsApp, Instagram, Facebook, and print.
            </p>

            {displayTags.length > 0 && (
              <div className="mt-0.5 flex flex-wrap gap-1.5" aria-label="Design tags">
                {displayTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center rounded-full bg-surface px-2.5 py-1 text-[12px] font-medium text-muted-foreground"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </header>

          {/* Primary Studio Configuration Card */}
          <div className="flex flex-col gap-5 rounded-[24px] bg-background p-5 surface-card">
            {/* Step 1: Export Format Picker */}
            <section className="flex flex-col gap-3" aria-labelledby="format-picker-heading">
              <div className="flex items-baseline justify-between gap-2">
                <h2
                  id="format-picker-heading"
                  className="text-[14px] font-semibold text-foreground"
                >
                  Export size
                </h2>
                <span className="text-[12px] font-medium text-muted-foreground tabular">
                  {dimensions.width} × {dimensions.height} px
                </span>
              </div>

              <div className="flex flex-wrap gap-2.5" role="group" aria-label="Available formats">
                {availableFormats.map((item) => {
                  const selected = item === format;
                  const meta = FORMAT_META[item];
                  const size = FORMAT_SIZES[item];
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFormat(item)}
                      className={cn(
                        "flex min-h-[68px] basis-[calc(50%-0.3125rem)] flex-col justify-between gap-2 rounded-[14px] border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]",
                        selected
                          ? "border-brand bg-brand-tint/60 text-foreground"
                          : "border-border/80 bg-background text-foreground hover:border-border-strong hover:bg-surface/60",
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-6 items-center justify-center rounded-[7px]",
                            selected
                              ? "bg-brand text-brand-foreground"
                              : "bg-surface text-muted-foreground",
                          )}
                        >
                          <span
                            className={cn(
                              "block rounded-[2px] border-[1.5px] border-current",
                              meta.glyphClassName,
                            )}
                          />
                        </span>
                        {selected && (
                          <Check
                            className="size-4 shrink-0 text-brand"
                            strokeWidth={2}
                            absoluteStrokeWidth
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[13px] font-medium leading-[1.25] text-foreground">
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-normal leading-[1.3] text-muted-foreground tabular">
                          {meta.ratio} · {size.width} × {size.height}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="h-px w-full bg-border/60" aria-hidden="true" />

            {/* Step 2: Colour Theme (Interactive when >1 palette, concise swatch summary when 1) */}
            {hasMultiplePalettes ? (
              <section className="flex flex-col gap-3" aria-labelledby="theme-picker-heading">
                <h2
                  id="theme-picker-heading"
                  className="text-[14px] font-semibold text-foreground"
                >
                  Colour theme
                </h2>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Colour themes">
                  {template.palettes.map((palette) => {
                    const selected = palette.id === themeId;
                    const primary =
                      palette.roles.primary ?? palette.roles.accent ?? palette.roles.bg;
                    return (
                      <button
                        key={palette.id}
                        type="button"
                        aria-label={`${palette.id} theme`}
                        aria-pressed={selected}
                        onClick={() => setThemeId(palette.id)}
                        className={cn(
                          "inline-flex min-h-10 items-center gap-2 rounded-full border ps-2.5 pe-3.5 py-1.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                          selected
                            ? "border-brand bg-brand-tint/60 text-foreground"
                            : "border-border/80 bg-background text-muted-foreground hover:border-border-strong hover:text-foreground",
                        )}
                      >
                        <span
                          className="size-5 shrink-0 rounded-full content-image-edge"
                          style={{ backgroundColor: primary }}
                        />
                        <span>{formatPaletteName(palette.id)}</span>
                        {selected && (
                          <Check
                            className="size-3.5 shrink-0 text-brand"
                            strokeWidth={2}
                            absoluteStrokeWidth
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[14px] font-semibold text-foreground">
                    Colour palette
                  </span>
                  <span className="text-[12px] font-normal text-muted-foreground">
                    Validated for {template.constraints.minContrast}:1 text contrast
                  </span>
                </div>
                <div className="flex items-center gap-1.5" aria-label="Template colour swatches">
                  {paletteSwatches.map((color) => (
                    <span
                      key={color}
                      title={color}
                      className="size-6 rounded-full content-image-edge"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Step 3: Brand Kit Auto-Fill Toggle */}
            <div className="flex items-center justify-between gap-3.5 rounded-[16px] border border-border/70 bg-surface-sunken p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-tint text-brand"
                >
                  <Palette
                    className="size-[18px]"
                    strokeWidth={2}
                    absoluteStrokeWidth
                  />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-medium leading-[1.3] text-foreground">
                      Apply Brand Kit
                    </span>
                    {brandSummary && (brandSummary.primaryColor || brandSummary.secondaryColor) && (
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        {brandSummary.primaryColor && (
                          <span
                            className="size-3 rounded-full content-image-edge"
                            style={{ backgroundColor: brandSummary.primaryColor }}
                          />
                        )}
                        {brandSummary.secondaryColor && (
                          <span
                            className="size-3 rounded-full content-image-edge"
                            style={{ backgroundColor: brandSummary.secondaryColor }}
                          />
                        )}
                      </span>
                    )}
                  </div>
                  {brandSummary ? (
                    <span className="truncate text-[12px] font-normal leading-[1.35] text-muted-foreground">
                      Auto-fill {brandSummary.businessName} details
                    </span>
                  ) : (
                    <span className="text-[12px] font-normal leading-[1.35] text-muted-foreground">
                      Auto-fill your business info ·{" "}
                      <Link
                        href="/app/brand"
                        className="font-medium text-brand-text hover:underline"
                      >
                        Set up
                      </Link>
                    </span>
                  )}
                </div>
              </div>

              <Switch
                checked={applyBrandKit}
                onCheckedChange={setApplyBrandKit}
                aria-label="Apply Brand Kit"
              />
            </div>

            {/* Optional Quick Promotion Note (Progressive Disclosure) */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                aria-expanded={briefOpen}
                onClick={() => setBriefOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-2 rounded-[12px] px-1 py-1 text-left text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="inline-flex items-center gap-2">
                  <Sparkles
                    className="size-4 shrink-0 text-brand"
                    strokeWidth={2}
                    absoluteStrokeWidth
                    aria-hidden="true"
                  />
                  <span>Add a quick promotion note (optional)</span>
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 transition-transform duration-150",
                    briefOpen && "rotate-180",
                  )}
                  strokeWidth={2}
                  absoluteStrokeWidth
                  aria-hidden="true"
                />
              </button>

              {briefOpen && (
                <div className="flex flex-col gap-1.5">
                  <Textarea
                    id="template-quick-brief"
                    aria-label="Promotion note"
                    value={brief}
                    onChange={(event) => setBrief(event.target.value.slice(0, BRIEF_MAX_LENGTH))}
                    maxLength={BRIEF_MAX_LENGTH}
                    rows={3}
                    placeholder="e.g. Weekend inverter sale — ₦850,000 complete package with free installation in Lagos."
                    className="min-h-[88px] resize-none rounded-[14px] border-border bg-background px-3.5 py-2.5 text-[14px] leading-[1.45]"
                  />
                  <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                    <span>Pre-fills your flyer copy in the editor.</span>
                    <span className="tabular">
                      {brief.length} / {BRIEF_MAX_LENGTH}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <Alert variant="danger">
                <div className="flex items-start gap-3">
                  <CircleAlert
                    className="mt-0.5 size-5 shrink-0"
                    strokeWidth={2}
                    absoluteStrokeWidth
                  />
                  <div>
                    <AlertTitle>Could not start the flyer</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                  </div>
                </div>
              </Alert>
            )}

            {/* Primary Action CTA */}
            <div className="flex flex-col gap-2.5">
              <Button
                type="button"
                variant="brand"
                size="xl"
                onClick={handleUseDesign}
                disabled={submitting || !themeId}
                className="w-full ps-6 pe-[22px] shadow-2"
              >
                {submitting && (
                  <Loader2
                    className="size-[18px] animate-spin"
                    strokeWidth={2}
                    absoluteStrokeWidth
                  />
                )}
                <span>{submitting ? "Opening editor…" : "Use this design"}</span>
                {!submitting && (
                  <ArrowRight
                    className="size-[18px] rtl:-scale-x-100"
                    strokeWidth={2}
                    absoluteStrokeWidth
                    aria-hidden="true"
                  />
                )}
              </Button>

              <p className="text-center text-[12px] font-normal leading-[1.4] text-muted-foreground">
                Free to edit and preview · 1 credit is only used when you export
              </p>
            </div>
          </div>

          {/* Customizable Fields & Technical Specifications Card */}
          <section
            aria-labelledby="customizable-fields-heading"
            className="flex flex-col gap-4 rounded-[24px] bg-background p-5 surface-card"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="customizable-fields-heading"
                className="text-[14px] font-semibold text-foreground"
              >
                What you can customize
              </h2>
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground tabular">
                {template.fields.length} fields
              </span>
            </div>

            <ul className="flex flex-wrap gap-2" aria-label="Editable template fields">
              {template.fields.map((field) => {
                const details = describeField(field);
                const FieldIcon = details.icon;
                return (
                  <li
                    key={field.key}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-surface-sunken px-3 py-1.5 text-[12px] font-medium text-foreground"
                  >
                    <FieldIcon
                      className="size-3.5 shrink-0 text-muted-foreground"
                      strokeWidth={2}
                      absoluteStrokeWidth
                      aria-hidden="true"
                    />
                    <span>{details.label}</span>
                    {field.required && (
                      <span
                        title="Required field"
                        className="size-1.5 rounded-full bg-brand"
                        aria-label="required"
                      />
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="flex items-start gap-2.5 rounded-[14px] border border-border/60 bg-surface-sunken p-3.5">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-success-text"
                strokeWidth={2}
                absoluteStrokeWidth
                aria-hidden="true"
              />
              <p className="text-[12px] font-normal leading-[1.45] text-muted-foreground">
                Your price, phone number, business name, address, and logo are rendered verbatim from your details — never altered by AI.
              </p>
            </div>

            <dl className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border/60 pt-3.5 text-[12px]">
              <div className="flex items-center gap-1.5">
                <dt className="text-muted-foreground">Font:</dt>
                <dd className="font-medium text-foreground">
                  {template.meta.license.fonts.join(", ")}
                </dd>
              </div>
              <div className="flex items-center gap-1.5">
                <dt className="text-muted-foreground">Contrast:</dt>
                <dd className="font-medium text-foreground tabular">
                  ≥ {template.constraints.minContrast}:1
                </dd>
              </div>
              <div className="flex items-center gap-1.5">
                <dt className="text-muted-foreground">Formats:</dt>
                <dd className="font-medium text-foreground tabular">
                  {availableFormats.length} sizes
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      {/* Related Templates Section */}
      {relatedTemplates.length > 0 && (
        <section
          aria-labelledby="related-templates-heading"
          className="mt-14 flex flex-col gap-5 border-t border-border/60 pt-10"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2
                id="related-templates-heading"
                className="text-[20px] font-semibold leading-[1.25] tracking-[-0.015em] text-foreground"
              >
                More {displayCategory.toLowerCase()} & similar designs
              </h2>
              <p className="text-[13px] font-normal text-muted-foreground">
                Explore other ready-to-customize layouts from the catalog.
              </p>
            </div>
            <Link
              href="/app/templates"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-background ps-4 pe-3.5 text-[13px] font-medium text-foreground surface-card-interactive outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>View all templates</span>
              <ArrowRight
                className="size-4 shrink-0 rtl:-scale-x-100"
                strokeWidth={2}
                absoluteStrokeWidth
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-7">
            {relatedTemplates.map((item) => (
              <div
                key={`${item.id}@${item.version}`}
                className="min-w-0 basis-full sm:basis-[calc(50%-0.625rem)] md:basis-[calc(33.3333%-0.8334rem)] lg:basis-[calc(25%-0.9375rem)]"
              >
                <TemplateTile template={item} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Full-Resolution Artwork Inspection Lightbox */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-[780px] overflow-y-auto overscroll-contain rounded-[24px] p-4 sm:p-5">
          <DialogHeader className="pr-10">
            <DialogTitle className="text-[18px] font-semibold leading-[1.3]">
              {displayTitle}
            </DialogTitle>
            <DialogDescription className="text-[13px] tabular">
              {formatMeta.label} · {dimensions.width} × {dimensions.height} px ({formatMeta.ratio})
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 flex flex-col gap-3">
            {/* Concentric lightbox stage: 16px outer = 11px inner + 4px padding + 1px border */}
            <div className="flex max-h-[66dvh] items-center justify-center overflow-auto overscroll-contain rounded-[16px] border border-border/60 bg-result-canvas p-4 sm:p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewSrc}
                alt={`${displayTitle} full-size preview`}
                className={cn(
                  "rounded-[12px] object-contain shadow-3 content-image-edge transition-[width,max-height] duration-200 ease-standard",
                  lightboxZoomed ? "w-full max-w-[680px]" : "max-h-[58dvh] w-auto",
                )}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setLightboxZoomed((zoomed) => !zoomed)}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-background ps-3.5 pe-4 text-[13px] font-medium text-foreground surface-card-interactive outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {lightboxZoomed ? (
                  <>
                    <ZoomOut
                      className="size-4 shrink-0"
                      strokeWidth={2}
                      absoluteStrokeWidth
                      aria-hidden="true"
                    />
                    <span>Fit to window</span>
                  </>
                ) : (
                  <>
                    <ZoomIn
                      className="size-4 shrink-0"
                      strokeWidth={2}
                      absoluteStrokeWidth
                      aria-hidden="true"
                    />
                    <span>Zoom in</span>
                  </>
                )}
              </button>

              <span className="text-[12px] text-muted-foreground">
                Press Esc or click outside to close
              </span>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <FlyerCreationLoading
        open={creationLoadingOpen}
        onCancel={cancelCreation}
        brandName={applyBrandKit ? brandSummary?.businessName : undefined}
        format={format}
      />
    </div>
  );
}
