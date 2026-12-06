"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, MoreHorizontal, Plus } from "lucide-react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FORMAT_SIZES, type FlyerFormat } from "@/schemas/format";
import type { TemplateSummary } from "@/server/templates";
import { cn } from "@/lib/utils";

export function TemplateTile({
  template,
  selected = false,
  onSelect,
  className,
}: {
  template: TemplateSummary;
  selected?: boolean;
  onSelect?: (template: TemplateSummary) => void;
  className?: string;
}) {
  const [loaded, setLoaded] = React.useState(false);
  const primaryFormat: FlyerFormat = template.formats.includes("ig_post")
    ? "ig_post"
    : (template.formats[0] ?? "ig_post");
  const dimensions = FORMAT_SIZES[primaryFormat];
  const detailHref = `/app/templates/${template.id}`;

  function handleClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (onSelect) {
      event.preventDefault();
      onSelect(template);
    }
  }

  return (
    <article className={cn("group flex min-w-0 flex-col gap-3", className)}>
      <Link
        href={detailHref}
        onClick={handleClick}
        data-testid={`template-tile-${template.id}`}
        className={cn(
          "relative block aspect-[4/5] overflow-hidden rounded-[20px] border border-border bg-surface outline-none focus-visible:ring-2 focus-visible:ring-ring",
          selected && "ring-[3px] ring-brand ring-offset-2 ring-offset-background",
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] rounded-[20px] opacity-0 shadow-2 transition-opacity duration-150 lg:group-hover:opacity-100"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/templates/${template.id}/preview?format=${primaryFormat}`}
          alt={`${template.title} flyer design preview`}
          width={dimensions.width}
          height={dimensions.height}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={cn(
            "h-full w-full object-cover transition-opacity duration-150",
            loaded ? "opacity-100" : "opacity-0",
          )}
        />
        {selected && (
          <span
            aria-label="Selected design"
            className="absolute right-3 top-3 inline-flex size-6 items-center justify-center rounded-full bg-brand text-brand-foreground"
          >
            <span aria-hidden="true" className="text-sm leading-none">✓</span>
          </span>
        )}
      </Link>

      <div className="flex min-w-0 items-center justify-between gap-3 px-1">
        <Link
          href={detailHref}
          onClick={handleClick}
          className="min-w-0 flex-1 truncate text-[17px] font-medium leading-[1.35] text-foreground outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
        >
          {template.title}
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`More actions for ${template.title}`}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MoreHorizontal className="size-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem asChild>
              <Link href={detailHref} className="flex items-center gap-2 text-small">
                <ExternalLink className="size-4" />
                Preview design
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={detailHref} className="flex items-center gap-2 text-small">
                <Plus className="size-4" />
                Use this design
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}
