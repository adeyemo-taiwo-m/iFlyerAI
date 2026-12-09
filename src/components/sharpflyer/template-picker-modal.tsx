"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Check, ExternalLink, MoreHorizontal, Plus, Search, X } from "lucide-react";

import { getTemplateCategoryIcon } from "@/components/sharpflyer/template-category-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  const [draftSelection, setDraftSelection] = React.useState<string | null | undefined>(undefined);

  const defaultSelectedId = React.useMemo(
    () => (templates.some((item) => item.id === selectedTemplateId) ? selectedTemplateId : null),
    [selectedTemplateId, templates],
  );
  const draftSelectedId = draftSelection === undefined ? defaultSelectedId : draftSelection;

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setDraftSelection(undefined);
    }
    onOpenChange(nextOpen);
  }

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

  const draftSelectedTemplate = React.useMemo(
    () => templates.find((item) => item.id === draftSelectedId) ?? null,
    [draftSelectedId, templates],
  );

  function handleClearFilters() {
    setQuery("");
    setCategory("all");
  }

  function handleCardClick(template: TemplateSummary) {
    setDraftSelection(draftSelectedId === template.id ? null : template.id);
  }

  function handleConfirmSelection(template?: TemplateSummary | null) {
    const chosen = template ?? draftSelectedTemplate;
    if (!chosen) return;
    onSelectTemplate(chosen);
    handleOpenChange(false);
  }

  function handleCancel() {
    handleOpenChange(false);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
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
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 sm:px-8",
              draftSelectedTemplate ? "pb-24" : "pb-7 sm:pb-8",
            )}
          >
            {filteredTemplates.length > 0 ? (
              <div className="-mx-2 flex flex-wrap gap-y-2">
                {filteredTemplates.map((template) => {
                  const isSelected = template.id === draftSelectedId;
                  const detailHref = `/app/templates/${template.id}`;

                  return (
                    <div
                      key={`${template.id}@${template.version}`}
                      className="min-w-0 basis-1/2 px-1 sm:basis-1/3 lg:basis-1/4"
                    >
                      {/* Concentric chosen-state container: 20px outer = 10px inner + 8px p-2 + 2px border */}
                      <article
                        className={cn(
                          "group flex flex-col gap-2 rounded-[20px] border-[1.5px] p-2 transition-[background-color,border-color,box-shadow] duration-150",
                          isSelected
                            ? "border-brand bg-brand-tint"
                            : "border-transparent bg-transparent hover:bg-surface/50",
                        )}
                      >
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleCardClick(template)}
                          onDoubleClick={() => handleConfirmSelection(template)}
                          className={cn(
                            "relative block aspect-[4/5] w-full overflow-hidden bg-surface outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "rounded-[10px]"
                              : "rounded-[12px] surface-card-interactive",
                          )}
                        >
                          <Image
                            src={template.thumbnailSrc ?? template.imageSrc}
                            alt={`${template.title} preview`}
                            fill
                            sizes="(max-width: 640px) 44vw, (max-width: 1024px) 28vw, 200px"
                            className={cn(
                              "object-cover content-image-edge transition-transform duration-300 ease-out group-hover:scale-[1.02]",
                              template.objectPositionClass ?? "object-center",
                              isSelected ? "rounded-[10px]" : "rounded-[12px]",
                            )}
                          />

                          {isSelected && (
                            <span
                              aria-label="Selected template"
                              className="absolute right-2.5 top-2.5 z-[2] inline-flex size-6 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-1"
                            >
                              <Check
                                className="size-3.5"
                                strokeWidth={2.5}
                                absoluteStrokeWidth
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </button>

                        <div className="flex min-w-0 items-center justify-between gap-1.5 px-1">
                          <button
                            type="button"
                            onClick={() => handleCardClick(template)}
                            className="min-w-0 flex-1 truncate text-left text-[13px] font-medium leading-[1.35] text-foreground outline-none transition-colors hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {template.title}
                          </button>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`More actions for ${template.title}`}
                                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-foreground opacity-75 transition-[background-color,opacity] hover:bg-background/80 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <MoreHorizontal
                                  className="size-4"
                                  strokeWidth={2}
                                  absoluteStrokeWidth
                                />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem
                                onSelect={() => handleConfirmSelection(template)}
                                className="flex items-center gap-2 text-small"
                              >
                                <Plus
                                  className="size-4"
                                  strokeWidth={2}
                                  absoluteStrokeWidth
                                />
                                <span>Use Template</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link
                                  href={detailHref}
                                  className="flex items-center gap-2 text-small"
                                >
                                  <ExternalLink
                                    className="size-4"
                                    strokeWidth={2}
                                    absoluteStrokeWidth
                                  />
                                  <span>Preview design</span>
                                </Link>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </article>
                    </div>
                  );
                })}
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

          {/* Floating Bottom Selection Confirmation Bar */}
          {draftSelectedTemplate && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-6 pb-5 pt-2 sm:px-8 sm:pb-6">
              <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-border/80 bg-background/95 px-4 py-3 shadow-3">
                <div className="flex min-w-0 flex-1 items-center gap-2 text-[14px]">
                  <span className="shrink-0 font-normal text-muted-foreground">
                    Selected :
                  </span>
                  <span className="truncate font-medium text-foreground">
                    {draftSelectedTemplate.title}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleCancel}
                    className="h-9 rounded-full px-4 text-[13px] font-medium"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    onClick={() => handleConfirmSelection()}
                    className="h-9 rounded-full px-5 text-[13px] font-medium"
                  >
                    Use Template
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
