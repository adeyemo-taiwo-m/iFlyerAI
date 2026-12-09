"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ExternalLink,
  ImagePlus,
  LayoutGrid,
  Loader2,
  MoreHorizontal,
  Palette,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  confirmAssetUploadAction,
  requestAssetUploadAction,
  useDesignAction as createDesignAction,
} from "@/app/actions/flyers";
import { FlyerCreationLoading } from "@/components/sharpflyer/flyer-creation-loading";
import { TemplatePickerModal } from "@/components/sharpflyer/template-picker-modal";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  computeTemplateDefinitionHash,
  createUploadedFlyerTemplate,
  getUploadedFlyerTemplateEntry,
  LEGACY_BRAND_SHOWCASE,
  UPLOADED_FLYER_TEMPLATES,
} from "@/lib/uploaded-flyer-catalog";
import { cn } from "@/lib/utils";
import type { FlyerFormat } from "@/schemas/format";
import type { TemplateSummary } from "@/server/templates";

type InspirationCard = {
  title: string;
  image: string;
  alt: string;
  templateId: string;
  objectPositionClass?: string;
};

type PhotoAttachment = {
  id: string;
  src: string;
  alt: string;
  objectPosition?: string;
  file: File;
  assetId?: string;
};

const INSPIRATION_CARDS: InspirationCard[] = [
  {
    title: "Perfume Flyer",
    image: LEGACY_BRAND_SHOWCASE.thumbnailSrc,
    alt: "Perfume promotion flyer inspiration",
    templateId: "uploaded-brand-showcase",
    objectPositionClass: LEGACY_BRAND_SHOWCASE.objectPositionClass,
  },
  {
    title: "Solar Flyer",
    image: getUploadedFlyerTemplateEntry("uploaded-solar-energy")?.thumbnailSrc ?? LEGACY_BRAND_SHOWCASE.thumbnailSrc,
    alt: "Solar promotion flyer inspiration",
    templateId: "uploaded-solar-energy",
    objectPositionClass: getUploadedFlyerTemplateEntry("uploaded-solar-energy")?.objectPositionClass ?? "object-center",
  },
  {
    title: "Dinner Award Flyer",
    image: getUploadedFlyerTemplateEntry("uploaded-dinner-award")?.thumbnailSrc ?? LEGACY_BRAND_SHOWCASE.thumbnailSrc,
    alt: "Dinner and award event flyer inspiration",
    templateId: "uploaded-dinner-award",
    objectPositionClass: getUploadedFlyerTemplateEntry("uploaded-dinner-award")?.objectPositionClass ?? "object-center",
  },
];

const FALLBACK_TEMPLATES: TemplateSummary[] = UPLOADED_FLYER_TEMPLATES.map((entry) => {
  const template = createUploadedFlyerTemplate(entry);
  return {
    id: template.meta.id,
    version: template.meta.version,
    title: template.meta.title,
    category: template.meta.category,
    tags: template.meta.tags,
    style: template.meta.style,
    formats: Object.keys(template.formats) as FlyerFormat[],
    palettes: template.palettes,
    license: template.meta.license,
    definitionHash: computeTemplateDefinitionHash(template, entry.assetPath),
    imageSrc: encodeURI(entry.thumbnailSrc),
    thumbnailSrc: encodeURI(entry.thumbnailSrc),
    previewSrc: encodeURI(entry.previewSrc),
    objectPositionClass: entry.objectPositionClass,
    naturalWidth: entry.naturalWidth,
    naturalHeight: entry.naturalHeight,
  };
});

export function CreateFlyerPage({
  templates,
}: {
  templates?: TemplateSummary[];
}) {
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const inspirationStripRef = React.useRef<HTMLDivElement>(null);
  const catalogTemplates = templates && templates.length > 0 ? templates : FALLBACK_TEMPLATES;
  const [inspirationCards, setInspirationCards] =
    React.useState<InspirationCard[]>(INSPIRATION_CARDS);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState(INSPIRATION_CARDS[0]!.templateId);
  const [templatePickerOpen, setTemplatePickerOpen] = React.useState(false);
  const [description, setDescription] = React.useState("");
  const [applyBrandKit, setApplyBrandKit] = React.useState(true);
  const [photos, setPhotos] = React.useState<PhotoAttachment[]>([]);
  const [photoName, setPhotoName] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [creationLoadingOpen, setCreationLoadingOpen] = React.useState(false);
  const [creationPhase, setCreationPhase] = React.useState<"creating" | "opening">("creating");
  const creationRequestRef = React.useRef(0);
  const [error, setError] = React.useState<string | null>(null);

  function selectCard(card: InspirationCard) {
    setSelectedTemplateId(card.templateId);
  }

  function handleSelectTemplateFromModal(template: TemplateSummary) {
    setSelectedTemplateId(template.id);
    setInspirationCards((current) => {
      const existing = current.find((card) => card.templateId === template.id);
      const nextCard: InspirationCard = existing ?? {
        title: template.title,
        image: template.imageSrc,
        alt: `${template.title} inspiration`,
        templateId: template.id,
      };
      return [nextCard, ...current.filter((card) => card.templateId !== template.id)];
    });
    window.requestAnimationFrame(() => {
      inspirationStripRef.current?.scrollTo({ left: 0, behavior: "smooth" });
    });
    toast.success(`Using "${template.title}" as inspiration`);
  }

  function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Upload a PNG, JPG, or WebP photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Photo is too large. Upload a file up to 10 MB.");
      return;
    }

    setPhotos((current) => {
      if (current.length >= 8) {
        toast.error("You can attach up to 8 photos.");
        return current;
      }
      return [
        ...current,
        {
          id: `uploaded-${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 6)}`,
          src: URL.createObjectURL(file),
          alt: file.name,
          file,
        },
      ];
    });
    setPhotoName(file.name);
  }

  function handleRemovePhoto(photoId: string) {
    setPhotos((current) => {
      const target = current.find((item) => item.id === photoId);
      if (target?.src.startsWith("blob:")) {
        URL.revokeObjectURL(target.src);
      }
      const next = current.filter((item) => item.id !== photoId);
      if (next.length === 0) setPhotoName(null);
      return next;
    });
  }

  const cancelCreation = React.useCallback(() => {
    creationRequestRef.current += 1;
    setCreationLoadingOpen(false);
    setCreationPhase("creating");
    setSubmitting(false);
  }, []);

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!description.trim()) return;

    const requestId = ++creationRequestRef.current;
    setSubmitting(true);
    setError(null);
    setCreationPhase("creating");
    setCreationLoadingOpen(true);

    try {
      const productImageAssetIds: string[] = [];
      for (const photo of photos) {
        if (photo.assetId) {
          productImageAssetIds.push(photo.assetId);
          continue;
        }

        const request = await requestAssetUploadAction({
          kind: "product_image",
          fileName: photo.file.name,
          mimeType: photo.file.type as "image/png" | "image/jpeg" | "image/webp",
          sizeBytes: photo.file.size,
        });
        if (!request.ok) throw new Error(request.error.message);

        const uploadResponse = await fetch(request.value.uploadUrl, {
          method: "PUT",
          body: photo.file,
          headers: { "Content-Type": photo.file.type },
        });
        if (!uploadResponse.ok) throw new Error("Photo upload could not be completed.");

        const confirmed = await confirmAssetUploadAction(request.value.uploadId);
        if (!confirmed.ok) throw new Error(confirmed.error.message);
        const confirmedId = confirmed.value.asset.id;
        productImageAssetIds.push(confirmedId);
        setPhotos((current) =>
          current.map((item) =>
            item.id === photo.id ? { ...item, assetId: confirmedId } : item,
          ),
        );
      }

      const result = await createDesignAction({
        templateId: selectedTemplateId,
        applyBrandKit,
        description,
        productImageAssetIds,
        generateInitialPreview: true,
      });

      if (requestId !== creationRequestRef.current) return;
      if (!result.ok) {
        setCreationLoadingOpen(false);
        setError(result.error.message);
        setSubmitting(false);
        return;
      }

      setCreationPhase("opening");
      router.push(`/app/create/${result.value.draftId}`);
    } catch (caughtError) {
      if (requestId !== creationRequestRef.current) return;
      setCreationLoadingOpen(false);
      setCreationPhase("creating");
      setError(
        caughtError instanceof Error && caughtError.message
          ? caughtError.message
          : "We could not start this flyer. Try again.",
      );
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

          <div
            ref={inspirationStripRef}
            className="mt-2 flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:gap-4"
          >
            {inspirationCards.map((card) => {
              const selected = selectedTemplateId === card.templateId;

              return (
                <article
                  key={card.templateId}
                  className={cn(
                    "group flex shrink-0 flex-col gap-2 text-left transition-[background-color,border-color,box-shadow]",
                    selected
                      ? "w-[196px] rounded-[20px] border-2 border-brand bg-info-tint p-2"
                      : "w-[176px] rounded-[12px] border-2 border-transparent p-0",
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Select ${card.title}`}
                    onClick={() => selectCard(card)}
                    className={cn(
                      "relative block aspect-[4/5] w-full overflow-hidden bg-surface outline-none transition-shadow duration-150 group-hover:shadow-2 focus-visible:ring-2 focus-visible:ring-ring",
                      selected ? "rounded-[10px]" : "rounded-[12px]",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={card.image}
                      alt={card.alt}
                      width={480}
                      height={600}
                      loading="lazy"
                      decoding="async"
                      className={cn(
                        "h-full w-full object-cover content-image-edge",
                        card.objectPositionClass ?? "object-center",
                        selected ? "rounded-[10px]" : "rounded-[12px]",
                        card.templateId === "uploaded-brand-showcase" && "hue-rotate-[100deg] saturate-75",
                      )}
                    />
                    {selected && (
                      <span
                        aria-label="Selected inspiration design"
                        className="absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-1"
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
                  <div className="flex items-center justify-between gap-1.5 px-1 pb-0.5">
                    <button
                      type="button"
                      onClick={() => selectCard(card)}
                      className="min-w-0 flex-1 truncate text-left text-[15px] font-medium text-foreground outline-none transition-colors hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {card.title}
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`More actions for ${card.title}`}
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-foreground opacity-75 transition-[background-color,opacity] hover:bg-background/80 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <MoreHorizontal
                            className="size-4"
                            strokeWidth={2}
                            absoluteStrokeWidth
                          />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem asChild>
                          <Link
                            href={`/app/templates/${card.templateId}`}
                            className="flex items-center gap-2 text-small"
                          >
                            <ExternalLink
                              className="size-4"
                              strokeWidth={2}
                              absoluteStrokeWidth
                            />
                            <span>View design details</span>
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => setTemplatePickerOpen(true)}
                          className="flex items-center gap-2 text-small"
                        >
                          <LayoutGrid
                            className="size-4"
                            strokeWidth={2}
                            absoluteStrokeWidth
                          />
                          <span>Browse all templates</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </article>
              );
            })}

            <button
              type="button"
              onClick={() => setTemplatePickerOpen(true)}
              className="flex h-[262px] w-[132px] shrink-0 flex-col items-center justify-center gap-5 rounded-[12px] border border-dashed border-border-strong bg-info-tint px-0 text-center outline-none transition-colors hover:bg-nav-active focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-10 items-center justify-center rounded-full text-foreground">
                <Plus className="size-8" strokeWidth={1.5} absoluteStrokeWidth />
              </span>
              <span className="whitespace-nowrap text-[16px] text-foreground">More templates</span>
            </button>
          </div>
        </section>

        <section className="mt-2" aria-labelledby="description-heading">
          <h2 id="description-heading" className="text-[18px] font-semibold text-foreground md:text-[20px]">
            2. Describe your flyer
          </h2>
          <div className="mt-2 overflow-hidden rounded-[18px] border border-border-strong bg-background transition-[border-color,box-shadow] duration-150 focus-within:border-[var(--input-border-active)] focus-within:ring-2 focus-within:ring-[var(--color-primary-200)]">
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
            {photos.length > 0 && (
              <div className="mx-4 mb-2 flex flex-wrap gap-2 md:mx-5">
                {photos.map((photo) => (
                  <span
                    key={photo.id}
                    className="group relative size-[60px] shrink-0 overflow-hidden rounded-[10px] border border-border/60 bg-surface-2"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.src}
                      alt={photo.alt}
                      className="h-full w-full object-cover"
                      style={{ objectPosition: photo.objectPosition }}
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${photo.alt}`}
                      onClick={() => handleRemovePhoto(photo.id)}
                      className="absolute right-1 top-1 inline-flex size-5 items-center justify-center rounded-full bg-foreground/80 text-background opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <X className="size-3" strokeWidth={2.2} />
                    </button>
                  </span>
                ))}
              </div>
            )}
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
          <div className="mt-2 flex items-center justify-between gap-5 rounded-[18px] border border-primary-200 bg-info-tint px-5 py-3 md:px-6">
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

      <TemplatePickerModal
        open={templatePickerOpen}
        onOpenChange={setTemplatePickerOpen}
        templates={catalogTemplates}
        selectedTemplateId={selectedTemplateId}
        onSelectTemplate={handleSelectTemplateFromModal}
      />

      <FlyerCreationLoading
        open={creationLoadingOpen}
        onCancel={cancelCreation}
        phase={creationPhase}
        previewDimensions={{ width: 1080, height: 1350 }}
      />
    </div>
  );
}
