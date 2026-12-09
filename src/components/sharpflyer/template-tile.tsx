"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, Plus } from "lucide-react";

import { FlyerCard } from "@/components/sharpflyer/flyer-card";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { TemplateSummary } from "@/server/templates";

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
  const detailHref = `/app/templates/${template.id}`;

  function handleClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (onSelect) {
      event.preventDefault();
      onSelect(template);
    }
  }

  return (
    <FlyerCard
      title={template.title}
      category={template.category}
      href={detailHref}
      imageSrc={template.thumbnailSrc ?? template.imageSrc}
      fit="cover"
      objectPositionClass={template.objectPositionClass ?? "object-center"}
      testId={`template-tile-${template.id}`}
      selected={selected}
      onSelect={onSelect ? handleClick : undefined}
      className={className}
      menuContent={
        <>
          <DropdownMenuItem asChild>
            <Link href={detailHref} className="flex items-center gap-2 text-small">
              <ExternalLink className="size-4" strokeWidth={1.75} />
              <span>Preview design</span>
            </Link>
          </DropdownMenuItem>
          {onSelect ? (
            <DropdownMenuItem
              onSelect={() => onSelect(template)}
              className="flex items-center gap-2 text-small"
            >
              <Plus className="size-4" strokeWidth={2} absoluteStrokeWidth />
              <span>Use this design</span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem asChild>
              <Link href={detailHref} className="flex items-center gap-2 text-small">
                <Plus className="size-4" strokeWidth={2} absoluteStrokeWidth />
                <span>Use this design</span>
              </Link>
            </DropdownMenuItem>
          )}
        </>
      }
    />
  );
}
