"use client";

import * as React from "react";
import { CircleAlert, RotateCcw, Search } from "lucide-react";

import { getTemplateCategoryIcon } from "@/components/sharpflyer/template-category-icons";
import { TemplateTile } from "@/components/sharpflyer/template-tile";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import type { AppError } from "@/lib/errors";
import type { FlyerFormat } from "@/schemas/format";
import type { TemplateSummary } from "@/server/templates";
import { cn } from "@/lib/utils";

type TemplateSort = "popular" | "newest" | "name";
type SizeFilter = "all" | "4:5" | "ig_post" | "story" | "fb_post" | "a4";

const SKELETON_COUNT = 8;

const DEFAULT_CATEGORIES = ["sales", "events", "food", "beauty", "business"] as const;

const POPULAR_TEMPLATE_ORDER: readonly string[] = [
  "uploaded-quickbite",
  "uploaded-dinner-award",
  "uploaded-quickbite-launch",
  "uploaded-birthday",
  "uploaded-programme",
  "uploaded-solar-energy",
  "uploaded-solar-supply",
  "uploaded-cleaning",
];

const SIZE_OPTIONS: Record<
  SizeFilter,
  { shortLabel: string; label: string; aspectLabel: string; formats?: FlyerFormat[] }
> = {
  all: { shortLabel: "All", label: "All sizes", aspectLabel: "4:5" },
  "4:5": { shortLabel: "4:5", label: "4:5 Portrait", aspectLabel: "4:5" },
  ig_post: {
    shortLabel: "1:1",
    label: "1:1 Square",
    aspectLabel: "1:1",
    formats: ["ig_post"],
  },
  story: {
    shortLabel: "9:16",
    label: "9:16 Story / Status",
    aspectLabel: "9:16",
    formats: ["story", "status"],
  },
  fb_post: {
    shortLabel: "1.91:1",
    label: "1.91:1 Facebook",
    aspectLabel: "1.91:1",
    formats: ["fb_post"],
  },
  a4: {
    shortLabel: "A4",
    label: "A4 Print",
    aspectLabel: "A4",
    formats: ["a4"],
  },
};

const SORT_LABELS: Record<TemplateSort, string> = {
  popular: "Popular",
  newest: "Newest",
  name: "Name A–Z",
};

function formatCategoryLabel(value: string): string {
  if (value === "all") return "All templates";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function popularityRank(templateId: string): number {
  const index = POPULAR_TEMPLATE_ORDER.indexOf(templateId);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

export function TemplateGallerySkeleton() {
  return (
    <div aria-label="Loading templates" className="flex flex-wrap gap-x-5 gap-y-7">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div
          key={index}
          className="flex min-w-0 basis-full flex-col gap-2.5 sm:basis-[calc(50%-0.625rem)] md:basis-[calc(33.3333%-0.8334rem)] lg:basis-[calc(25%-0.9375rem)]"
        >
          <div className="aspect-[4/5] animate-pulse rounded-[16px] bg-surface" />
          <div className="flex flex-col gap-1.5 px-0.5">
            <div className="h-4 w-3/4 animate-pulse rounded-full bg-surface" />
            <div className="h-3 w-1/3 animate-pulse rounded-full bg-surface" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TemplatesGallery({
  templates,
  error,
  initialCategory = "all",
}: {
  templates: TemplateSummary[];
  error?: AppError | null;
  initialCategory?: string;
}) {
  const catalogTemplates = templates;
  const normalizedInitialCategory = initialCategory.trim().toLowerCase() || "all";

  const filterOptions = React.useMemo(() => {
    const ordered: string[] = ["all", ...DEFAULT_CATEGORIES];
    const seen = new Set<string>(ordered);
    for (const template of catalogTemplates) {
      const normalized = template.category.trim().toLowerCase();
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        ordered.push(normalized);
      }
    }
    return ordered;
  }, [catalogTemplates]);

  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState(
    filterOptions.includes(normalizedInitialCategory) ? normalizedInitialCategory : "all",
  );
  const [sizeFilter, setSizeFilter] = React.useState<SizeFilter>("all");
  const [sort, setSort] = React.useState<TemplateSort>("popular");

  const filteredTemplates = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const requiredFormats = SIZE_OPTIONS[sizeFilter].formats;

    const visible = catalogTemplates.filter((template) => {
      const matchesCategory =
        category === "all" || template.category.trim().toLowerCase() === category;
      const matchesSize =
        !requiredFormats ||
        requiredFormats.some((format) => template.formats.includes(format));
      const searchable = [template.title, template.category, template.style, ...template.tags]
        .join(" ")
        .toLowerCase();
      return (
        matchesCategory &&
        matchesSize &&
        (!normalizedQuery || searchable.includes(normalizedQuery))
      );
    });

    return [...visible].sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      if (sort === "newest") {
        return b.version - a.version || a.title.localeCompare(b.title);
      }
      const rankDiff = popularityRank(a.id) - popularityRank(b.id);
      if (rankDiff !== 0) return rankDiff;
      return a.title.localeCompare(b.title);
    });
  }, [category, catalogTemplates, query, sizeFilter, sort]);

  const countLabel = `Showing ${filteredTemplates.length} of ${filteredTemplates.length} ${
    filteredTemplates.length === 1 ? "template" : "templates"
  }`;

  function handleClearFilters() {
    setQuery("");
    setCategory("all");
    setSizeFilter("all");
  }

  if (error) {
    return (
      <div className="mx-auto flex w-full max-w-[1200px] flex-col px-5 pb-16 pt-7 md:px-8 lg:px-10 lg:pt-8">
        <PageHeading />
        <Alert variant="danger" className="mt-8">
          <div className="flex items-start gap-3">
            <CircleAlert className="mt-0.5 size-5 shrink-0" />
            <div>
              <AlertTitle>Templates are unavailable</AlertTitle>
              <AlertDescription>{error.message}</AlertDescription>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => window.location.reload()}
              >
                <RotateCcw />
                Try again
              </Button>
            </div>
          </div>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col px-5 pb-16 pt-7 md:px-8 lg:px-10 lg:pt-8">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-6">
        <PageHeading />
        <div className="group relative w-full shrink-0 md:w-[320px] lg:w-[348px]">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-brand"
            strokeWidth={1.75}
          />
          <Input
            id="template-search"
            aria-label="Search templates"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by keyword, sale, or industry..."
            className="h-11 rounded-[14px] border-border bg-background pl-10 pr-4 text-[16px] md:text-[14px]"
          />
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div
          role="group"
          aria-label="Filter templates by category"
          className="flex items-center gap-2.5 overflow-x-auto pb-1 xl:flex-wrap xl:overflow-visible xl:pb-0"
        >
          {filterOptions.map((value) => {
            const selected = category === value;
            const Icon = getTemplateCategoryIcon(value);
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => setCategory(value)}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[13px] font-medium leading-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                  selected
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background text-foreground hover:bg-surface",
                )}
              >
                <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                <span>{formatCategoryLabel(value)}</span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Select
            value={sizeFilter}
            onValueChange={(value) => setSizeFilter(value as SizeFilter)}
          >
            <SelectTrigger
              aria-label="Filter templates by size"
              className="h-10 w-auto min-w-[118px] gap-2 rounded-full border-border bg-background px-4 text-[13px] font-medium text-foreground"
            >
              <span>Size: {SIZE_OPTIONS[sizeFilter].shortLabel}</span>
            </SelectTrigger>
            <SelectContent align="end">
              {(Object.keys(SIZE_OPTIONS) as SizeFilter[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {SIZE_OPTIONS[key].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={sort}
            onValueChange={(value) => setSort(value as TemplateSort)}
          >
            <SelectTrigger
              aria-label="Sort templates"
              className="h-10 w-auto min-w-[144px] gap-2 rounded-full border-border bg-background px-4 text-[13px] font-medium text-foreground"
            >
              <span>Sort: {SORT_LABELS[sort]}</span>
            </SelectTrigger>
            <SelectContent align="end">
              {(Object.keys(SORT_LABELS) as TemplateSort[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {SORT_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {filteredTemplates.length > 0 ? (
        <>
          <p className="mt-5 text-[13px] font-normal leading-[1.4] text-muted-foreground tabular-nums">
            {countLabel}
          </p>

          <div className="mt-3.5 flex flex-wrap gap-x-5 gap-y-7">
            {filteredTemplates.map((template) => (
              <div
                key={`${template.id}@${template.version}`}
                className="min-w-0 basis-full sm:basis-[calc(50%-0.625rem)] md:basis-[calc(33.3333%-0.8334rem)] lg:basis-[calc(25%-0.9375rem)]"
              >
                <TemplateTile template={template} />
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-center gap-3">
            <p className="text-[12px] font-normal text-muted-foreground tabular-nums">
              {countLabel}
            </p>
          </div>
        </>
      ) : (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[20px] bg-surface px-6 py-16 text-center">
          <h2 className="text-h3 text-foreground">
            No designs match{" "}
            {query.trim()
              ? `“${query.trim()}”`
              : category !== "all"
                ? formatCategoryLabel(category)
                : "your filters"}
          </h2>
          <p className="max-w-sm text-small text-muted-foreground">
            Try another search or show all templates to see the full collection.
          </p>
          <Button type="button" variant="ghost" onClick={handleClearFilters}>
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}

function PageHeading() {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-[30px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px]">
        Templates
      </h1>
      <p className="text-[14px] font-normal leading-[1.45] text-muted-foreground md:text-[15px]">
        Pick a layout and customize it for your business.
      </p>
    </div>
  );
}
