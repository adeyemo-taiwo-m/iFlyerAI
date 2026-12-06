"use client";

/* eslint-disable @next/next/no-img-element */

import * as React from "react";
import Link from "next/link";
import { Copy, ExternalLink, Loader2, MoreHorizontal, Plus, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";

import { deleteFlyerAction, duplicateFlyerAction } from "@/app/actions/flyers";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { FlyerListItem } from "@/server/flyers";
import { cn } from "@/lib/utils";

type FlyerFilter = "all" | "exported" | "draft";
type FlyerSort = "newest" | "oldest" | "name";

const SAMPLE_FLYER_IMAGES = [
  { file: "QuickBite.png", label: "Food promotion flyer" },
  { file: "Solar.png", label: "Solar promotion flyer" },
  { file: "Dinner and Award Night Main flyer.png", label: "Dinner and award flyer" },
  { file: "Birthday.png", label: "Birthday flyer" },
  { file: "Claning Design.png", label: "Home cleaning flyer" },
  { file: "AI IN Medicine.png", label: "AI in medicine flyer" },
  { file: "Games day.png", label: "Games day flyer" },
  { file: "Programme.png", label: "Programme flyer" },
].map((sample) => ({
  ...sample,
  src: `/flyers-images/${encodeURIComponent(sample.file)}`,
}));

function countForFilter(flyers: FlyerListItem[], filter: FlyerFilter): number {
  if (filter === "all") return flyers.length;
  if (filter === "exported") return flyers.filter((flyer) => flyer.status === "exported").length;
  return flyers.filter((flyer) => flyer.status === "draft").length;
}

function matchesFilter(flyer: FlyerListItem, filter: FlyerFilter): boolean {
  if (filter === "all") return true;
  return filter === "exported" ? flyer.status === "exported" : flyer.status === "draft";
}

function getPreviewSource(
  flyer: FlyerListItem,
  index: number,
  seenPreviewUrls: Set<string>,
): { src: string; alt: string } {
  if (flyer.previewUrl && !seenPreviewUrls.has(flyer.previewUrl)) {
    seenPreviewUrls.add(flyer.previewUrl);
    return { src: flyer.previewUrl, alt: `${flyer.title} preview` };
  }

  const sample = SAMPLE_FLYER_IMAGES[index % SAMPLE_FLYER_IMAGES.length]!;
  return { src: sample.src, alt: `${flyer.title} — ${sample.label}` };
}

export function MyFlyers({ flyers }: { flyers: FlyerListItem[] }) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<FlyerFilter>("all");
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState<FlyerSort>("newest");
  const [workingId, setWorkingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const visibleFlyers = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const next = flyers
      .filter((flyer) => matchesFilter(flyer, filter))
      .filter((flyer) => !normalizedQuery || flyer.title.toLowerCase().includes(normalizedQuery));

    return [...next].sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      const aTime = new Date(a.updated_at).getTime();
      const bTime = new Date(b.updated_at).getTime();
      return sort === "newest" ? bTime - aTime : aTime - bTime;
    });
  }, [filter, flyers, query, sort]);

  const cardItems = React.useMemo(() => {
    const seenPreviewUrls = new Set<string>();
    return visibleFlyers.map((flyer, index) => ({
      flyer,
      preview: getPreviewSource(flyer, index, seenPreviewUrls),
    }));
  }, [visibleFlyers]);

  async function duplicate(flyerId: string) {
    setError(null);
    setWorkingId(flyerId);
    const result = await duplicateFlyerAction(flyerId);
    setWorkingId(null);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    router.push(`/app/create/${result.value.draftId}`);
  }

  async function remove(flyer: FlyerListItem) {
    if (!window.confirm(`Delete '${flyer.title}'? This removes the flyer and its exports.`)) return;
    setError(null);
    setWorkingId(flyer.id);
    const result = await deleteFlyerAction(flyer.id);
    setWorkingId(null);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    router.refresh();
  }

  if (flyers.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-[720px] flex-col items-center justify-center gap-4 px-5 py-16 text-center md:px-8">
        <h1 className="text-h2 text-foreground">No flyers yet</h1>
        <p className="max-w-sm text-small text-muted-foreground">
          Choose a design from the gallery to create your first promotional flyer.
        </p>
        <Button asChild variant="brand">
          <Link href="/app/create">Choose a design</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col px-5 pb-16 pt-8 md:px-8 md:pt-10 lg:px-10 lg:pt-12">
      <div className="flex flex-col gap-7 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1 text-foreground">My flyers</h1>
          <p className="text-body-lg text-muted-foreground">
            Manage, refine, or re-download your generated flyers anytime.
          </p>
        </div>
        <Button asChild variant="brand" size="lg" className="shrink-0 self-start px-7">
          <Link href="/app/create">
            <Plus />
            Create new flyer
          </Link>
        </Button>
      </div>

      {error && (
        <p role="alert" className="mt-6 rounded-xl bg-danger-tint px-4 py-3 text-small text-danger-text">
          {error}
        </p>
      )}

      <div className="mt-12 flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-background p-1.5">
          {([
            ["all", `All(${countForFilter(flyers, "all")})`],
            ["exported", `Exported(${countForFilter(flyers, "exported")})`],
            ["draft", `Draft(${countForFilter(flyers, "draft")})`],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "h-12 rounded-full px-5 text-[16px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                filter === value
                  ? "bg-foreground text-background shadow-1"
                  : "text-foreground hover:bg-surface",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-col gap-3 sm:flex-row xl:w-auto">
          <div className="group relative min-w-0 flex-1 sm:min-w-[280px] xl:w-[320px] xl:flex-none">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-brand" />
            <Input
              aria-label="Search flyers"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search flyers..."
              className="h-12 rounded-[14px] pl-12 text-[16px]"
            />
          </div>
          <Select value={sort} onValueChange={(value) => setSort(value as FlyerSort)}>
            <SelectTrigger aria-label="Sort flyers" className="h-12 w-full rounded-[14px] text-[16px] sm:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {cardItems.length > 0 ? (
        <div className="mt-12 flex flex-wrap gap-x-6 gap-y-10">
          {cardItems.map(({ flyer, preview }) => {
            const working = workingId === flyer.id;
            return (
              <article
                key={flyer.id}
                className="flex min-w-0 basis-full flex-col gap-3 sm:basis-[calc(50%-0.75rem)] lg:basis-[calc(25%-1.125rem)]"
              >
                <Link
                  href={`/app/create/${flyer.id}`}
                  className="group relative block aspect-[4/5] overflow-hidden rounded-[20px] border border-border bg-surface outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-[1] rounded-[20px] opacity-0 shadow-2 transition-opacity duration-150 lg:group-hover:opacity-100"
                  />
                  <img
                    src={preview.src}
                    alt={preview.alt}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.01]"
                  />
                </Link>

                <div className="flex min-w-0 items-center justify-between gap-3 px-1">
                  <Link
                    href={`/app/create/${flyer.id}`}
                    className="min-w-0 flex-1 truncate text-[17px] font-medium leading-[1.35] text-foreground outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {flyer.title}
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        disabled={working}
                        aria-label={`More actions for ${flyer.title}`}
                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                      >
                        {working ? <Loader2 className="size-4 animate-spin" /> : <MoreHorizontal className="size-5" />}
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem asChild>
                        <Link href={`/app/create/${flyer.id}`} className="flex items-center gap-2 text-small">
                          <ExternalLink className="size-4" />
                          Open in editor
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void duplicate(flyer.id)} className="flex items-center gap-2 text-small">
                        <Copy className="size-4" />
                        Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => void remove(flyer)}
                        className="flex items-center gap-2 text-small text-danger-text focus:bg-danger-tint focus:text-danger-text"
                      >
                        <Trash2 className="size-4" />
                        Delete flyer
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-12 flex flex-col items-center gap-3 rounded-[20px] bg-surface px-6 py-16 text-center">
          <h2 className="text-h3 text-foreground">No flyers match your search</h2>
          <p className="max-w-sm text-small text-muted-foreground">
            Try another name or change the selected status.
          </p>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}
