"use client";

import * as React from "react";
import { CircleAlert, Plus, RotateCcw, Search } from "lucide-react";
import Link from "next/link";

import { TemplateTile } from "@/components/sharpflyer/template-tile";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AppError } from "@/lib/errors";
import { applyTemplateFlyerPresentation } from "@/lib/template-flyer-previews";
import type { TemplateSummary } from "@/server/templates";
import { cn } from "@/lib/utils";

type TemplateSort = "newest" | "name";

function countForCategory(templates: TemplateSummary[], category: string): number {
  if (category === "all") return templates.length;
  return templates.filter((template) => template.category === category).length;
}

export function TemplateGallerySkeleton() {
  return (
    <div aria-label="Loading templates" className="flex flex-wrap gap-x-6 gap-y-10">
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className="flex min-w-0 basis-full flex-col gap-3 sm:basis-[calc(50%-0.75rem)] lg:basis-[calc(25%-1.125rem)]"
        >
          <div className="aspect-[4/5] animate-pulse rounded-[20px] bg-surface" />
          <div className="h-5 w-3/4 animate-pulse rounded-full bg-surface" />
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
  const catalogTemplates = React.useMemo(
    () => templates.map(applyTemplateFlyerPresentation),
    [templates],
  );
  const categories = React.useMemo(
    () => Array.from(new Set(catalogTemplates.map((template) => template.category))).sort(),
    [catalogTemplates],
  );
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState(initialCategory || "all");
  const [sort, setSort] = React.useState<TemplateSort>("newest");

  const filteredTemplates = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const visible = catalogTemplates.filter((template) => {
      const matchesCategory = category === "all" || template.category === category;
      const searchable = [template.title, template.category, template.style, ...template.tags]
        .join(" ")
        .toLowerCase();
      return matchesCategory && (!normalizedQuery || searchable.includes(normalizedQuery));
    });

    return [...visible].sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      return b.version - a.version || a.title.localeCompare(b.title);
    });
  }, [category, catalogTemplates, query, sort]);

  if (error) {
    return (
      <div className="mx-auto flex w-full max-w-[1200px] flex-col px-5 pb-16 pt-8 md:px-8 md:pt-10 lg:px-10 lg:pt-12">
        <PageHeading />
        <Alert variant="danger" className="mt-10">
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

  const filterOptions = ["all", ...categories];

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col px-5 pb-16 pt-8 md:px-8 md:pt-10 lg:px-10 lg:pt-12">
      <div className="flex flex-col gap-7 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <PageHeading />
        <Button asChild variant="brand" size="lg" className="shrink-0 self-start px-7">
          <Link href="/app/create">
            <Plus />
            Create new flyer
          </Link>
        </Button>
      </div>

      <div className="mt-12 flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="inline-flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-background p-1.5">
          {filterOptions.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={category === value}
              onClick={() => setCategory(value)}
              className={cn(
                "h-12 shrink-0 rounded-full px-5 text-[16px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                category === value
                  ? "bg-foreground text-background shadow-1"
                  : "text-foreground hover:bg-surface",
              )}
            >
              {value === "all" ? "All" : value.charAt(0).toUpperCase() + value.slice(1)}({countForCategory(catalogTemplates, value)})
            </button>
          ))}
        </div>

        <div className="flex w-full flex-col gap-3 sm:flex-row xl:w-auto">
          <div className="group relative min-w-0 flex-1 sm:min-w-[280px] xl:w-[320px] xl:flex-none">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-brand" />
            <Input
              id="template-search"
              aria-label="Search templates"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search templates..."
              className="h-12 rounded-[14px] pl-12 text-[16px]"
            />
          </div>
          <Select value={sort} onValueChange={(value) => setSort(value as TemplateSort)}>
            <SelectTrigger aria-label="Sort templates" className="h-12 w-full rounded-[14px] text-[16px] sm:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filteredTemplates.length > 0 ? (
        <div className="mt-12 flex flex-wrap gap-x-6 gap-y-10">
          {filteredTemplates.map((template) => (
            <div
              key={`${template.id}@${template.version}`}
              className="min-w-0 basis-full sm:basis-[calc(50%-0.75rem)] lg:basis-[calc(25%-1.125rem)]"
            >
              <TemplateTile template={template} />
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-12 flex flex-col items-center gap-3 rounded-[20px] bg-surface px-6 py-16 text-center">
          <h2 className="text-h3 text-foreground">
            No designs match {query.trim() ? `“${query.trim()}”` : "this category"}
          </h2>
          <p className="max-w-sm text-small text-muted-foreground">
            Try another search or show all templates to see the full collection.
          </p>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setQuery("");
              setCategory("all");
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}

function PageHeading() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-h1 text-foreground">Templates</h1>
      <p className="text-body-lg text-muted-foreground">
        Choose a design for your next flyer.
      </p>
    </div>
  );
}
