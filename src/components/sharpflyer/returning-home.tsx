"use client";

/* eslint-disable @next/next/no-img-element */

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Copy,
  ExternalLink,
  Heart,
  LayoutTemplate,
  Loader2,
  MoreHorizontal,
  Plus,
  Tag,
  Trash2,
} from "lucide-react";

import {
  deleteFlyerAction,
  duplicateFlyerAction,
  useDesignAction as createDesignAction,
} from "@/app/actions/flyers";
import { useAppShell } from "@/components/sharpflyer/app-shell";
import { CreditBadge } from "@/components/sharpflyer/credit-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FlyerFormat } from "@/schemas/format";
import type { FlyerListItem } from "@/server/flyers";
import type { TemplateSummary } from "@/server/templates";
import { cn } from "@/lib/utils";

const FAVORITES_STORAGE_KEY = "sharpflyer:favorite-flyers:v1";
const FAVORITES_CHANGE_EVENT = "sharpflyer:favorites-changed";
const EMPTY_FAVORITES_RAW = "[]";

type SampleRecentFlyer = {
  id: string;
  title: string;
  imageSrc: string;
  href: string;
};

const SAMPLE_RECENT_FLYERS: SampleRecentFlyer[] = [
  {
    id: "sample-birthday",
    title: "Vic Birthday Design Flyer",
    imageSrc: `/flyers-images/${encodeURIComponent("Birthday.png")}`,
    href: "/app/templates",
  },
  {
    id: "sample-cleaning",
    title: "Home Washing Flyer",
    imageSrc: `/flyers-images/${encodeURIComponent("Claning Design.png")}`,
    href: "/app/templates",
  },
  {
    id: "sample-quickbite",
    title: "Food App Flyer",
    imageSrc: `/flyers-images/${encodeURIComponent("QuickBite launch.png")}`,
    href: "/app/templates",
  },
  {
    id: "sample-celebration",
    title: "Celebration Flyer",
    imageSrc: `/flyers-images/${encodeURIComponent("\u00C0J\u1ECCY\u1ECC\u0300 \u00CCB\u00C1\u1E62EP\u1ECC\u0300.png")}`,
    href: "/app/templates",
  },
  {
    id: "sample-dinner-award",
    title: "Dinner Award Flyer",
    imageSrc: `/flyers-images/${encodeURIComponent("Dinner and Award Night Main flyer.png")}`,
    href: "/app/templates",
  },
  {
    id: "sample-solar-energy",
    title: "Solar Energy Flyer",
    imageSrc: `/flyers-images/${encodeURIComponent("Solar Energy.png")}`,
    href: "/app/templates",
  },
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

type FilterOption = {
  id: string;
  label: string;
  kind: "all" | "category" | "tag";
};

function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function matchesFilter(template: TemplateSummary, activeFilter: string): boolean {
  if (activeFilter === "all") return true;
  if (template.category.toLowerCase() === activeFilter) return true;
  if (template.style.toLowerCase() === activeFilter) return true;
  return template.tags.some((tag) => tag.toLowerCase() === activeFilter);
}

function buildFilterOptions(templates: TemplateSummary[]): FilterOption[] {
  const options: FilterOption[] = [{ id: "all", label: "All templates", kind: "all" }];
  const seen = new Set<string>(["all"]);

  const categories = Array.from(
    new Set(templates.map((t) => t.category.toLowerCase())),
  ).sort();
  if (categories.length > 1) {
    for (const category of categories) {
      if (seen.has(category)) continue;
      seen.add(category);
      options.push({ id: category, label: capitalize(category), kind: "category" });
    }
  }

  const preferredFacetOrder = [
    "sales",
    "events",
    "food",
    "beauty",
    "business",
    "bold",
    "clean",
    "dark",
    "minimal",
    "premium",
    "offer",
    "inverter",
    "warm",
    "bright",
  ];

  for (const facet of preferredFacetOrder) {
    if (options.length >= 6) break;
    if (seen.has(facet)) continue;
    const count = templates.filter((t) => matchesFilter(t, facet)).length;
    if (count > 0 && count < templates.length) {
      seen.add(facet);
      options.push({ id: facet, label: capitalize(facet), kind: "tag" });
    }
  }

  return options;
}

function resolveTemplateFormat(template: TemplateSummary): FlyerFormat {
  if (template.formats.includes("ig_post")) return "ig_post";
  return template.formats[0] ?? "ig_post";
}

export function ReturningUserHome({
  flyers,
  templates,
  isAuthenticated = true,
}: {
  flyers: FlyerListItem[];
  templates: TemplateSummary[];
  accountName?: string | null;
  hasBrand?: boolean;
  isAuthenticated?: boolean;
  starterCredits?: number;
}) {
  const router = useRouter();
  const { creditBalance } = useAppShell();
  const [creditSheetOpen, setCreditSheetOpen] = React.useState(false);
  const [activeFilter, setActiveFilter] = React.useState<string>("all");
  const favoritesRaw = React.useSyncExternalStore(
    subscribeFavorites,
    readFavoritesSnapshot,
    getServerFavoritesSnapshot,
  );
  const favoriteIds = React.useMemo(() => parseFavoriteIds(favoritesRaw), [favoritesRaw]);
  const [busyFlyerId, setBusyFlyerId] = React.useState<string | null>(null);
  const [busyTemplateId, setBusyTemplateId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const toggleFavorite = React.useCallback((flyerId: string) => {
    const current = parseFavoriteIds(readFavoritesSnapshot());
    const next = current.includes(flyerId)
      ? current.filter((id) => id !== flyerId)
      : [...current, flyerId];
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(FAVORITES_CHANGE_EVENT));
    } catch {
      // Ignore storage write errors in restricted browsers.
    }
  }, []);

  const filterOptions = React.useMemo(() => buildFilterOptions(templates), [templates]);
  const visibleTemplates = React.useMemo(
    () => templates.filter((template) => matchesFilter(template, activeFilter)),
    [templates, activeFilter],
  );

  const latestFlyer = flyers[0] ?? null;
  const continueHref = latestFlyer ? `/app/create/${latestFlyer.id}` : "/app/create";

  async function handleDuplicate(flyerId: string) {
    setActionError(null);
    setBusyFlyerId(flyerId);
    const result = await duplicateFlyerAction(flyerId);
    setBusyFlyerId(null);
    if (!result.ok) {
      setActionError(result.error.message);
      return;
    }
    router.push(`/app/create/${result.value.draftId}`);
  }

  async function handleDelete(flyer: FlyerListItem) {
    if (!window.confirm(`Delete '${flyer.title}'? This removes the flyer and its exports.`)) {
      return;
    }
    setActionError(null);
    setBusyFlyerId(flyer.id);
    const result = await deleteFlyerAction(flyer.id);
    setBusyFlyerId(null);
    if (!result.ok) {
      setActionError(result.error.message);
      return;
    }
    router.refresh();
  }

  async function handleQuickUseTemplate(templateId: string) {
    if (!isAuthenticated) {
      router.push(`/auth?next=${encodeURIComponent(`/app/templates/${templateId}`)}`);
      return;
    }

    setActionError(null);
    setBusyTemplateId(templateId);
    const result = await createDesignAction({ templateId });
    setBusyTemplateId(null);
    if (!result.ok) {
      if (result.error.code === "UNAUTHENTICATED") {
        router.push(`/auth?next=${encodeURIComponent(`/app/templates/${templateId}`)}`);
        return;
      }
      setActionError(result.error.message);
      return;
    }
    router.push(`/app/create/${result.value.draftId}`);
  }

  return (
    <div className="flex w-full flex-col">
      {/* Hero Band (Figma node 4219:3440) */}
      <section className="relative flex w-full flex-col items-center bg-transparent px-5 pb-10 pt-10 text-center md:px-8 lg:px-10 lg:pb-12 lg:pt-14">
        <div className="absolute right-5 top-[-40px] z-20 lg:right-10 lg:top-[-48px]">
          <CreditBadge
            balance={creditBalance}
            open={creditSheetOpen}
            onOpenChange={setCreditSheetOpen}
          />
        </div>
        <div className="mx-auto flex w-full max-w-[764px] flex-col items-center gap-2">
          <h1 className="text-[clamp(2rem,1.45rem+2.2vw,3rem)] font-normal leading-[1.3] tracking-[-0.015em] text-foreground">
            What are you{" "}
            <span className="text-brand">promoting</span> today?
          </h1>
          <p className="max-w-prose text-[16px] font-normal leading-[1.5] text-muted-foreground">
            Create a professional flyer for your business in minutes.
          </p>
        </div>

        <div className="mt-5 flex w-full max-w-md flex-wrap items-center justify-center gap-4 sm:max-w-none">
          <Button
            asChild
            variant="brand"
            size="md"
            className="h-12 min-w-[155px] px-6 text-[14px] font-medium leading-[1.5]"
          >
            <Link href="/app/templates">
              <Plus className="size-5" strokeWidth={1.75} />
              <span>Create flyer</span>
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="md"
            className="h-12 min-w-[172px] border border-border bg-background px-6 text-[14px] font-medium leading-[1.5] text-foreground ring-0 hover:bg-surface"
          >
            <Link href={continueHref}>
              <Plus className="size-5" strokeWidth={1.75} />
              <span>Continue editing</span>
            </Link>
          </Button>
        </div>
      </section>

      {/* Main Dashboard Sections */}
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-8 bg-transparent px-5 py-7 md:px-8 lg:px-10 lg:py-8">
        {actionError && (
          <p
            role="alert"
            className="rounded-xl bg-danger-tint px-4 py-3 text-small text-danger-text"
          >
            {actionError}
          </p>
        )}

        {/* Recent Flyers Section (Figma node 4219:3448) */}
        <section aria-labelledby="recent-flyers-heading" className="flex flex-col gap-3">
          <div className="flex h-8 items-center justify-between gap-4">
            <h2
              id="recent-flyers-heading"
              className="text-[20px] font-semibold leading-[1.25] text-foreground"
            >
              Recent flyers
            </h2>
            <Link
              href="/app/flyers"
              className="text-[12px] font-normal leading-[1.25] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              View all
            </Link>
          </div>

          {flyers.length === 0 ? (
            <div className="flex gap-4 overflow-x-auto pb-2">
              {SAMPLE_RECENT_FLYERS.map((sample) => {
                const isFavorite = favoriteIds.includes(sample.id);

                return (
                  <article
                    key={sample.id}
                    className="group flex w-[236px] shrink-0 flex-col gap-2 sm:w-[256px]"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[16px] border border-border bg-surface">
                      <Link
                        href={sample.href}
                        className="block h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 z-[1] rounded-[16px] opacity-0 shadow-2 transition-opacity duration-150 lg:group-hover:opacity-100"
                        />
                        <Image
                          src={sample.imageSrc}
                          alt={`${sample.title} preview`}
                          fill
                          sizes="(max-width: 640px) 236px, 256px"
                          className="object-cover"
                        />
                      </Link>

                      <button
                        type="button"
                        aria-pressed={isFavorite}
                        aria-label={
                          isFavorite
                            ? `Remove ${sample.title} from favorites`
                            : `Save ${sample.title} to favorites`
                        }
                        onClick={() => toggleFavorite(sample.id)}
                        className="absolute right-3.5 top-3.5 z-[2] inline-flex size-8 items-center justify-center rounded-full border border-surface bg-background text-foreground shadow-1 transition-transform duration-150 hover:bg-surface active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Heart
                          className={cn(
                            "size-4",
                            isFavorite && "fill-current text-danger-text",
                          )}
                          strokeWidth={1.75}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-2">
                      <Link
                        href={sample.href}
                        className="min-w-0 flex-1 truncate text-[14px] font-medium leading-[1.5] text-foreground outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {sample.title}
                      </Link>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`More actions for ${sample.title}`}
                            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <MoreHorizontal className="size-4" strokeWidth={1.75} />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem asChild>
                            <Link
                              href={sample.href}
                              className="flex items-center gap-2 text-small"
                            >
                              <ExternalLink className="size-4" strokeWidth={1.75} />
                              <span>Start similar design</span>
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link
                              href="/app/create"
                              className="flex items-center gap-2 text-small"
                            >
                              <Plus className="size-4" strokeWidth={1.75} />
                              <span>Create new flyer</span>
                            </Link>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-2">
              {flyers.slice(0, 8).map((flyer) => {
                const isFavorite = favoriteIds.includes(flyer.id);
                const isBusy = busyFlyerId === flyer.id;
                const fallbackPreviewUrl = `/api/templates/${flyer.template_id}/preview?format=${flyer.format}`;

                return (
                  <article
                    key={flyer.id}
                    className="group flex w-[236px] shrink-0 flex-col gap-2 sm:w-[256px]"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[16px] border border-border bg-surface">
                      <Link
                        href={`/app/create/${flyer.id}`}
                        className="block h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-[16px] opacity-0 shadow-2 transition-opacity duration-150 lg:group-hover:opacity-100"
                        />
                        <img
                          src={flyer.previewUrl ?? fallbackPreviewUrl}
                          alt={`${flyer.title} flyer preview`}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      </Link>

                      <button
                        type="button"
                        aria-pressed={isFavorite}
                        aria-label={
                          isFavorite
                            ? `Remove ${flyer.title} from favorites`
                            : `Save ${flyer.title} to favorites`
                        }
                        onClick={() => toggleFavorite(flyer.id)}
                        className="absolute right-3.5 top-3.5 inline-flex size-8 items-center justify-center rounded-full border border-surface bg-background text-foreground shadow-1 transition-transform duration-150 hover:bg-surface active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Heart
                          className={cn(
                            "size-4",
                            isFavorite && "fill-current text-danger-text",
                          )}
                          strokeWidth={1.75}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-2">
                      <Link
                        href={`/app/create/${flyer.id}`}
                        className="min-w-0 flex-1 truncate text-[14px] font-medium leading-[1.5] text-foreground outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {flyer.title}
                      </Link>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`More actions for ${flyer.title}`}
                            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                          >
                            {isBusy ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <MoreHorizontal className="size-4" strokeWidth={1.75} />
                            )}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem asChild>
                            <Link
                              href={`/app/create/${flyer.id}`}
                              className="flex items-center gap-2 text-small"
                            >
                              <ExternalLink className="size-4" strokeWidth={1.75} />
                              <span>Open in editor</span>
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => void handleDuplicate(flyer.id)}
                            className="flex items-center gap-2 text-small"
                          >
                            <Copy className="size-4" strokeWidth={1.75} />
                            <span>Duplicate</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => void handleDelete(flyer)}
                            className="flex items-center gap-2 text-small text-danger-text focus:bg-danger-tint focus:text-danger-text"
                          >
                            <Trash2 className="size-4" strokeWidth={1.75} />
                            <span>Delete flyer</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Explore Templates Section (Figma node 4219:3458) */}
        <section aria-labelledby="explore-templates-heading" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex h-8 items-center justify-between gap-4">
              <h2
                id="explore-templates-heading"
                className="text-[20px] font-semibold leading-[1.25] text-foreground"
              >
                Explore templates
              </h2>
              <Link
                href="/app/templates"
                className="inline-flex items-center gap-1 text-[12px] font-normal leading-[1.25] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span>View all</span>
                <ArrowRight className="size-3.5" strokeWidth={1.75} />
              </Link>
            </div>
            <p className="text-[12px] font-normal leading-[1.25] text-muted-foreground">
              Find a design for your next promotion.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter designs by category"
            className="flex items-center gap-4 overflow-x-auto pb-1"
          >
            {filterOptions.map((option) => {
              const selected = activeFilter === option.id;
              const Icon = option.kind === "all" ? LayoutTemplate : Tag;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveFilter(option.id)}
                  className={cn(
                    "inline-flex h-11 shrink-0 items-center gap-2 rounded-[20px] border px-4 py-3 text-[12px] font-medium leading-[1.5] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                    selected
                      ? "border-muted-foreground bg-inverse text-inverse-foreground"
                      : "border-border bg-background text-foreground hover:bg-surface",
                  )}
                >
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Popular Designs Section (Figma node 4219:3472) */}
        <section aria-labelledby="popular-designs-heading" className="flex flex-col gap-4">
          <div className="flex h-8 items-center justify-between gap-4">
            <h2
              id="popular-designs-heading"
              className="text-[20px] font-semibold leading-[1.25] text-foreground"
            >
              Popular designs
            </h2>
            <Link
              href={
                activeFilter === "all"
                  ? "/app/templates"
                  : `/app/templates?category=${encodeURIComponent(activeFilter)}`
              }
              className="inline-flex items-center gap-1 text-[12px] font-normal leading-[1.25] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span>View all</span>
              <ArrowRight className="size-3.5" strokeWidth={1.75} />
            </Link>
          </div>

          {visibleTemplates.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-[16px] border border-border bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-small text-muted-foreground">
                No designs match that filter right now.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setActiveFilter("all")}
              >
                Show all templates
              </Button>
            </div>
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-2">
              {visibleTemplates.slice(0, 8).map((template) => {
                const primaryFormat = resolveTemplateFormat(template);
                const isBusy = busyTemplateId === template.id;

                return (
                  <article
                    key={`${template.id}@${template.version}`}
                    className="group flex w-[196px] shrink-0 flex-col gap-2 sm:w-[209px]"
                  >
                    <Link
                      href={`/app/templates/${template.id}`}
                      data-testid={`home-template-${template.id}`}
                      className="relative block aspect-[4/5] w-full overflow-hidden rounded-[16px] border border-border bg-surface outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[16px] opacity-0 shadow-2 transition-opacity duration-150 lg:group-hover:opacity-100"
                      />
                      <img
                        src={`/api/templates/${template.id}/preview?format=${primaryFormat}`}
                        alt={`${template.title} flyer design preview`}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </Link>

                    <div className="flex items-center justify-between gap-2 px-1">
                      <Link
                        href={`/app/templates/${template.id}`}
                        className="min-w-0 flex-1 truncate text-[13px] font-medium leading-[1.4] text-foreground outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {template.title}
                      </Link>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`More actions for ${template.title}`}
                            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                          >
                            {isBusy ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <MoreHorizontal className="size-4" strokeWidth={1.75} />
                            )}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem asChild>
                            <Link
                              href={`/app/templates/${template.id}`}
                              className="flex items-center gap-2 text-small"
                            >
                              <ExternalLink className="size-4" strokeWidth={1.75} />
                              <span>Preview design</span>
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => void handleQuickUseTemplate(template.id)}
                            className="flex items-center gap-2 text-small"
                          >
                            <Plus className="size-4" strokeWidth={1.75} />
                            <span>Use this design</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
