"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ImagePlus,
  Loader2,
  MoreHorizontal,
  Palette,
  Plus,
  Sparkles,
} from "lucide-react";

import { useDesignAction as createDesignAction } from "@/app/actions/flyers";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { TemplateSummary } from "@/server/templates";
import { cn } from "@/lib/utils";

type InspirationCard = {
  title: string;
  image: string;
  alt: string;
  fallbackTemplateId: string;
};

const INSPIRATION_CARDS: InspirationCard[] = [
  {
    title: "Food App Flyer",
    image: "/flyers-images/QuickBite.png",
    alt: "Food promotion flyer inspiration",
    fallbackTemplateId: "solar-coral-005",
  },
  {
    title: "Solar Flyer",
    image: "/flyers-images/Solar.png",
    alt: "Solar promotion flyer inspiration",
    fallbackTemplateId: "solar-clean-002",
  },
  {
    title: "Dinner Award Flyer",
    image: "/flyers-images/Dinner and Award Night Main flyer.png",
    alt: "Dinner and award event flyer inspiration",
    fallbackTemplateId: "solar-premium-015",
  },
];

export function CreateFlyerPage({
  templates,
  templatesError,
}: {
  templates: TemplateSummary[];
  templatesError: string | null;
}) {
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState(() =>
    resolveTemplateId(INSPIRATION_CARDS[0]!.fallbackTemplateId, templates),
  );
  const [description, setDescription] = React.useState("");
  const [applyBrandKit, setApplyBrandKit] = React.useState(true);
  const [photoName, setPhotoName] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function selectCard(card: InspirationCard) {
    setSelectedTemplateId(resolveTemplateId(card.fallbackTemplateId, templates));
  }

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!description.trim()) return;

    setSubmitting(true);
    setError(null);
    const result = await createDesignAction({
      templateId: selectedTemplateId,
      applyBrandKit,
    });
    if (!result.ok) {
      setError(result.error.message);
      setSubmitting(false);
      return;
    }

    router.push(`/app/create/${result.value.draftId}`);
  }

  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col px-5 pb-16 pt-7 md:px-8 md:pt-10 lg:px-10 lg:pt-12">
      <div className="flex flex-col items-center text-center">
        <Sparkles className="size-12 text-brand" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="mt-6 text-[42px] font-normal leading-[1.12] tracking-[-0.035em] text-foreground md:text-[52px]">
          Create a flyer <span className="text-brand">with AI</span>
        </h1>
        <p className="mt-4 max-w-[760px] text-[18px] leading-[1.45] text-muted-foreground md:text-[20px]">
          Pick a template, add your promotion details, and let AI customize it with your brand.
        </p>
      </div>

      <form className="mt-12 flex flex-col" onSubmit={handleGenerate}>
        <section aria-labelledby="inspiration-heading">
          <h2 id="inspiration-heading" className="text-[18px] font-semibold text-foreground md:text-[20px]">
            1. Pick a design for inspiration
          </h2>

          <div className="mt-4 flex gap-3 overflow-x-auto pb-2 md:gap-4 lg:overflow-visible">
            {INSPIRATION_CARDS.map((card) => {
              const templateId = resolveTemplateId(card.fallbackTemplateId, templates);
              const selected = selectedTemplateId === templateId;

              return (
                <button
                  key={card.title}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => selectCard(card)}
                  className="group flex w-[170px] shrink-0 flex-col gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex-1"
                >
                  <span
                    className={cn(
                      "relative block aspect-[4/5] overflow-hidden rounded-[12px] bg-surface transition-shadow duration-150 group-hover:shadow-2",
                      selected && "ring-[3px] ring-brand ring-offset-2 ring-offset-background",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={card.image}
                      alt={card.alt}
                      className="h-full w-full object-cover"
                    />
                    {selected && (
                      <span className="absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full bg-brand text-brand-foreground">
                        <span className="text-[14px] leading-none">✓</span>
                      </span>
                    )}
                  </span>
                  <span className="flex items-center justify-between gap-2 px-1">
                    <span className="truncate text-[15px] font-medium text-foreground">{card.title}</span>
                    <MoreHorizontal className="size-4 shrink-0 text-foreground" aria-hidden="true" />
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => router.push("/app/templates")}
              className="flex h-[224px] w-[170px] shrink-0 flex-col items-center justify-center gap-5 rounded-[12px] border border-dashed border-border-strong bg-info-tint px-4 text-center outline-none transition-colors hover:bg-nav-active focus-visible:ring-2 focus-visible:ring-ring lg:h-auto lg:min-h-[224px] lg:flex-1"
            >
              <span className="flex size-10 items-center justify-center rounded-full text-foreground">
                <Plus className="size-8" strokeWidth={1.5} />
              </span>
              <span className="text-[16px] text-foreground">More templates</span>
            </button>
          </div>
        </section>

        <section className="mt-9" aria-labelledby="description-heading">
          <h2 id="description-heading" className="text-[18px] font-semibold text-foreground md:text-[20px]">
            2. Describe your flyer
          </h2>
          <div className="mt-4 overflow-hidden rounded-[18px] border border-border-strong bg-background transition-[border-color,box-shadow] duration-150 focus-within:border-[var(--input-border-active)] focus-within:ring-2 focus-within:ring-[var(--color-primary-200)]">
            <Textarea
              id="flyer-description"
              value={description}
              onChange={(event) => setDescription(event.target.value.slice(0, 500))}
              maxLength={500}
              rows={6}
              aria-label="Describe your flyer"
              placeholder="e.g., 30% off weekend skincare sale at Glow Studio, Friday to Sunday. Highlight free delivery on orders over ₦20,000."
              className="min-h-[168px] resize-none rounded-none border-0 bg-transparent px-4 py-4 text-[16px] leading-[1.45] placeholder:text-[16px] focus-visible:border-0 focus-visible:ring-0 md:px-5 md:py-5"
            />
            <div className="mx-4 flex items-center justify-between border-t border-border py-3 md:mx-5">
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => setPhotoName(event.target.files?.[0]?.name ?? null)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-[10px] px-4"
                >
                  <ImagePlus className="size-5" />
                  {photoName ? "Photo added" : "Add photo"}
                </Button>
                {photoName && <span className="ml-3 text-caption text-muted-foreground">{photoName}</span>}
              </div>
              <span className="tabular text-[14px] text-muted-foreground">{description.length} / 500</span>
            </div>
          </div>
        </section>

        <section className="mt-9" aria-labelledby="brand-heading">
          <h2 id="brand-heading" className="text-[18px] font-semibold text-foreground md:text-[20px]">
            3. Brand details
          </h2>
          <div className="mt-4 flex items-center justify-between gap-5 rounded-[18px] border border-primary-200 bg-info-tint px-5 py-5 md:px-6">
            <div className="flex min-w-0 items-center gap-4">
              <Palette className="size-10 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
              <div className="min-w-0">
                <h3 className="text-[17px] font-medium text-foreground">Apply Brand Kit</h3>
                <p className="mt-1 text-[15px] leading-[1.4] text-muted-foreground">
                  Auto-fill your business name, logo, brand colors, and contact info
                </p>
              </div>
            </div>
            <Switch
              checked={applyBrandKit}
              onCheckedChange={setApplyBrandKit}
              aria-label="Apply Brand Kit"
            />
          </div>
        </section>

        {(templatesError || error) && (
          <Alert variant="danger" className="mt-6">
            <div>
              <AlertTitle>{templatesError ? "Templates are unavailable" : "Could not start the flyer"}</AlertTitle>
              <AlertDescription>{templatesError ?? error}</AlertDescription>
            </div>
          </Alert>
        )}

        <Button
          type="submit"
          variant="brand"
          size="xl"
          className="mt-8 w-full"
          disabled={submitting || !description.trim() || Boolean(templatesError)}
        >
          {submitting && <Loader2 className="animate-spin" />}
          {submitting ? "Opening editor…" : "Generate flyer"}
        </Button>
      </form>
    </div>
  );
}

function resolveTemplateId(preferredId: string, templates: TemplateSummary[]): string {
  if (templates.some((template) => template.id === preferredId)) return preferredId;
  return templates[0]?.id ?? preferredId;
}
