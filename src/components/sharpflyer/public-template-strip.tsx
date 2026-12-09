import Link from "next/link";

import { cn } from "@/lib/utils";
import type { TemplateSummary } from "@/server/templates";

export function PublicTemplateStrip({ templates }: { templates: TemplateSummary[] }) {
  return (
    <div className="flex flex-wrap gap-5">
      {templates.slice(0, 4).map((template) => {
        const thumbSrc = template.thumbnailSrc ?? template.imageSrc;
        return (
          <Link
            key={`${template.id}@${template.version}`}
            href="/app/templates"
            className="group flex min-w-0 basis-[calc(50%-0.625rem)] flex-col gap-3 outline-none focus-visible:ring-2 focus-visible:ring-ring md:basis-[calc(25%-0.95rem)]"
          >
            <div className="aspect-[4/5] overflow-hidden rounded-[20px] bg-surface transition-shadow group-hover:shadow-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={encodeURI(thumbSrc)}
                alt={`${template.title} flyer design`}
                width={480}
                height={600}
                loading="lazy"
                decoding="async"
                className={cn(
                  "h-full w-full object-cover",
                  template.objectPositionClass ?? "object-center",
                )}
              />
            </div>
            <span className="text-callout text-foreground">{template.title}</span>
          </Link>
        );
      })}
    </div>
  );
}
