"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Search, X } from "lucide-react";

import { getTemplateCategoryIcon } from "@/components/sharpflyer/template-category-icons";
import { TemplateTile } from "@/components/sharpflyer/template-tile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { TemplateSummary } from "@/server/templates";

const DEFAULT_CATEGORIES = ["sales", "events", "food", "beauty", "business"] as const;

function formatCategoryLabel(value: string): string {
  if (value === "all") return "All templates";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function TemplatePickerModal({
  open,
  onOpenChange,
  templates,
  selectedTemplateId,
  onSelectTemplate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: TemplateSummary[];
  selectedTemplateId: string;
  onSelectTemplate: (template: TemplateSummary) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState("all");

  const categoryOptions = React.useMemo(() => {
    const ordered: string[] = ["all", ...DEFAULT_CATEGORIES];
    const seen = new Set<string>(ordered);
    for (const template of templates) {
      const normalized = template.category.trim().toLowerCase();
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        ordered.push(normalized);
      }
    }
    return ordered;
  }, [templates]);

  const filteredTemplates = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return templates.filter((template) => {
      const matchesCategory =
        category === "all" || template.category.trim().toLowerCase() === category;
      if (!matchesCategory) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        template.title,
        template.category,
        template.style,
        ...template.tags,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [category, query, templates]);

  function handleClearFilters() {
    setQuery("");
    setCategory("all");
  }

  function handleSelect(template: TemplateSummary) {
    onSelectTemplate(template);
    onOpenChange(false);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[88dvh] w-[calc(100%-2rem)] max-w-[960px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[28px] border border-transparent bg-background text-foreground shadow-4 outline-none"
        >
          {/* Fixed Modal Header + Search + Category Filters */}
          <div className="shrink-0 px-6 pb-4 pt-6 sm:px-8 sm:pt-7">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-1">
                <DialogPrimitive.Title className="text-[22px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground sm:text-[24px]">
                  Choose a template
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="text-[14px] font-normal leading-[1.45] text-muted-foreground">
                  Select a design for AI to take creative inspiration from
                </DialogPrimitive.Description>
              </div>

              <DialogPrimitive.Close
                aria-label="Close template picker"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96]"
              >
                <X className="size-4" strokeWidth={2} absoluteStrokeWidth />
              </DialogPrimitive.Close>
            </div>

            {/* Full-width Search Bar */}
            <div className="group relative mt-5">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-brand"
                strokeWidth={1.75}
                absoluteStrokeWidth
                aria-hidden="true"
              />
              <Input
                aria-label="Search templates"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by keyword, sale, or industry..."
                className="h-11 rounded-[12px] border-border bg-background pl-10 pr-10 text-[16px] md:text-[14px]"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3.5" strokeWidth={2} absoluteStrokeWidth />
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div
              role="group"
              aria-label="Filter templates by category"
              className="mt-4 flex items-center gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0"
            >
              {categoryOptions.map((value) => {
                const selected = category === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCategory(value)}
                    className={cn(
                      "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border ps-3.5 pe-4 text-[13px] font-medium leading-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                      selected
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-background text-foreground hover:bg-surface",
                    )}
                  >
                    {React.createElement(getTemplateCategoryIcon(value), {
                      className: "size-4 shrink-0",
                      strokeWidth: 2,
                      absoluteStrokeWidth: true,
                      "aria-hidden": true,
                    })}
                    <span>{formatCategoryLabel(value)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable 4-Column Template Gallery (contained scroll) */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-7 pt-2 sm:px-8 sm:pb-8">
            {filteredTemplates.length > 0 ? (
              <div className="flex flex-wrap gap-x-4 gap-y-5">
                {filteredTemplates.map((template) => (
                  <div
                    key={`${template.id}@${template.version}`}
                    className="min-w-0 basis-[calc(50%-0.5rem)] sm:basis-[calc(33.3333%-0.6667rem)] lg:basis-[calc(25%-0.75rem)]"
                  >
                    <TemplateTile
                      template={template}
                      selected={template.id === selectedTemplateId}
                      onSelect={handleSelect}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 rounded-[20px] bg-surface px-6 py-14 text-center">
                <p className="text-[16px] font-semibold text-foreground">
                  No templates match{" "}
                  {query.trim()
                    ? `“${query.trim()}”`
                    : category !== "all"
                      ? formatCategoryLabel(category)
                      : "your filters"}
                </p>
                <p className="max-w-sm text-[13px] text-muted-foreground">
                  Try another keyword or clear your filters to browse all designs.
                </p>
                <Button type="button" variant="secondary" size="sm" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              </div>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
