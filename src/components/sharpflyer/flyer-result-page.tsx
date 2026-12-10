"use client";

/* eslint-disable @next/next/no-img-element */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CircleAlert,
  Download,
  ImagePlus,
  Loader2,
  Minus,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  confirmAssetUploadAction,
  generateFlyerPreviewAction,
  renameFlyerAction,
  requestAssetUploadAction,
  saveDraftAction,
  useDesignAction as createDesignAction,
} from "@/app/actions/flyers";
import { useAppShell } from "@/components/sharpflyer/app-shell";
import { CreditBadge } from "@/components/sharpflyer/credit-badge";
import { ExportSheet } from "@/components/sharpflyer/export-sheet";
import { ThemeToggle } from "@/components/sharpflyer/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  LEGACY_BRAND_SHOWCASE,
  UPLOADED_FLYER_TEMPLATES,
  getUploadedFlyerAsset,
  type UploadedFlyerCatalogEntry,
} from "@/lib/uploaded-flyer-catalog";
import { cn } from "@/lib/utils";
import { FlyerContentSchema, type FlyerContent } from "@/schemas/flyer";
import type { Template } from "@/schemas/template";
import type { AllowedUploadMimeType } from "@/schemas/upload";
import type { BrandProfileRow, FlyerRow } from "@/types/database";
import type { RenderIssue } from "@/types/render";

type FlyerVersionItem = {
  id: string;
  number: number;
  assetId: string | null;
  imageUrl: string;
  promotionText: string;
  content: FlyerContent;
  applyBrandKit: boolean;
};

type ResultPhotoItem = {
  id: string;
  assetId?: string;
  src: string;
  alt: string;
  objectPosition?: string;
  uploading?: boolean;
};

type PendingUpdate = {
  versionNumber: number;
  prompt: string;
};

const QUICK_REFINEMENTS = [
  "Bigger headline",
  "Darker Background",
  "More minimal",
] as const;

const PROMOTION_MAX_LENGTH = 100;
const ZOOM_MIN = 50;
const ZOOM_MAX = 150;
const ZOOM_STEP = 10;
const DEFAULT_CANVAS_WIDTH_PX = 408;

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "GS";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

function buildBrandSwatches(brand: BrandProfileRow | null): string[] {
  const primary = brand?.primary_color?.trim();
  const secondary = brand?.secondary_color?.trim();
  if (primary && secondary) {
    return [
      `color-mix(in srgb, ${primary} 72%, black)`,
      primary,
      secondary,
      `color-mix(in srgb, ${secondary} 45%, white)`,
    ];
  }
  if (primary) {
    return [
      `color-mix(in srgb, ${primary} 70%, black)`,
      primary,
      `color-mix(in srgb, ${primary} 65%, white)`,
      `color-mix(in srgb, ${primary} 35%, white)`,
    ];
  }
  return [
    "var(--brand-swatch-1)",
    "var(--brand-swatch-2)",
    "var(--brand-swatch-3)",
    "var(--brand-swatch-4)",
  ];
}

function deriveHeadlineFromPromotion(promotionText: string, fallback: string): string {
  const cleaned = promotionText.trim();
  if (!cleaned) return fallback;
  const firstClause = cleaned.split(/[.!?\n]/)[0]?.trim() || cleaned;
  return firstClause.slice(0, 120) || fallback;
}

function localStorageKey(flyerId: string): string {
  return `sharpflyer:draft:${flyerId}`;
}

function buildPreviewSignature(content: FlyerContent, promotionText: string, applyBrandKit: boolean): string {
  return JSON.stringify({ content, promotionText, applyBrandKit });
}

export function FlyerResultPage({
  flyer,
  template,
  initialPreviewUrl,
  initialPreviewAssetId = null,
  initialVersions = [],
  brand,
  brandLogoUrl,
  initialProductPhotos,
}: {
  flyer: FlyerRow;
  template: Template;
  initialPreviewUrl: string | null;
  initialPreviewAssetId?: string | null;
  initialVersions?: Array<{
    id: string;
    number: number;
    assetId: string | null;
    imageUrl: string | null;
    content: FlyerContent;
  }>;
  brand: BrandProfileRow | null;
  brandLogoUrl: string | null;
  initialProductPhotos: Array<{ assetId: string; url: string }>;
}) {
  const router = useRouter();
  const {
    creditBalance,
    setCreditBalance,
    autoSaveStatus,
    setAutoSaveStatus,
    creditSheetOpen,
    setCreditSheetOpen,
    openCreditSheet,
  } = useAppShell();

  const templateAsset = getUploadedFlyerAsset(template.meta.id);
  const fallbackImageUrl = templateAsset?.previewSrc ?? LEGACY_BRAND_SHOWCASE.previewSrc;
  const initialCanvasUrl = initialPreviewUrl ?? fallbackImageUrl;
  const initialPromotion = (flyer.content.body ?? flyer.content.offer ?? flyer.content.headline ?? "").slice(
    0,
    PROMOTION_MAX_LENGTH,
  );
  const initialApplyBrandKit = Boolean(brand && flyer.content.businessName === brand.business_name);

  const [title, setTitle] = React.useState(flyer.title);
  const [editingTitle, setEditingTitle] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState(flyer.title);
  const [savingTitle, setSavingTitle] = React.useState(false);

  const [content, setContent] = React.useState<FlyerContent>(flyer.content);
  const [promotionText, setPromotionText] = React.useState(initialPromotion);
  const [aiPrompt, setAiPrompt] = React.useState("");
  const [applyBrandKit, setApplyBrandKit] = React.useState(initialApplyBrandKit);
  const [lastGeneratedSignature, setLastGeneratedSignature] = React.useState(() =>
    buildPreviewSignature(flyer.content, initialPromotion, initialApplyBrandKit),
  );

  const [versions, setVersions] = React.useState<FlyerVersionItem[]>(() => {
    if (initialVersions.length > 0) {
      return initialVersions.map((version) => ({
        id: version.id,
        number: version.number,
        assetId: version.assetId,
        imageUrl: version.imageUrl ?? initialCanvasUrl,
        promotionText: (version.content.body ?? version.content.offer ?? version.content.headline ?? "").slice(
          0,
          PROMOTION_MAX_LENGTH,
        ),
        content: version.content,
        applyBrandKit: Boolean(brand && version.content.businessName === brand.business_name),
      }));
    }
    return [
      {
        id: "v1",
        number: 1,
        assetId: initialPreviewAssetId,
        imageUrl: initialCanvasUrl,
        promotionText: initialPromotion,
        content: flyer.content,
        applyBrandKit: initialApplyBrandKit,
      },
    ];
  });
  const [activeVersionId, setActiveVersionId] = React.useState(() =>
    initialVersions.length > 0 ? initialVersions[initialVersions.length - 1]!.id : "v1",
  );
  const [zoom, setZoom] = React.useState(100);

  const [photos, setPhotos] = React.useState<ResultPhotoItem[]>(() => {
    if (initialProductPhotos.length > 0) {
      return initialProductPhotos.map((item, idx) => ({
        id: item.assetId,
        assetId: item.assetId,
        src: item.url,
        alt: `Product photo ${idx + 1}`,
      }));
    }
    return [];
  });

  const [templateDialogOpen, setTemplateDialogOpen] = React.useState(false);
  const [switchingTemplateId, setSwitchingTemplateId] = React.useState<string | null>(null);
  const [generating, setGenerating] = React.useState(false);
  const [pendingUpdate, setPendingUpdate] = React.useState<PendingUpdate | null>(null);
  const [warnings, setWarnings] = React.useState<RenderIssue[]>([]);
  const [renderIssues, setRenderIssues] = React.useState<RenderIssue[]>([]);
  const [offline, setOffline] = React.useState(
    () => typeof navigator !== "undefined" && !navigator.onLine,
  );

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const titleInputRef = React.useRef<HTMLInputElement>(null);
  const hydratedRef = React.useRef(false);
  const saveTimerRef = React.useRef<number | undefined>(undefined);
  const generationRequestRef = React.useRef(0);
  const reactId = React.useId();
  const correlationId = `ui-${flyer.id}-${reactId.replaceAll(":", "")}`;

  const activeVersion = React.useMemo(
    () => versions.find((item) => item.id === activeVersionId) ?? versions[0]!,
    [activeVersionId, versions],
  );

  const brandName = brand?.business_name?.trim() || content.businessName || "Your business";
  const brandSwatches = React.useMemo(() => (brand ? buildBrandSwatches(brand) : []), [brand]);
  const previewSignature = React.useMemo(
    () => buildPreviewSignature(content, promotionText, applyBrandKit),
    [applyBrandKit, content, promotionText],
  );
  const hasPreviewChanges = previewSignature !== lastGeneratedSignature;
  const hasUploadingPhotos = photos.some((photo) => photo.uploading);
  const blockingIssues = renderIssues.filter((issue) => issue.severity === "error");

  const templateChoices = React.useMemo(() => {
    const entries: UploadedFlyerCatalogEntry[] = [...UPLOADED_FLYER_TEMPLATES];
    if (templateAsset && !entries.some((item) => item.id === templateAsset.id)) {
      entries.unshift(templateAsset);
    }
    return entries;
  }, [templateAsset]);

  React.useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const stored = window.localStorage.getItem(localStorageKey(flyer.id));
    if (stored) {
      try {
        const parsed = FlyerContentSchema.safeParse(JSON.parse(stored));
        if (parsed.success) {
          const restoredData = parsed.data;
          const restoredText = (restoredData.body ?? restoredData.offer ?? restoredData.headline ?? "").slice(
            0,
            PROMOTION_MAX_LENGTH,
          );
          queueMicrotask(() => {
            if (cancelled) return;
            setContent(restoredData);
            setPromotionText(restoredText);
          });
        }
      } catch {
        window.localStorage.removeItem(localStorageKey(flyer.id));
      }
    }
    hydratedRef.current = true;
    return () => {
      cancelled = true;
    };
  }, [flyer.id]);

  React.useEffect(() => {
    if (!hydratedRef.current) return;
    const parsed = FlyerContentSchema.safeParse(content);
    if (!parsed.success) return;

    try {
      window.localStorage.setItem(localStorageKey(flyer.id), JSON.stringify(parsed.data));
    } catch {
      // Ignore storage quota errors.
    }

    if (saveTimerRef.current !== undefined) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      setAutoSaveStatus("saving");
      void saveDraftAction(flyer.id, parsed.data).then((res) => {
        setAutoSaveStatus(res.ok ? "saved" : "idle");
      });
    }, 700);

    return () => {
      if (saveTimerRef.current !== undefined) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [content, flyer.id, setAutoSaveStatus]);

  React.useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTitle]);

  async function commitTitleRename() {
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === title) {
      setTitleDraft(title);
      setEditingTitle(false);
      return;
    }

    setSavingTitle(true);
    const res = await renameFlyerAction(flyer.id, trimmed);
    setSavingTitle(false);
    setEditingTitle(false);

    if (!res.ok) {
      setTitleDraft(title);
      toast.error(res.error.message);
      return;
    }

    setTitle(res.value.title);
    setTitleDraft(res.value.title);
    toast.success("Flyer name updated");
  }

  function handlePromotionChange(nextValue: string) {
    const clipped = nextValue.slice(0, PROMOTION_MAX_LENGTH);
    setPromotionText(clipped);
    setContent((previous) => ({
      ...previous,
      headline: deriveHeadlineFromPromotion(clipped, previous.headline),
      body: clipped || undefined,
      offer: undefined,
    }));
  }

  function handleToggleBrandKit(checked: boolean) {
    setApplyBrandKit(checked);
    if (!brand) return;

    setContent((previous) => {
      if (checked) {
        return {
          ...previous,
          businessName: brand.business_name,
          phone: brand.phone_e164,
          address: brand.address ?? previous.address,
          logoAssetId: brand.logo_asset_id ?? previous.logoAssetId,
        };
      }
      return {
        ...previous,
        logoAssetId: undefined,
      };
    });
  }

  function handleQuickRefinement(chip: string) {
    setAiPrompt((current) => {
      const trimmed = current.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) {
        return trimmed
          .split(/\s*,\s*/)
          .filter((part) => part.toLowerCase() !== chip.toLowerCase())
          .join(", ");
      }
      return `${trimmed}, ${chip}`;
    });
  }

  async function handlePhotoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    const allowed: AllowedUploadMimeType[] = ["image/png", "image/jpeg", "image/webp"];

    for (const file of files) {
      if (!allowed.includes(file.type as AllowedUploadMimeType)) {
        toast.error("Upload a PNG, JPG, or WebP photo.");
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error("Photo is too large. Upload a file up to 10 MB.");
        continue;
      }

      const tempId = `uploading-${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const localUrl = URL.createObjectURL(file);

      setPhotos((previous) => {
        return [
          ...previous,
          { id: tempId, src: localUrl, alt: file.name, uploading: true },
        ];
      });

      try {
        const request = await requestAssetUploadAction({
          kind: "product_image",
          fileName: file.name,
          mimeType: file.type as AllowedUploadMimeType,
          sizeBytes: file.size,
        });
        if (!request.ok) throw new Error(request.error.message);

        const uploadResponse = await fetch(request.value.uploadUrl, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": file.type },
        });
        if (!uploadResponse.ok) {
          throw new Error("Photo upload could not be completed.");
        }

        const confirmed = await confirmAssetUploadAction(request.value.uploadId);
        if (!confirmed.ok) throw new Error(confirmed.error.message);

        const assetId = confirmed.value.asset.id;
        setPhotos((previous) =>
          previous.map((item) =>
            item.id === tempId
              ? {
                  id: assetId,
                  assetId,
                  src: confirmed.value.signedUrl,
                  alt: file.name,
                  uploading: false,
                }
              : item,
          ),
        );
        setContent((previous) => ({
          ...previous,
          productImageAssetIds: Array.from(new Set([...previous.productImageAssetIds, assetId])),
        }));
        URL.revokeObjectURL(localUrl);
      } catch (uploadError) {
        URL.revokeObjectURL(localUrl);
        setPhotos((previous) => previous.filter((item) => item.id !== tempId));
        toast.error(
          uploadError instanceof Error ? uploadError.message : "Could not upload photo.",
        );
      }
    }
  }

  function handleRemovePhoto(photo: ResultPhotoItem) {
    setPhotos((previous) => previous.filter((item) => item.id !== photo.id));
    if (photo.assetId) {
      setContent((previous) => ({
        ...previous,
        productImageAssetIds: previous.productImageAssetIds.filter((id) => id !== photo.assetId),
      }));
    }
  }

  async function handleSwitchTemplate(nextTemplateId: string) {
    if (nextTemplateId === template.meta.id) {
      setTemplateDialogOpen(false);
      return;
    }

    setSwitchingTemplateId(nextTemplateId);
    const created = await createDesignAction({
      templateId: nextTemplateId,
      format: content.format,
      applyBrandKit,
      description: promotionText,
      title,
      productImageAssetIds: content.productImageAssetIds,
      generateInitialPreview: true,
    });
    setSwitchingTemplateId(null);

    if (!created.ok) {
      toast.error(created.error.message);
      return;
    }

    setTemplateDialogOpen(false);
    router.push(`/app/create/${created.value.draftId}`);
  }

  async function handleUpdateFlyer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (generating || offline || hasUploadingPhotos) return;

    const nextContent: FlyerContent = {
      ...content,
      headline: deriveHeadlineFromPromotion(promotionText, content.headline),
      body: promotionText.trim() || undefined,
      offer: undefined,
    };

    const parsed = FlyerContentSchema.safeParse(nextContent);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Check your promotion details and try again.";
      toast.error(message);
      return;
    }

    setGenerating(true);
    const requestId = generationRequestRef.current + 1;
    generationRequestRef.current = requestId;
    setPendingUpdate({
      versionNumber: versions.length + 1,
      prompt: aiPrompt.trim() || "your latest edits",
    });
    setRenderIssues([]);
    setWarnings([]);

    const refinementPrompt = aiPrompt.trim();
    let res: Awaited<ReturnType<typeof generateFlyerPreviewAction>>;
    try {
      res = await generateFlyerPreviewAction(
        flyer.id,
        parsed.data,
        correlationId,
        refinementPrompt ? { refinementPrompt } : undefined,
      );
    } catch {
      if (requestId !== generationRequestRef.current) return;
      setGenerating(false);
      setPendingUpdate(null);
      toast.error("We could not update this flyer. Try again.");
      return;
    }

    if (requestId !== generationRequestRef.current) return;

    if (!res.ok) {
      setGenerating(false);
      setPendingUpdate(null);
      setRenderIssues(res.error.issues ?? []);
      setWarnings(res.error.warnings ?? []);
      toast.error(res.error.message);
      return;
    }

    const previewUrl = res.value.previewUrl;
    const previewAssetId = res.value.previewAssetId;
    const nextWarnings = res.value.warnings;
    const persistedContent = res.value.flyer.content;

    setGenerating(false);
    setPendingUpdate(null);

    const nextVersion: FlyerVersionItem = {
      id: res.value.version.id,
      number: res.value.version.version_number,
      assetId: previewAssetId,
      imageUrl: previewUrl,
      promotionText,
      content: persistedContent,
      applyBrandKit,
    };

    setContent(persistedContent);
    setVersions((previous) => [...previous, nextVersion]);
    setActiveVersionId(nextVersion.id);
    setWarnings(nextWarnings);
    setAiPrompt("");
    setLastGeneratedSignature(buildPreviewSignature(persistedContent, promotionText, applyBrandKit));
    toast.success(`Flyer updated to V${res.value.version.version_number}`);
  }

  function handleCancelGeneration() {
    if (!generating) return;
    generationRequestRef.current += 1;
    setGenerating(false);
    setPendingUpdate(null);
    toast("Flyer update canceled");
  }

  function handleSelectVersion(version: FlyerVersionItem) {
    setActiveVersionId(version.id);
    setContent(version.content);
    setPromotionText(version.promotionText);
    setAiPrompt("");
    setApplyBrandKit(version.applyBrandKit);
    setLastGeneratedSignature(buildPreviewSignature(version.content, version.promotionText, version.applyBrandKit));
    setWarnings([]);
    setRenderIssues([]);
  }

  function adjustZoom(delta: number) {
    setZoom((current) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, current + delta)));
  }

  const scaledWidthPx = Math.round((DEFAULT_CANVAS_WIDTH_PX * zoom) / 100);
  const regenerationNote = (
    <>
      <span>Free to regenerate</span>
      <span aria-hidden="true" className="mx-1.5 opacity-60">
        •
      </span>
      <span>1 credit used when exporting</span>
    </>
  );

  return (
    <div className="flex min-h-dvh w-full flex-col bg-result-canvas">
      {/* Top Result Workspace Bar */}
      <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
          <Link
            href="/app/create"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-surface px-4 text-[14px] font-medium text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-4" strokeWidth={1.8} />
            <span className="hidden sm:inline">Back to create</span>
            <span className="sm:hidden">Back</span>
          </Link>

          <span aria-hidden="true" className="hidden h-5 w-px shrink-0 bg-border sm:block" />

          <div className="flex min-w-0 flex-1 items-center gap-2">
            {editingTitle ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void commitTitleRename();
                }}
                className="flex min-w-0 max-w-[420px] flex-1 items-center gap-2"
              >
                <input
                  ref={titleInputRef}
                  aria-label="Flyer title"
                  value={titleDraft}
                  onChange={(event) => setTitleDraft(event.target.value)}
                  onBlur={() => void commitTitleRename()}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setTitleDraft(title);
                      setEditingTitle(false);
                    }
                  }}
                  maxLength={120}
                  disabled={savingTitle}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-brand bg-background px-2.5 text-[15px] font-semibold text-foreground outline-none ring-2 ring-[var(--color-primary-200)] sm:text-[16px]"
                />
              </form>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(title);
                    setEditingTitle(true);
                  }}
                  className="min-w-0 truncate rounded-md text-left text-[15px] font-semibold text-foreground outline-none transition-colors hover:text-brand focus-visible:ring-2 focus-visible:ring-ring sm:text-[16px]"
                  title="Rename flyer"
                >
                  {title}
                </button>
                <button
                  type="button"
                  aria-label="Rename flyer"
                  onClick={() => {
                    setTitleDraft(title);
                    setEditingTitle(true);
                  }}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Pencil className="size-4" strokeWidth={1.75} />
                </button>
              </>
            )}

            {autoSaveStatus !== "idle" && (
              <span
                data-testid="autosave-indicator"
                aria-live="polite"
                className="hidden shrink-0 text-caption text-muted-foreground xl:inline"
              >
                {autoSaveStatus === "saving" ? "Saving…" : "Saved"}
              </span>
            )}
            {hasPreviewChanges && (
              <span
                data-testid="preview-status"
                aria-live="polite"
                className="hidden shrink-0 text-caption font-medium text-warning-text md:inline"
              >
                Preview not updated
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          <ThemeToggle className="size-10" />
          <CreditBadge
            balance={creditBalance}
            open={creditSheetOpen}
            onOpenChange={setCreditSheetOpen}
            className="h-10 px-3.5 text-[13px] sm:px-4"
          />
          <ExportSheet
            flyerId={flyer.id}
            format={activeVersion.content.format}
            correlationId={correlationId}
            balance={creditBalance}
            disabled={generating || offline || blockingIssues.length > 0}
            onBalanceChange={setCreditBalance}
            onOpenCredits={openCreditSheet}
            flyerTitle={title}
            versionNumber={activeVersion.number}
            previewAssetId={activeVersion.assetId}
            previewImageUrl={activeVersion.imageUrl}
            content={activeVersion.content}
            triggerLabel="Export"
            triggerIcon={<Download className="size-4" strokeWidth={2} />}
            triggerSize="md"
            triggerClassName="h-10 rounded-full px-5 text-[14px] font-medium"
          />
        </div>
      </header>

      {/* Main Split Body */}
      <div className="flex flex-1 flex-col lg:flex-row lg:items-stretch">
        {/* Left Flyer Canvas Stage */}
        <section
          aria-label="Flyer preview canvas"
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-6 px-4 py-7 sm:px-8 lg:px-10 lg:py-8"
        >
          {offline && (
            <Alert variant="warning" className="w-full max-w-[520px]">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 size-5 shrink-0" />
                <div>
                  <AlertTitle>You’re offline</AlertTitle>
                  <AlertDescription>
                    Your edits are saved locally. Reconnect to regenerate or export your flyer.
                  </AlertDescription>
                </div>
              </div>
            </Alert>
          )}

          {warnings.length > 0 && (
            <IssueList variant="warning" title="Review your flyer" issues={warnings} />
          )}

          {renderIssues.length > 0 && (
            <IssueList
              variant="danger"
              title="Fix these details before exporting"
              issues={renderIssues}
            />
          )}

          <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
            <div
              className={cn(
                "flex h-full w-full flex-col items-center justify-center gap-6 transition-[filter,opacity] duration-200 ease-standard",
                generating && "pointer-events-none select-none blur-[6px] opacity-75",
              )}
            >
            <div className="flex w-full flex-1 items-center justify-center overflow-auto py-1">
            <div
              className="relative shrink-0 overflow-hidden rounded-[22px] bg-background shadow-2 ring-1 ring-black/[0.06] transition-[width] duration-200 ease-standard"
              style={{ width: `min(100%, ${scaledWidthPx}px)` }}
            >
              <img
                src={activeVersion.imageUrl}
                alt={`${title} — Version ${activeVersion.number}`}
                className="block h-auto w-full object-contain"
              />

            </div>
          </div>

          {/* Floating Bottom Versions & Zoom Toolbar */}
          <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-4 rounded-[26px] border border-border/70 bg-background/85 px-5 py-3 shadow-1 sm:flex-nowrap sm:gap-5">
            <div className="flex items-center gap-3">
              <span className="text-[14px] font-medium text-foreground">Versions</span>
              <div
                role="group"
                aria-label="Flyer versions"
                className="flex max-w-[220px] items-center gap-2 overflow-x-auto sm:max-w-[320px]"
              >
                {versions.map((version) => {
                  const selected = version.id === activeVersion.id;
                  return (
                    <button
                      key={version.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectVersion(version)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-2 rounded-[10px] px-2 py-1.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "bg-surface-2/90 text-foreground ring-1 ring-border"
                          : "text-muted-foreground hover:bg-surface hover:text-foreground",
                      )}
                    >
                      <span className="h-8 w-7 overflow-hidden rounded-[5px] bg-surface ring-1 ring-black/10">
                        <img
                          src={version.imageUrl}
                          alt={`Version ${version.number} thumbnail`}
                          className="h-full w-full object-cover"
                        />
                      </span>
                      <span>V{version.number}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <span aria-hidden="true" className="hidden h-7 w-px shrink-0 bg-border sm:block" />

            <div
              role="group"
              aria-label="Canvas zoom"
              className="inline-flex items-center gap-2 rounded-full bg-surface px-1.5 py-1.5"
            >
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= ZOOM_MIN}
                onClick={() => adjustZoom(-ZOOM_STEP)}
                className="inline-flex size-8 items-center justify-center rounded-full bg-background text-foreground shadow-1 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
              >
                <Minus className="size-4" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                title="Reset zoom to 100%"
                className="tabular min-w-[48px] rounded-md px-1 text-center text-[14px] font-medium text-foreground transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {zoom}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= ZOOM_MAX}
                onClick={() => adjustZoom(ZOOM_STEP)}
                className="inline-flex size-8 items-center justify-center rounded-full bg-background text-foreground shadow-1 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
              >
                <Plus className="size-4" strokeWidth={1.8} />
              </button>
            </div>
            </div>
            </div>
            {generating && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5">
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="generation-overlay"
                  className="w-full max-w-[544px] rounded-[28px] bg-background px-10 py-7 shadow-3 ring-1 ring-black/[0.04]"
                >
                  <div className="flex items-center gap-5">
                    <Loader2
                      className="size-11 shrink-0 animate-spin text-muted-foreground"
                      strokeWidth={1.6}
                    />
                    <div className="min-w-0">
                      <h2 className="text-[25px] font-semibold leading-[1.2] text-foreground">
                        Uploading to V{pendingUpdate?.versionNumber ?? versions.length + 1}
                      </h2>
                      <p className="mt-2 truncate text-[15px] font-medium text-foreground">
                        Applying:
                        <span className="ml-2 font-normal text-muted-foreground">
                          {pendingUpdate?.prompt ?? "your latest edits"}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Refinement Floating Card */}
        <aside className="w-full shrink-0 px-4 pb-8 sm:px-6 lg:w-[448px] lg:py-6 lg:pl-2 lg:pr-8 xl:w-[472px]">
          <form
            onSubmit={handleUpdateFlyer}
            className="flex flex-col gap-5 rounded-[28px] border border-border/50 bg-background p-6 shadow-1 overscroll-contain lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-112px)] lg:overflow-y-auto"
          >
            {/* Panel Heading */}
            <div>
              <h1 className="text-[22px] font-semibold leading-[1.25] tracking-[-0.015em] text-foreground">
                Refine your flyer
              </h1>
              <p className="mt-1 text-[14px] leading-[1.45] text-muted-foreground">
                Tell the AI what to change, or edit the details below.
              </p>
            </div>

            {/* AI Prompt Input & Quick Suggestion Chips */}
            <div className="flex flex-col gap-2.5">
              <div className="relative">
                <Sparkles
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="ai-refinement-prompt"
                  type="text"
                  aria-label="Tell the AI what to change"
                  value={aiPrompt}
                  onChange={(event) => setAiPrompt(event.target.value)}
                  maxLength={300}
                  placeholder="Describe what you'd like to change next."
                  className="h-11 w-full rounded-[14px] border border-border bg-background pl-10 pr-4 text-[14px] text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-[var(--input-border-active)] focus:ring-2 focus:ring-[var(--color-primary-200)]"
                />
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label="Quick refinement suggestions">
                {QUICK_REFINEMENTS.map((chip) => {
                  const active = aiPrompt.toLowerCase().includes(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleQuickRefinement(chip)}
                      className={cn(
                        "rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "bg-info-tint text-brand ring-1 ring-[var(--color-primary-200)]"
                          : "bg-surface text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                      )}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Template Row */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="h-[62px] w-[52px] shrink-0 overflow-hidden rounded-[10px] border border-border/60 bg-surface">
                  <img
                    src={fallbackImageUrl}
                    alt={`${template.meta.title} thumbnail`}
                    className="h-full w-full object-cover"
                  />
                </div>
                <span className="line-clamp-2 text-[14px] font-medium leading-[1.35] text-foreground">
                  {template.meta.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTemplateDialogOpen(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-brand transition-colors hover:bg-info-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <RefreshCw className="size-4" strokeWidth={1.8} />
                <span>Change</span>
              </button>
            </div>

            {/* Promotion Text */}
            <div className="flex flex-col gap-2">
              <Label htmlFor="promotion-text" className="text-[14px] font-semibold text-foreground">
                Promotion text
              </Label>
              <div className="relative rounded-[14px] border border-border bg-background transition-[border-color,box-shadow] focus-within:border-[var(--input-border-active)] focus-within:ring-2 focus-within:ring-[var(--color-primary-200)]">
                <textarea
                  id="promotion-text"
                  value={promotionText}
                  onChange={(event) => handlePromotionChange(event.target.value)}
                  maxLength={PROMOTION_MAX_LENGTH}
                  rows={3}
                  placeholder="The promotion text on the flyer"
                  className="min-h-[88px] w-full resize-none bg-transparent px-4 pb-7 pt-3 text-[14px] leading-[1.45] text-foreground outline-none placeholder:text-muted-foreground"
                />
                <span className="tabular pointer-events-none absolute bottom-2.5 right-3.5 text-[12px] text-muted-foreground">
                  {promotionText.length}/{PROMOTION_MAX_LENGTH}
                </span>
              </div>
            </div>

            {/* Product Photos */}
            <div className="flex flex-col gap-2.5">
              <span className="text-[14px] font-semibold text-foreground">Photo</span>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5">
                  {photos.length > 0 ? (
                    photos.map((photo) => (
                      <div
                        key={photo.id}
                        className="group relative size-12 shrink-0 overflow-hidden rounded-[10px] border border-border/60 bg-surface-2"
                      >
                        <img
                          src={photo.src}
                          alt={photo.alt}
                          className={cn(
                            "h-full w-full object-cover",
                            photo.uploading && "opacity-50",
                          )}
                          style={
                            photo.objectPosition
                              ? { objectPosition: photo.objectPosition }
                              : undefined
                          }
                        />
                        {photo.uploading ? (
                          <span className="absolute inset-0 flex items-center justify-center bg-background/50">
                            <Loader2 className="size-4 animate-spin text-brand" />
                          </span>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Remove ${photo.alt}`}
                            onClick={() => handleRemovePhoto(photo)}
                            className="absolute right-0.5 top-0.5 inline-flex size-5 items-center justify-center rounded-full bg-foreground/80 text-background opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                          >
                            <X className="size-3" strokeWidth={2.2} />
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="flex min-w-0 items-center gap-2 text-caption text-muted-foreground">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-dashed border-border-strong bg-surface">
                        <ImagePlus className="size-4" aria-hidden="true" />
                      </span>
                      <span className="leading-[1.35]">Add a product photo to personalize this flyer.</span>
                    </div>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="sr-only"
                  onChange={(event) => void handlePhotoUpload(event)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface px-4 text-[14px] font-medium text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="size-4" strokeWidth={1.8} />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {/* Brand Kit Summary & Toggle */}
            <div className="flex flex-col gap-3">
              <span className="text-[14px] font-semibold text-foreground">Brand Kit</span>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/app/brand"
                  className="inline-flex min-w-0 items-center gap-2.5 rounded-[14px] border border-border/60 bg-surface/70 px-3 py-2 transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/60 bg-background text-[11px] font-semibold text-brand">
                    {brandLogoUrl ? (
                      <img
                        src={brandLogoUrl}
                        alt={`${brandName} logo`}
                        className="h-full w-full object-contain p-1"
                      />
                    ) : (
                      getInitials(brandName)
                    )}
                  </span>
                  <span className="truncate text-[14px] font-medium text-foreground">
                    {brandName}
                  </span>
                </Link>

                {brandSwatches.length > 0 && (
                  <div className="flex items-center gap-1.5" aria-label="Brand palette colors">
                    {brandSwatches.map((swatch, index) => (
                      <span
                        key={`${swatch}-${index}`}
                        className="size-[18px] rounded-full ring-1 ring-black/10"
                        style={{ backgroundColor: swatch }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[var(--color-primary-200)] bg-info-tint px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <Palette
                    className="size-6 shrink-0 text-muted-foreground"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium leading-[1.3] text-foreground">
                      {brand ? "Apply Brand Kit" : "Set up a Brand Kit"}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-[1.35] text-muted-foreground">
                      {brand
                        ? "Auto-fill your business name, logo, brand colors, and contact info"
                        : "Save your logo and contact details once, then reuse them on every flyer."}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={Boolean(brand && applyBrandKit)}
                  onCheckedChange={handleToggleBrandKit}
                  aria-label={brand ? "Use saved Brand Kit" : "Set up a Brand Kit"}
                  disabled={!brand}
                />
              </div>
            </div>

            {/* Submit CTA & Credit Notice */}
            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                type="submit"
                variant="brand"
                size="lg"
                className="h-12 w-full rounded-full text-[15px] font-medium"
                disabled={offline || hasUploadingPhotos}
                aria-describedby="update-flyer-hint"
              >
                {generating ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" strokeWidth={1.8} />
                )}
                <span>
                  {generating
                    ? "Updating flyer…"
                    : offline
                      ? "Reconnect to update"
                      : hasUploadingPhotos
                        ? "Finish photo upload"
                        : "Update flyer"}
                </span>
              </Button>
              {generating && (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="h-12 w-full rounded-full text-[15px] font-medium"
                  onClick={handleCancelGeneration}
                >
                  Cancel
                </Button>
              )}
              <p id="update-flyer-hint" className="text-center text-[12px] text-muted-foreground">
                {offline
                  ? "Reconnect to regenerate or export your flyer."
                  : hasUploadingPhotos
                    ? "Wait for the photo upload to finish before updating."
                    : regenerationNote}
              </p>
            </div>
          </form>
        </aside>
      </div>

      {/* Template Switcher Modal */}
      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="max-h-[85dvh] max-w-[680px] overflow-y-auto overscroll-contain p-6">
          <DialogHeader>
            <DialogTitle>Choose a template</DialogTitle>
            <DialogDescription>
              Switch to another design while keeping your promotion text and Brand Kit settings.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 flex flex-wrap gap-3">
            {templateChoices.map((entry) => {
              const selected = entry.id === template.meta.id;
              const switching = switchingTemplateId === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  disabled={Boolean(switchingTemplateId)}
                  onClick={() => void handleSwitchTemplate(entry.id)}
                  className={cn(
                    "group flex min-w-0 basis-[calc(50%-0.375rem)] flex-col gap-2 rounded-[14px] border p-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:basis-[calc(33.333%-0.5rem)]",
                    selected
                      ? "border-brand bg-info-tint"
                      : "border-border bg-background hover:bg-surface",
                  )}
                >
                  <span className="relative block aspect-[4/5] w-full overflow-hidden rounded-[10px] bg-surface">
                    <img
                      src={entry.thumbnailSrc}
                      alt={entry.alt}
                      width={480}
                      height={600}
                      loading="lazy"
                      decoding="async"
                      className={cn(
                        "h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.02]",
                        entry.objectPositionClass,
                      )}
                    />
                    {selected && (
                      <span className="absolute right-2 top-2 inline-flex size-6 items-center justify-center rounded-full bg-brand text-brand-foreground">
                        <Check className="size-3.5" strokeWidth={2.5} />
                      </span>
                    )}
                    {switching && (
                      <span className="absolute inset-0 flex items-center justify-center bg-background/70">
                        <Loader2 className="size-5 animate-spin text-brand" />
                      </span>
                    )}
                  </span>
                  <span className="truncate px-1 text-[13px] font-medium text-foreground">
                    {entry.title}
                  </span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function IssueList({
  variant,
  title,
  issues,
}: {
  variant: "warning" | "danger";
  title: string;
  issues: RenderIssue[];
}) {
  return (
    <Alert variant={variant} className="w-full max-w-[520px]">
      <div className="flex items-start gap-3">
        {variant === "danger" ? (
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
        ) : (
          <AlertCircle className="mt-0.5 size-5 shrink-0" />
        )}
        <div className="min-w-0">
          <AlertTitle>{title}</AlertTitle>
          <AlertDescription>
            <ul className="flex list-disc flex-col gap-1 pl-4">
              {issues.map((issue, index) => (
                <li key={`${issue.code}-${issue.field ?? index}`}>{issue.message}</li>
              ))}
            </ul>
          </AlertDescription>
        </div>
      </div>
    </Alert>
  );
}
