"use client";

/* eslint-disable @next/next/no-img-element */

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Loader2, MoreHorizontal } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

function normalizeImageSrc(src: string): string {
  if (src.startsWith("/api/") || src.startsWith("blob:") || src.startsWith("data:")) {
    return src;
  }
  try {
    return encodeURI(decodeURI(src));
  } catch {
    return encodeURI(src);
  }
}

export function FlyerCard({
  title,
  category,
  href,
  imageSrc,
  imageAlt,
  sizes = "(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw",
  fit = "cover",
  objectPositionClass = "object-center",
  useNativeImg = false,
  testId,
  role,
  selected = false,
  onSelect,
  overlay,
  menuTriggerBusy = false,
  menuContent,
  className,
}: {
  title: string;
  category?: string;
  href: string;
  imageSrc: string;
  imageAlt?: string;
  sizes?: string;
  fit?: "cover" | "contain";
  objectPositionClass?: string;
  useNativeImg?: boolean;
  testId?: string;
  role?: React.AriaRole;
  selected?: boolean;
  onSelect?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  overlay?: React.ReactNode;
  menuTriggerBusy?: boolean;
  menuContent: React.ReactNode;
  className?: string;
}) {
  const normalizedImageSrc = normalizeImageSrc(imageSrc);
  const displayCategory = category?.trim()
    ? category.trim().charAt(0).toUpperCase() + category.trim().slice(1)
    : null;

  return (
    <article
      role={role}
      className={cn("group flex min-w-0 flex-col gap-2", className)}
    >
      <div
        className={cn(
          "relative aspect-[4/5] w-full overflow-hidden rounded-[16px] bg-surface surface-card-interactive",
          selected && "ring-[3px] ring-brand ring-offset-2 ring-offset-background",
        )}
      >
        <Link
          href={href}
          onClick={onSelect}
          data-testid={testId}
          className="block h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {useNativeImg ? (
            <img
              src={normalizedImageSrc}
              alt={imageAlt ?? `${title} preview`}
              loading="lazy"
              decoding="async"
              className={cn(
                "h-full w-full rounded-[16px] content-image-edge transition-transform duration-300 ease-out group-hover:scale-[1.02]",
                fit === "contain" ? "object-contain" : "object-cover",
                objectPositionClass,
              )}
            />
          ) : (
            <Image
              src={normalizedImageSrc}
              alt={imageAlt ?? `${title} preview`}
              fill
              sizes={sizes}
              className={cn(
                "rounded-[16px] content-image-edge transition-transform duration-300 ease-out group-hover:scale-[1.02]",
                fit === "contain" ? "object-contain" : "object-cover",
                objectPositionClass,
              )}
            />
          )}
        </Link>

        {overlay}

        {selected && (
          <span
            aria-label="Selected design"
            className="absolute right-3 top-3 z-[2] inline-flex size-6 items-center justify-center rounded-full bg-brand text-brand-foreground"
          >
            <span aria-hidden="true" className="text-sm leading-none">
              ✓
            </span>
          </span>
        )}
      </div>

      <div className="flex min-w-0 items-start justify-between gap-2 px-1">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Link
            href={href}
            onClick={onSelect}
            className="truncate text-[14px] font-medium leading-[1.4] text-foreground outline-none transition-colors hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
          >
            {title}
          </Link>
          {displayCategory && (
            <span className="truncate text-[12px] font-normal leading-[1.35] text-muted-foreground">
              {displayCategory}
            </span>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={menuTriggerBusy}
              aria-label={`More actions for ${title}`}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-foreground opacity-70 transition-[background-color,opacity] hover:bg-surface hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
            >
              {menuTriggerBusy ? (
                <Loader2 className="size-4 animate-spin" strokeWidth={2} absoluteStrokeWidth />
              ) : (
                <MoreHorizontal className="size-4" strokeWidth={2} absoluteStrokeWidth />
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {menuContent}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}
