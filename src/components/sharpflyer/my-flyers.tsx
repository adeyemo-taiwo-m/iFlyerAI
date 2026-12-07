"use client";

/* eslint-disable @next/next/no-img-element */

import * as React from "react";
import Link from "next/link";
import { Check, Download, Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { FlyerFormat } from "@/schemas/format";
import type { FlyerListItem } from "@/server/flyers";

type FlyerSort = "newest" | "oldest" | "name";

const SAMPLE_FLYER_IMAGES = [
  { file: "QuickBite.png", label: "Food promotion flyer" },
  { file: "Solar.png", label: "Solar promotion flyer" },
  { file: "Birthday.png", label: "Birthday flyer" },
  { file: "Claning Design.png", label: "Home cleaning flyer" },
  { file: "AI IN Medicine.png", label: "AI in medicine flyer" },
  { file: "Games day.png", label: "Games day flyer" },
  { file: "Programme.png", label: "Programme flyer" },
].map((sample) => ({
  ...sample,
  src: `/flyers-images/${encodeURIComponent(sample.file)}`,
}));

const FORMAT_LABELS: Record<FlyerFormat, string> = {
  ig_post: "Post",
  status: "Status",
  story: "Story",
  fb_post: "Facebook",
  a4: "A4",
};

const FORMAT_ASPECT_RATIOS: Record<FlyerFormat, string> = {
  ig_post: "4:5",
  status: "9:16",
  story: "9:16",
  fb_post: "1.91:1",
  a4: "1:1.414",
};

function getPreviewSource(flyer: FlyerListItem, index: number): { src: string; alt: string } {
  if (flyer.previewUrl) {
    return { src: flyer.previewUrl, alt: `${flyer.title} preview` };
  }

  const sample = SAMPLE_FLYER_IMAGES[index % SAMPLE_FLYER_IMAGES.length]!;
  return { src: sample.src, alt: `${flyer.title} — ${sample.label}` };
}

function formatLabel(format: FlyerFormat): string {
  return `${FORMAT_LABELS[format]} · ${FORMAT_ASPECT_RATIOS[format]}`;
}

export function MyFlyers({ flyers }: { flyers: FlyerListItem[] }) {
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState<FlyerSort>("newest");

  const completedFlyers = React.useMemo(
    () => flyers.filter((flyer) => flyer.status === "exported"),
    [flyers],
  );

  const visibleFlyers = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const next = completedFlyers.filter(
      (flyer) => !normalizedQuery || flyer.title.toLowerCase().includes(normalizedQuery),
    );

    return [...next].sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      const aTime = new Date(a.updated_at).getTime();
      const bTime = new Date(b.updated_at).getTime();
      return sort === "newest" ? bTime - aTime : aTime - bTime;
    });
  }, [completedFlyers, query, sort]);

  return (
    <div className="min-h-full w-full rounded-t-[24px] bg-background px-5 pb-16 pt-8 md:px-8 lg:px-10 lg:pt-9">
      <div className="mx-auto flex w-full max-w-[1100px] flex-col">
        <div className="flex flex-col gap-7 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-h1 text-foreground">My flyers</h1>
            <p className="text-body-lg text-muted-foreground">
              Preview and download the flyers you&apos;ve completed.
            </p>
          </div>
          <Button asChild variant="brand" size="lg" className="shrink-0 self-start px-7">
            <Link href="/app/create">
              <Plus />
              Create new flyer
            </Link>
          </Button>
        </div>

        <div className="mt-14 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="flex items-center gap-3 text-h3 font-semibold text-foreground">
            Completed flyers
            <span className="inline-flex min-w-10 items-center justify-center rounded-full bg-brand-tint px-3 py-1 text-[16px] font-semibold text-brand-text">
              {completedFlyers.length}
            </span>
          </h2>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <div className="group relative min-w-0 flex-1 sm:w-[290px] sm:flex-none">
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
              <SelectTrigger aria-label="Sort flyers" className="h-12 w-full rounded-[14px] text-[16px] sm:w-[160px]">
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

        {visibleFlyers.length > 0 ? (
          <div className="mt-8 overflow-hidden rounded-[20px] border border-border bg-background">
            <div className="hidden grid-cols-[minmax(0,1fr)_150px_160px_250px] items-center gap-6 border-b border-border bg-surface-sunken px-5 py-4 text-[15px] font-semibold text-muted-foreground lg:grid">
              <span>Flyer</span>
              <span>Format</span>
              <span>Status</span>
              <span className="text-right">Actions</span>
            </div>

            <div>
              {visibleFlyers.map((flyer, index) => {
                const preview = getPreviewSource(flyer, index);
                const previewLink = `/app/create/${flyer.id}`;

                return (
                  <React.Fragment key={flyer.id}>
                    <div className="hidden min-h-[104px] grid-cols-[minmax(0,1fr)_150px_160px_250px] items-center gap-6 border-b border-border px-5 py-4 last:border-b-0 lg:grid">
                      <Link href={previewLink} className="flex min-w-0 items-center gap-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <img
                          src={preview.src}
                          alt={preview.alt}
                          loading="lazy"
                          decoding="async"
                          className="h-[68px] w-[54px] shrink-0 rounded-[10px] border border-border object-cover"
                        />
                        <span className="truncate text-[17px] font-semibold text-foreground">{flyer.title}</span>
                      </Link>
                      <span className="text-[16px] text-muted-foreground">{formatLabel(flyer.format)}</span>
                      <span className="inline-flex w-fit items-center gap-2 rounded-full bg-success-tint px-4 py-2 text-[15px] font-semibold text-success-text">
                        <Check className="size-4" strokeWidth={2.5} />
                        Exported
                      </span>
                      <div className="flex items-center justify-end gap-7">
                        <Link href={previewLink} className="text-[16px] font-medium text-brand-text outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                          Preview
                        </Link>
                        {flyer.downloadUrl ? (
                          <Button asChild variant="secondary" size="md" className="h-11 px-5 text-[15px]">
                            <a href={flyer.downloadUrl} download={`${flyer.title}.png`}>
                              <Download className="size-4" />
                              Download
                            </a>
                          </Button>
                        ) : (
                          <Button variant="secondary" size="md" className="h-11 px-5 text-[15px]" disabled>
                            <Download className="size-4" />
                            Download
                          </Button>
                        )}
                      </div>
                    </div>

                    <article className="flex flex-col gap-4 border-b border-border p-4 last:border-b-0 lg:hidden">
                      <Link href={previewLink} className="flex min-w-0 items-center gap-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <img
                          src={preview.src}
                          alt={preview.alt}
                          loading="lazy"
                          decoding="async"
                          className="h-[72px] w-[58px] shrink-0 rounded-[10px] border border-border object-cover"
                        />
                        <span className="min-w-0 truncate text-[16px] font-semibold text-foreground">{flyer.title}</span>
                      </Link>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="text-[14px] text-muted-foreground">{formatLabel(flyer.format)}</span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-success-tint px-3 py-1.5 text-[13px] font-semibold text-success-text">
                            <Check className="size-3.5" strokeWidth={2.5} />
                            Exported
                          </span>
                        </div>
                        <div className="flex items-center gap-4">
                          <Link href={previewLink} className="text-[14px] font-medium text-brand-text">Preview</Link>
                          {flyer.downloadUrl && (
                            <a href={flyer.downloadUrl} download={`${flyer.title}.png`} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-[14px] font-medium text-foreground">
                              <Download className="size-4" />
                              Download
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-8 flex flex-col items-center gap-3 rounded-[20px] bg-surface px-6 py-16 text-center">
            <h2 className="text-h3 text-foreground">
              {completedFlyers.length === 0 ? "No completed flyers yet" : "No flyers match your search"}
            </h2>
            <p className="max-w-sm text-small text-muted-foreground">
              {completedFlyers.length === 0
                ? "Create and export a flyer to see it here."
                : "Try another name or clear the search."}
            </p>
            {completedFlyers.length === 0 ? (
              <Button asChild variant="brand">
                <Link href="/app/create">Create a flyer</Link>
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setQuery("")}>Clear search</Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
