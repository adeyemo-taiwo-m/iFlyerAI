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
import { FlyerCreationLoading } from "@/components/sharpflyer/flyer-creation-loading";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type InspirationCard = {
  title: string;
  image: string;
  alt: string;
  templateId: string;
};

type PhotoAttachment = {
  id: string;
  src: string;
  alt: string;
  objectPosition?: string;
};

const INSPIRATION_CARDS: InspirationCard[] = [
  {
    title: "Perfume Flyer",
    image: "/flyers-images/brand-flyer.png",
    alt: "Perfume promotion flyer inspiration",
    templateId: "uploaded-brand-showcase",
  },
  {
    title: "Solar Flyer",
    image: "/flyers-images/Solar Energy.png",
    alt: "Solar promotion flyer inspiration",
    templateId: "uploaded-solar-energy",
  },
  {
    title: "Dinner Award Flyer",
    image: "/flyers-images/Dinner and Award Night Main flyer.png",
    alt: "Dinner and award event flyer inspiration",
    templateId: "uploaded-dinner-award",
  },
];

const INITIAL_DESCRIPTION =
  "30% off weekend skincare sale at Glow Studio, Friday to Sunday. Highlight free delivery on orders over ₦20,000. Give it a warm, sunlit editorial feel with soft cream tones and make the serum bottle the bold centerpiece.";

const INITIAL_PHOTOS: PhotoAttachment[] = [
  {
    id: "perfume-bottle",
    src: "/flyers-images/brand-flyer.png",
    alt: "Perfume bottle product photo",
    objectPosition: "45% 66%",
  },
  {
    id: "perfume-collection",
    src: "/flyers-images/brand-flyer.png",
    alt: "Perfume collection product photo",
    objectPosition: "64% 69%",
  },
  {
    id: "accessories",
    src: "/flyers-images/brand-flyer.png",
    alt: "Accessories product photo",
    objectPosition: "48% 78%",
  },
  {
    id: "watch-and-fragrance",
    src: "/flyers-images/brand-flyer.png",
    alt: "Watch and fragrance product photo",
    objectPosition: "66% 78%",
  },
  {
    id: "sunglasses",
    src: "/flyers-images/brand-flyer.png",
    alt: "Sunglasses product photo",
    objectPosition: "39% 78%",
  },
];

export function CreateFlyerPage() {
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState(INSPIRATION_CARDS[0]!.templateId);
  const [description, setDescription] = React.useState(INITIAL_DESCRIPTION);
  const [applyBrandKit, setApplyBrandKit] = React.useState(true);
  const [photos, setPhotos] = React.useState<PhotoAttachment[]>(INITIAL_PHOTOS);
  const [photoName, setPhotoName] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [creationLoadingOpen, setCreationLoadingOpen] = React.useState(false);
  const creationRequestRef = React.useRef(0);
  const [error, setError] = React.useState<string | null>(null);

  function selectCard(card: InspirationCard) {
    setSelectedTemplateId(card.templateId);
  }

  function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setPhotos((current) => [
      ...current,
      {
        id: `uploaded-${file.name}-${file.lastModified}`,
        src: URL.createObjectURL(file),
        alt: file.name,
      },
    ]);
    setPhotoName(file.name);
    event.target.value = "";
  }

  const cancelCreation = React.useCallback(() => {
    creationRequestRef.current += 1;
    setCreationLoadingOpen(false);
    setSubmitting(false);
  }, []);

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!description.trim()) return;

    const requestId = ++creationRequestRef.current;
    setSubmitting(true);
    setError(null);
    setCreationLoadingOpen(true);

    try {
      const [result] = await Promise.all([
        createDesignAction({
          templateId: selectedTemplateId,
          applyBrandKit,
          description,
        }),
        new Promise((resolve) => window.setTimeout(resolve, 1_100)),
      ]);

      if (requestId !== creationRequestRef.current) return;
      setCreationLoadingOpen(false);
      if (!result.ok) {
        setError(result.error.message);
        setSubmitting(false);
        return;
      }

      router.push(`/app/create/${result.value.draftId}`);
    } catch {
      if (requestId !== creationRequestRef.current) return;
      setCreationLoadingOpen(false);
      setError("We could not start this flyer. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col px-5 pb-16 pt-6 md:px-0 md:pt-6">
      <div className="flex flex-col items-center text-center">
        <Sparkles className="size-12 text-brand" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="mt-6 text-[42px] font-normal leading-[1.12] tracking-[-0.035em] text-foreground md:text-[52px]">
          Create a flyer <span className="text-brand">with AI</span>
        </h1>
        <p className="mt-2 w-[840px] max-w-[calc(100vw-40px)] text-[18px] leading-[1.45] text-muted-foreground md:text-[20px]">
          Pick a template, add your promotion details, and let AI customize it with your brand.
        </p>
      </div>

      <form className="mt-4 flex flex-col" onSubmit={handleGenerate}>
        <section aria-labelledby="inspiration-heading">
          <h2 id="inspiration-heading" className="text-[18px] font-semibold text-foreground md:text-[20px]">
            1. Pick a design for inspiration
          </h2>

          <div className="mt-0 flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:gap-4">
            {INSPIRATION_CARDS.map((card) => {
              const selected = selectedTemplateId === card.templateId;

              return (
                <button
                  key={card.title}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => selectCard(card)}
                  className={cn(
                    "group flex shrink-0 flex-col gap-2 text-left outline-none transition-[background-color,border-color,box-shadow] focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "w-[196px] rounded-[16px] border-2 border-brand bg-info-tint p-2"
                      : "w-[176px] rounded-[12px] border-2 border-transparent p-0",
                  )}
                >
                  <span className="relative block aspect-[4/5] w-full overflow-hidden rounded-[12px] bg-surface transition-shadow duration-150 group-hover:shadow-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={card.image}
                      alt={card.alt}
                      className={cn(
                        "h-full w-full object-cover",
                        card.templateId === "uploaded-brand-showcase" && "hue-rotate-[100deg] saturate-75",
                      )}
                    />
                    {selected && (
                      <span className="absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full bg-brand text-brand-foreground">
                        <span className="text-[14px] leading-none">✓</span>
                      </span>
                    )}
                  </span>
                  <span className="flex items-center justify-between gap-2 px-1 pb-1">
                    <span className="truncate text-[15px] font-medium text-foreground">{card.title}</span>
                    <MoreHorizontal className="size-4 shrink-0 text-foreground" aria-hidden="true" />
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => router.push("/app/templates")}
              className="flex h-[262px] w-[132px] shrink-0 flex-col items-center justify-center gap-5 rounded-[12px] border border-dashed border-border-strong bg-info-tint px-0 text-center outline-none transition-colors hover:bg-nav-active focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-10 items-center justify-center rounded-full text-foreground">
                <Plus className="size-8" strokeWidth={1.5} />
              </span>
              <span className="whitespace-nowrap text-[16px] text-foreground">More templates</span>
            </button>
          </div>
        </section>

        <section className="mt-2" aria-labelledby="description-heading">
          <h2 id="description-heading" className="text-[18px] font-semibold text-foreground md:text-[20px]">
            2. Describe your flyer
          </h2>
          <div className="mt-0 overflow-hidden rounded-[18px] border border-border-strong bg-background transition-[border-color,box-shadow] duration-150 focus-within:border-[var(--input-border-active)] focus-within:ring-2 focus-within:ring-[var(--color-primary-200)]">
            <Textarea
              id="flyer-description"
              value={description}
              onChange={(event) => setDescription(event.target.value.slice(0, 500))}
              maxLength={500}
              rows={4}
              aria-label="Describe your flyer"
              placeholder="e.g., 30% off weekend skincare sale at Glow Studio, Friday to Sunday. Highlight free delivery on orders over ₦20,000."
              className="min-h-[112px] resize-none rounded-none border-0 bg-transparent px-4 py-4 text-[16px] leading-[1.45] placeholder:text-[16px] focus-visible:border-0 focus-visible:ring-0 md:px-5 md:py-5"
            />
            <div className="mx-4 mb-1 flex gap-2 overflow-hidden md:mx-5">
              {photos.map((photo) => (
                <span key={photo.id} className="relative size-[60px] shrink-0 overflow-hidden rounded-[10px] bg-surface-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.src}
                    alt={photo.alt}
                    className="h-full w-full scale-[2.5] object-cover"
                    style={{ objectPosition: photo.objectPosition }}
                  />
                </span>
              ))}
            </div>
            <div className="mx-4 flex items-center justify-between border-t border-border py-3 md:mx-5">
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={handlePhotoChange}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-[10px] px-4"
                >
                  <ImagePlus className="size-5" />
                  {photoName ? "Add another photo" : "Add photo"}
                </Button>
              </div>
              <span className="tabular text-[14px] text-muted-foreground">{description.length} / 500</span>
            </div>
          </div>
        </section>

        <section className="mt-5" aria-labelledby="brand-heading">
          <h2 id="brand-heading" className="text-[18px] font-semibold text-foreground md:text-[20px]">
            3. Brand details
          </h2>
          <div className="mt-0 flex items-center justify-between gap-5 rounded-[18px] border border-primary-200 bg-info-tint px-5 py-3 md:px-6">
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

        {error && (
          <Alert variant="danger" className="mt-6">
            <div>
              <AlertTitle>Could not start the flyer</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </div>
          </Alert>
        )}

        <Button
          type="submit"
          variant="brand"
          size="xl"
          className="mt-8 w-full"
          disabled={submitting || !description.trim()}
        >
          {submitting && <Loader2 className="animate-spin" />}
          {submitting ? "Opening editor…" : "Generate flyer"}
        </Button>
      </form>

      <FlyerCreationLoading
        open={creationLoadingOpen}
        onCancel={cancelCreation}
        previewDimensions={{ width: 1080, height: 1350 }}
      />
    </div>
  );
}
