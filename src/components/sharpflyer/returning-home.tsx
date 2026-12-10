"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Copy,
  ExternalLink,
  Heart,
  Plus,
  Trash2,
} from "lucide-react";

import {
  deleteFlyerAction,
  duplicateFlyerAction,
  toggleFlyerFavoriteAction,
} from "@/app/actions/flyers";
import { useAppShell } from "@/components/sharpflyer/app-shell";
import { CreditBadge } from "@/components/sharpflyer/credit-badge";
import { FlyerCard } from "@/components/sharpflyer/flyer-card";
import { ThemeToggle } from "@/components/sharpflyer/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { getUploadedFlyerTemplateEntry } from "@/lib/uploaded-flyer-catalog";
import type { FlyerListItem } from "@/server/flyers";
import type { TemplateSummary } from "@/server/templates";
import { cn } from "@/lib/utils";
import { getTemplateCategoryIcon } from "@/components/sharpflyer/template-category-icons";

const FAVORITES_STORAGE_KEY = "sharpflyer:favorite-flyers:v1";
const FAVORITES_CHANGE_EVENT = "sharpflyer:favorites-changed";
const EMPTY_FAVORITES_RAW = "[]";

type SampleRecentFlyer = {
  id: string;
  title: string;
  category: string;
  imageSrc: string;
  href: string;
};

type PopularDesign = {
  id: string;
  title: string;
  category: string;
  imageSrc: string;
  href: string;
};

const SAMPLE_RECENT_FLYERS: SampleRecentFlyer[] = [
  {
    id: "uploaded-birthday",
    title: "Vic Birthday Design Flyer",
    category: "Events",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-birthday")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-birthday.webp",
    href: "/app/templates/uploaded-birthday",
  },
  {
    id: "uploaded-cleaning",
    title: "Home Washing Flyer",
    category: "Business",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-cleaning")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-cleaning.webp",
    href: "/app/templates/uploaded-cleaning",
  },
  {
    id: "uploaded-quickbite-launch",
    title: "Food App Flyer",
    category: "Food",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-quickbite-launch")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-quickbite-launch.webp",
    href: "/app/templates/uploaded-quickbite-launch",
  },
  {
    id: "uploaded-ajoyo",
    title: "Celebration Flyer",
    category: "Events",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-ajoyo")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-ajoyo.webp",
    href: "/app/templates/uploaded-ajoyo",
  },
  {
    id: "uploaded-dinner-award",
    title: "Dinner Award Flyer",
    category: "Events",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-dinner-award")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-dinner-award.webp",
    href: "/app/templates/uploaded-dinner-award",
  },
  {
    id: "uploaded-solar-energy",
    title: "Solar Energy Flyer",
    category: "Business",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-solar-energy")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-solar-energy.webp",
    href: "/app/templates/uploaded-solar-energy",
  },
];

const POPULAR_DESIGNS: PopularDesign[] = [
  {
    id: "popular-food-app",
    title: "Food App Flyer",
    category: "Food",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-quickbite")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-quickbite.webp",
    href: "/app/templates/uploaded-quickbite",
  },
  {
    id: "popular-summit",
    title: "Summit Flyer",
    category: "Business",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-programme")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-programme.webp",
    href: "/app/templates/uploaded-programme",
  },
  {
    id: "popular-solar",
    title: "Solar Flyer",
    category: "Business",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-solar-energy")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-solar-energy.webp",
    href: "/app/templates/uploaded-solar-energy",
  },
  {
    id: "popular-inverter",
    title: "Inverter Flyer",
    category: "Business",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-solar-supply")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-solar-supply.webp",
    href: "/app/templates/uploaded-solar-supply",
  },
  {
    id: "popular-dinner-award",
    title: "Dinner Award Flyer",
    category: "Events",
    imageSrc: getUploadedFlyerTemplateEntry("uploaded-dinner-award")?.thumbnailSrc ?? "/flyers-thumbs/uploaded-dinner-award.webp",
    href: "/app/templates/uploaded-dinner-award",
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
    return (
      window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? EMPTY_FAVORITES_RAW
    );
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

function matchesFilter(
  template: TemplateSummary,
  activeFilter: string,
): boolean {
  if (activeFilter === "all") return true;
  if (template.category.toLowerCase() === activeFilter) return true;
  if (template.style.toLowerCase() === activeFilter) return true;
  return template.tags.some((tag) => tag.toLowerCase() === activeFilter);
}

function buildFilterOptions(templates: TemplateSummary[]): FilterOption[] {
  const options: FilterOption[] = [
    { id: "all", label: "All templates", kind: "all" },
  ];
  const seen = new Set<string>(["all"]);

  const categories = Array.from(
    new Set(templates.map((t) => t.category.toLowerCase())),
  ).sort();
  if (categories.length > 1) {
    for (const category of categories) {
      if (seen.has(category)) continue;
      seen.add(category);
      options.push({
        id: category,
        label: capitalize(category),
        kind: "category",
      });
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

export function ReturningUserHome({
  flyers,
  templates,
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
  const favoriteIds = React.useMemo(
    () => parseFavoriteIds(favoritesRaw),
    [favoritesRaw],
  );
  const [optimisticFavorites, setOptimisticFavorites] = React.useState<Record<string, boolean>>({});
  const [busyFlyerId, setBusyFlyerId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const toggleLocalFavorite = React.useCallback((flyerId: string) => {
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

  const isFavorite = React.useCallback(
    (id: string) => {
      const matched = flyers.find((flyer) => flyer.id === id);
      if (matched) {
        return optimisticFavorites[id] !== undefined
          ? optimisticFavorites[id]!
          : matched.isFavorite;
      }
      return favoriteIds.includes(id);
    },
    [favoriteIds, flyers, optimisticFavorites],
  );

  async function toggleFlyerFavorite(flyer: FlyerListItem) {
    const current =
      optimisticFavorites[flyer.id] !== undefined
        ? optimisticFavorites[flyer.id]!
        : flyer.isFavorite;
    const next = !current;
    setOptimisticFavorites((prev) => ({ ...prev, [flyer.id]: next }));
    const result = await toggleFlyerFavoriteAction(flyer.id, next);
    if (!result.ok) {
      setOptimisticFavorites((prev) => ({ ...prev, [flyer.id]: current }));
      setActionError(result.error.message);
    }
  }

  const filterOptions = React.useMemo(
    () => buildFilterOptions(templates),
    [templates],
  );

  const templateCategoryById = React.useMemo(
    () => new Map(templates.map((template) => [template.id, template.category])),
    [templates],
  );

  const latestFlyer = flyers[0] ?? null;
  const continueHref = latestFlyer
    ? `/app/create/${latestFlyer.id}`
    : "/app/create";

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
    if (
      !window.confirm(
        `Delete '${flyer.title}'? This removes the flyer and its exports.`,
      )
    ) {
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

  return (
    <div className="flex w-full flex-col">
      {/* Hero Band (Figma node 4219:3440) */}
      <section className="relative flex w-full flex-col items-center bg-transparent px-5 pb-10 pt-10 text-center md:px-8 lg:px-10 lg:pb-12 lg:pt-14">
        <div className="absolute right-5 top-[-40px] z-20 flex items-center gap-2 lg:right-10 lg:top-[-48px]">
          <ThemeToggle />
          <CreditBadge
            balance={creditBalance}
            open={creditSheetOpen}
            onOpenChange={setCreditSheetOpen}
          />
        </div>
        <div className="mx-auto flex w-full max-w-[764px] flex-col items-center gap-2">
          <h1 className="text-[clamp(2rem,1.45rem+2.2vw,3rem)] font-normal leading-[1.3] tracking-[-0.015em] text-foreground">
            What are you <span className="text-brand">promoting</span> today?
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
            <Link href="/app/create">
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
              <span>Continue editing</span>
              <ArrowRight className="size-5" strokeWidth={1.75} />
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
        <section
          aria-labelledby="recent-flyers-heading"
          className="flex flex-col gap-3"
        >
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
            <div className="flex gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {SAMPLE_RECENT_FLYERS.map((sample) => {
                const saved = isFavorite(sample.id);

                return (
                  <FlyerCard
                    key={sample.id}
                    title={sample.title}
                    category={sample.category}
                    href={sample.href}
                    imageSrc={sample.imageSrc}
                    sizes="(max-width: 640px) 236px, 256px"
                    className="w-[236px] shrink-0 sm:w-[256px]"
                    overlay={
                      <button
                        type="button"
                        aria-pressed={saved}
                        aria-label={
                          saved
                            ? `Remove ${sample.title} from browser bookmarks`
                            : `Bookmark ${sample.title} on this device`
                        }
                        title={
                          saved
                            ? "Saved on this device"
                            : "Bookmark template on this device"
                        }
                        onClick={() => toggleLocalFavorite(sample.id)}
                        className="absolute right-3.5 top-3.5 z-[2] inline-flex size-8 items-center justify-center rounded-full border border-surface bg-background text-foreground shadow-1 transition-transform duration-150 hover:bg-surface active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Heart
                          className={cn(
                            "size-4",
                            saved && "fill-current text-danger-text",
                          )}
                          strokeWidth={1.75}
                        />
                      </button>
                    }
                    menuContent={
                      <>
                        <DropdownMenuItem asChild>
                          <Link
                            href={sample.href}
                            className="flex items-center gap-2 text-small"
                          >
                            <ExternalLink
                              className="size-4"
                              strokeWidth={1.75}
                            />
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
                      </>
                    }
                  />
                );
              })}
            </div>
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {flyers.slice(0, 8).map((flyer) => {
                const saved = isFavorite(flyer.id);
                const isBusy = busyFlyerId === flyer.id;
                const fallbackPreviewUrl = `/api/templates/${flyer.template_id}/preview?format=${flyer.format}`;
                const flyerCategory =
                  templateCategoryById.get(flyer.template_id) ??
                  getUploadedFlyerTemplateEntry(flyer.template_id)?.category;

                return (
                  <FlyerCard
                    key={flyer.id}
                    title={flyer.title}
                    category={flyerCategory}
                    href={`/app/create/${flyer.id}`}
                    imageSrc={flyer.previewUrl ?? fallbackPreviewUrl}
                    imageAlt={`${flyer.title} flyer preview`}
                    useNativeImg
                    menuTriggerBusy={isBusy}
                    className="w-[236px] shrink-0 sm:w-[256px]"
                    overlay={
                      <button
                        type="button"
                        aria-pressed={saved}
                        aria-label={
                          saved
                            ? `Remove ${flyer.title} from favorites`
                            : `Save ${flyer.title} to favorites`
                        }
                        onClick={() => void toggleFlyerFavorite(flyer)}
                        className="absolute right-3.5 top-3.5 inline-flex size-8 items-center justify-center rounded-full border border-surface bg-background text-foreground shadow-1 transition-transform duration-150 hover:bg-surface active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Heart
                          className={cn(
                            "size-4",
                            saved && "fill-current text-danger-text",
                          )}
                          strokeWidth={1.75}
                        />
                      </button>
                    }
                    menuContent={
                      <>
                        <DropdownMenuItem asChild>
                          <Link
                            href={`/app/create/${flyer.id}`}
                            className="flex items-center gap-2 text-small"
                          >
                            <ExternalLink
                              className="size-4"
                              strokeWidth={1.75}
                            />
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
                      </>
                    }
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Explore Templates Section (Figma node 4219:3458) */}
        <section
          aria-labelledby="explore-templates-heading"
          className="flex flex-col gap-4"
        >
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
            className="flex items-center gap-4 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {filterOptions.map((option) => {
              const selected = activeFilter === option.id;
              const Icon = getTemplateCategoryIcon(option.id);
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
        <section
          aria-labelledby="popular-designs-heading"
          className="flex flex-col gap-4"
        >
          <div className="flex min-h-8 items-center justify-between gap-4">
            <h2
              id="popular-designs-heading"
              className="text-[20px] font-semibold leading-[1.25] text-foreground"
            >
              Popular designs
            </h2>
            <Link
              href="/app/templates"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-1 text-[12px] font-medium leading-[1.25] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span>View all</span>
              <ArrowRight className="size-3.5" strokeWidth={1.75} />
            </Link>
          </div>

          <div
            role="list"
            aria-label="Popular flyer designs"
            className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-3 pt-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {POPULAR_DESIGNS.map((design) => (
              <FlyerCard
                key={design.id}
                role="listitem"
                title={design.title}
                category={design.category}
                href={design.href}
                imageSrc={design.imageSrc}
                sizes="(max-width: 640px) 196px, 209px"
                testId={`home-popular-design-${design.id}`}
                className="w-[196px] shrink-0 snap-start sm:w-[209px]"
                menuContent={
                  <>
                    <DropdownMenuItem asChild>
                      <Link
                        href={design.href}
                        className="flex items-center gap-2 text-small"
                      >
                        <ExternalLink className="size-4" strokeWidth={1.75} />
                        <span>Browse templates</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link
                        href="/app/create"
                        className="flex items-center gap-2 text-small"
                      >
                        <Plus className="size-4" strokeWidth={1.75} />
                        <span>Create a flyer</span>
                      </Link>
                    </DropdownMenuItem>
                  </>
                }
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
