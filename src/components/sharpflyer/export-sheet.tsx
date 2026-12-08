"use client";

/* eslint-disable @next/next/no-img-element */

import * as React from "react";
import {
  ArrowUp,
  Check,
  CircleAlert,
  Coins,
  Download,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { exportFlyerAction } from "@/app/actions/flyers";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, type ButtonProps } from "@/components/ui/button";
import { trackClient } from "@/lib/analytics";
import { createPdfBlobFromImageUrl } from "@/lib/export-pdf";
import { FORMAT_META } from "@/lib/formats";
import { cn } from "@/lib/utils";
import { FORMAT_SIZES, type FlyerFormat } from "@/schemas/format";

type ExportFileFormat = "png" | "jpg" | "pdf";
type ExportStage = "select" | "preparing" | "ready";

type FormatOption = {
  id: ExportFileFormat;
  title: string;
  badge?: string;
  description: string;
  shortSummary: string;
  upperLabel: string;
  backendFileType: "png" | "jpg";
  backendScale: 1 | 2;
};

const EXPORT_FORMAT_OPTIONS: readonly FormatOption[] = [
  {
    id: "png",
    title: "PNG • High quality",
    badge: "Recommended",
    description: "Best for Instagram, WhatsApp & Facebook",
    shortSummary: "PNG (High quality)",
    upperLabel: "PNG",
    backendFileType: "png",
    backendScale: 1,
  },
  {
    id: "jpg",
    title: "JPG • Standard",
    description: "Smaller file size for fast chat & email sharing",
    shortSummary: "JPG (Standard)",
    upperLabel: "JPG",
    backendFileType: "jpg",
    backendScale: 1,
  },
  {
    id: "pdf",
    title: "PDF • Print-ready",
    description: "High-resolution document for commercial printing",
    shortSummary: "PDF (Print-ready)",
    upperLabel: "PDF",
    backendFileType: "jpg",
    backendScale: 2,
  },
] as const;

function buildExportFilename(title: string, ext: ExportFileFormat): string {
  const slug = title
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 64);
  return `${slug || "flyer"}.${ext}`;
}

function formatCredits(count: number): string {
  return `${count} ${count === 1 ? "credit" : "credits"}`;
}

function buildDownloadHref(signedUrl: string, filename: string): string {
  const separator = signedUrl.includes("?") ? "&" : "?";
  return `${signedUrl}${separator}download=1&filename=${encodeURIComponent(filename)}`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy selection copy.
    }
  }

  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function ExportSheet({
  flyerId,
  format,
  correlationId,
  balance,
  disabled,
  onBalanceChange,
  onOpenCredits,
  flyerTitle = "Your flyer",
  versionNumber = 1,
  previewImageUrl = null,
  triggerLabel = "Export flyer",
  triggerIcon,
  triggerClassName = "w-full",
  triggerSize = "lg",
}: {
  flyerId: string;
  format: FlyerFormat;
  correlationId: string;
  balance: number;
  disabled?: boolean;
  onBalanceChange: (balance: number) => void;
  onOpenCredits: () => void;
  flyerTitle?: string;
  versionNumber?: number;
  previewImageUrl?: string | null;
  triggerLabel?: string;
  triggerIcon?: React.ReactNode;
  triggerClassName?: string;
  triggerSize?: ButtonProps["size"];
}) {
  const [open, setOpen] = React.useState(false);
  const [stage, setStage] = React.useState<ExportStage>("select");
  const [selectedFormat, setSelectedFormat] = React.useState<ExportFileFormat>("png");
  const [error, setError] = React.useState<string | null>(null);

  const [progress, setProgress] = React.useState(0);
  const [activeStep, setActiveStep] = React.useState<1 | 2 | 3>(1);

  const [exportedUrl, setExportedUrl] = React.useState<string | null>(null);
  const [balanceAfterExport, setBalanceAfterExport] = React.useState<number | null>(null);
  const [reusedExisting, setReusedExisting] = React.useState(false);
  const [downloadingPdf, setDownloadingPdf] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [shareLinkUrl, setShareLinkUrl] = React.useState<string | null>(null);
  const [shareLinkCopied, setShareLinkCopied] = React.useState(false);

  const runIdRef = React.useRef(0);
  const timersRef = React.useRef<number[]>([]);
  const copyTimerRef = React.useRef<number | undefined>(undefined);
  const shareCopyTimerRef = React.useRef<number | undefined>(undefined);

  const selectedOption =
    EXPORT_FORMAT_OPTIONS.find((item) => item.id === selectedFormat) ?? EXPORT_FORMAT_OPTIONS[0]!;
  const dimensions = FORMAT_SIZES[format];
  const formatMeta = FORMAT_META[format];
  const afterBalance = Math.max(0, balance - 1);
  const exportFilename = buildExportFilename(flyerTitle, selectedFormat);
  const dimensionsText = `${dimensions.width} × ${dimensions.height} px`;
  const displayedPreviewUrl = exportedUrl ?? previewImageUrl;

  const clearScheduledTimers = React.useCallback(() => {
    for (const timer of timersRef.current) {
      window.clearTimeout(timer);
    }
    timersRef.current = [];
    if (copyTimerRef.current !== undefined) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = undefined;
    }
    if (shareCopyTimerRef.current !== undefined) {
      window.clearTimeout(shareCopyTimerRef.current);
      shareCopyTimerRef.current = undefined;
    }
  }, []);

  const schedule = React.useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  React.useEffect(() => {
    return () => {
      clearScheduledTimers();
    };
  }, [clearScheduledTimers]);

  const closeModal = React.useCallback(() => {
    if (stage === "preparing") return;
    runIdRef.current += 1;
    clearScheduledTimers();
    setOpen(false);
    setStage("select");
    setError(null);
    setProgress(0);
    setActiveStep(1);
    setExportedUrl(null);
    setBalanceAfterExport(null);
    setReusedExisting(false);
    setCopiedLink(false);
    setShareLinkUrl(null);
    setShareLinkCopied(false);
  }, [clearScheduledTimers, stage]);

  React.useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && stage !== "preparing") {
        closeModal();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeModal, open, stage]);

  function handleOpenExport() {
    if (balance < 1) {
      onOpenCredits();
      return;
    }
    setError(null);
    setStage("select");
    setOpen(true);
  }

  function handleTopUpCredit() {
    closeModal();
    onOpenCredits();
  }

  async function handleExport() {
    if (stage === "preparing") return;
    setError(null);
    setStage("preparing");
    setActiveStep(1);
    setProgress(25);
    clearScheduledTimers();

    const currentRun = runIdRef.current + 1;
    runIdRef.current = currentRun;
    const startedAt = Date.now();

    schedule(() => {
      if (runIdRef.current !== currentRun) return;
      setActiveStep(2);
      setProgress(68);
    }, 550);

    schedule(() => {
      if (runIdRef.current !== currentRun) return;
      setProgress((current) => (current < 78 ? 78 : current));
    }, 2_000);

    let result: Awaited<ReturnType<typeof exportFlyerAction>>;
    try {
      result = await exportFlyerAction(
        flyerId,
        {
          fileType: selectedOption.backendFileType,
          scale: selectedOption.backendScale,
        },
        correlationId,
      );
    } catch {
      if (runIdRef.current !== currentRun) return;
      clearScheduledTimers();
      setStage("select");
      setProgress(0);
      setError("We could not finish exporting this flyer. Please try again.");
      return;
    }

    if (runIdRef.current !== currentRun) return;

    if (!result.ok) {
      clearScheduledTimers();
      setStage("select");
      setProgress(0);
      setError(result.error.message);
      if (result.error.code === "INSUFFICIENT_CREDITS") {
        setOpen(false);
        onOpenCredits();
      }
      return;
    }

    const elapsed = Date.now() - startedAt;
    const stepTwoWait = Math.max(0, 1_150 - elapsed);

    schedule(() => {
      if (runIdRef.current !== currentRun) return;
      setActiveStep(3);
      setProgress(95);

      schedule(() => {
        if (runIdRef.current !== currentRun) return;
        setProgress(100);

        schedule(() => {
          if (runIdRef.current !== currentRun) return;
          setExportedUrl(result.value.downloadUrl);
          setBalanceAfterExport(result.value.balanceAfter);
          setReusedExisting(result.value.reusedExisting);
          onBalanceChange(result.value.balanceAfter);
          setStage("ready");
          toast.success("Flyer exported");
        }, 220);
      }, 550);
    }, stepTwoWait);
  }

  async function handleDownload() {
    if (!exportedUrl) return;

    if (selectedFormat === "pdf") {
      setDownloadingPdf(true);
      try {
        const pdfBlob = await createPdfBlobFromImageUrl(
          exportedUrl,
          dimensions.width * selectedOption.backendScale,
          dimensions.height * selectedOption.backendScale,
        );
        const blobUrl = URL.createObjectURL(pdfBlob);
        const anchor = document.createElement("a");
        anchor.href = blobUrl;
        anchor.download = exportFilename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2_000);
      } catch {
        toast.error("Could not generate PDF download. Try again.");
      } finally {
        setDownloadingPdf(false);
      }
      return;
    }

    const anchor = document.createElement("a");
    anchor.href = buildDownloadHref(exportedUrl, exportFilename);
    anchor.download = exportFilename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function copyPageShareUrl(pageUrl: string) {
    const copied = await copyTextToClipboard(pageUrl);
    if (!copied) {
      toast.error("Select and copy the page link below.");
      return;
    }
    setShareLinkCopied(true);
    toast.success("Page link copied!");
    trackClient("flyer_shared", { format, method: "page_link" }, correlationId);

    if (shareCopyTimerRef.current !== undefined) {
      window.clearTimeout(shareCopyTimerRef.current);
    }
    shareCopyTimerRef.current = window.setTimeout(() => {
      setShareLinkCopied(false);
      shareCopyTimerRef.current = undefined;
    }, 2_600);
  }

  async function handleShare() {
    const pageUrl = new URL(`/app/create/${flyerId}`, window.location.origin).toString();

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: flyerTitle, url: pageUrl });
        trackClient("flyer_shared", { format, method: "url" }, correlationId);
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") {
          return;
        }
        // Fall through to showing & copying the page link when native share is unavailable.
      }
    }

    setShareLinkUrl(pageUrl);
    await copyPageShareUrl(pageUrl);
  }

  async function handleCopyLink() {
    if (!exportedUrl) return;
    const absoluteUrl = new URL(exportedUrl, window.location.origin).toString();
    const copied = await copyTextToClipboard(absoluteUrl);
    if (!copied) {
      toast.error("Could not copy link. Try downloading directly.");
      return;
    }

    setCopiedLink(true);
    toast.success("Link copied!");
    trackClient("flyer_shared", { format, method: "copy_link" }, correlationId);

    if (copyTimerRef.current !== undefined) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedLink(false);
      copyTimerRef.current = undefined;
    }, 2_600);
  }

  const preparingStatusText =
    selectedFormat === "pdf"
      ? "Rendering print-ready PDF..."
      : "Rendering high-resolution image...";

  const checklistSteps = [
    {
      id: "credit",
      label:
        stage === "ready" && reusedExisting
          ? "Credit verified (free re-download)"
          : "Credit verified (1 credit reserved)",
      status:
        stage === "ready"
          ? ("complete" as const)
          : activeStep > 1
            ? ("complete" as const)
            : ("active" as const),
    },
    {
      id: "render",
      label: `Rendering high-resolution ${selectedOption.upperLabel} (${dimensionsText})`,
      status:
        stage === "ready"
          ? ("complete" as const)
          : activeStep > 2
            ? ("complete" as const)
            : activeStep === 2
              ? ("active" as const)
              : ("pending" as const),
    },
    {
      id: "validate",
      label: "Validating file integrity & download link",
      status:
        stage === "ready"
          ? ("complete" as const)
          : activeStep === 3
            ? progress >= 100
              ? ("complete" as const)
              : ("active" as const)
            : ("pending" as const),
    },
  ];

  const remainingCreditsDisplay = balanceAfterExport ?? afterBalance;
  const isLowRemainingBalance = remainingCreditsDisplay <= 1;
  const isLowSelectRemaining = afterBalance <= 1;

  return (
    <>
      <Button
        type="button"
        variant="brand"
        size={triggerSize}
        className={triggerClassName}
        disabled={disabled}
        onClick={handleOpenExport}
      >
        {triggerIcon}
        {triggerLabel}
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[6px]"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && stage !== "preparing") {
              closeModal();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-modal-title"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-[490px] overflow-y-auto overscroll-contain rounded-[28px] border border-transparent bg-background p-5 text-foreground shadow-4 sm:p-6"
          >
            {stage === "select" && (
              <div className="flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2
                      id="export-modal-title"
                      className="text-[20px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground"
                    >
                      Export flyer
                    </h2>
                    <p className="mt-1 text-[13.5px] leading-[1.4] text-muted-foreground">
                      Choose a file format to download your high-resolution flyer.
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close export modal"
                    onClick={closeModal}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="size-4" strokeWidth={2} absoluteStrokeWidth />
                  </button>
                </div>

                {/* Flyer summary card */}
                <div className="mt-4 flex items-center gap-3.5 rounded-[14px] bg-surface p-3">
                  <div className="flex aspect-[4/5] w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-surface-2">
                    {previewImageUrl ? (
                      <img
                        src={previewImageUrl}
                        alt={flyerTitle}
                        className="size-full object-cover content-image-edge"
                      />
                    ) : (
                      <ImageIcon
                        className="size-4 text-muted-foreground"
                        strokeWidth={1.75}
                        absoluteStrokeWidth
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium leading-[1.3] text-foreground">
                      {flyerTitle}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-[1.35] text-muted-foreground tabular-nums">
                      Version v{versionNumber} • {dimensionsText} ({formatMeta.aspectRatio})
                    </p>
                  </div>
                </div>

                <div className="my-4 h-px bg-border/60" aria-hidden="true" />

                {/* File format selector */}
                <div className="flex flex-col gap-2.5">
                  <span
                    id="export-format-label"
                    className="text-[13px] font-semibold leading-[1.2] text-foreground"
                  >
                    File format
                  </span>
                  <div
                    role="radiogroup"
                    aria-labelledby="export-format-label"
                    className="flex flex-col gap-2"
                  >
                    {EXPORT_FORMAT_OPTIONS.map((option) => {
                      const selected = selectedFormat === option.id;
                      const IconComponent = option.id === "pdf" ? FileText : ImageIcon;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setSelectedFormat(option.id)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-[14px] border px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            selected
                              ? "border-brand bg-brand-tint/60"
                              : "border-border bg-background hover:bg-surface/60",
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                              selected
                                ? "border-brand bg-brand"
                                : "border-[var(--border-strong)] bg-background",
                            )}
                          >
                            {selected && <span className="size-2 rounded-full bg-brand-foreground" />}
                          </span>

                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-[8px] transition-colors",
                              selected
                                ? "bg-brand-tint text-brand"
                                : "bg-surface text-muted-foreground",
                            )}
                          >
                            <IconComponent
                              className="size-4"
                              strokeWidth={1.75}
                              absoluteStrokeWidth
                            />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13.5px] font-semibold leading-[1.3] text-foreground">
                                {option.title}
                              </span>
                              {option.badge && (
                                <span className="inline-flex shrink-0 items-center rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-medium leading-[1.3] text-brand-foreground">
                                  {option.badge}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[12px] leading-[1.35] text-muted-foreground">
                              {option.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Credit breakdown */}
                <div className="mt-4 flex flex-col gap-2 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="text-foreground">Export Cost</span>
                    <span className="text-muted-foreground tabular-nums">1 credit</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-foreground">Available balance</span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatCredits(balance)}
                    </span>
                  </div>
                  <div className="my-0.5 h-px bg-border/60" aria-hidden="true" />
                  <div className="flex items-center justify-between gap-2 font-medium">
                    <span className="text-foreground">Remaining Balance</span>
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "tabular-nums",
                          isLowSelectRemaining ? "text-danger-text" : "text-foreground",
                        )}
                      >
                        {formatCredits(afterBalance)}
                      </span>
                      {isLowSelectRemaining && (
                        <button
                          type="button"
                          onClick={handleTopUpCredit}
                          className="inline-flex items-center gap-1 rounded-md text-[12.5px] font-medium text-brand transition-colors hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <ArrowUp className="size-3.5" strokeWidth={2} absoluteStrokeWidth />
                          Top up credit
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {error && (
                  <Alert variant="danger" className="mt-3.5">
                    <div className="flex items-start gap-2.5">
                      <CircleAlert className="mt-0.5 size-4 shrink-0" />
                      <div>
                        <AlertTitle>Export could not finish</AlertTitle>
                        <AlertDescription>{error}</AlertDescription>
                      </div>
                    </div>
                  </Alert>
                )}

                <div className="mt-4 flex flex-col gap-2">
                  <Button
                    type="button"
                    variant="brand"
                    size="lg"
                    className="h-11 w-full rounded-full text-[14px] font-medium"
                    onClick={handleExport}
                    disabled={balance < 1}
                  >
                    <Download className="size-4" strokeWidth={2} absoluteStrokeWidth />
                    Export flyer
                  </Button>
                  <p className="text-center text-[12px] text-muted-foreground">
                    Free to regenerate
                    <span aria-hidden="true" className="mx-1.5 opacity-60">
                      •
                    </span>
                    1 credit used when exporting
                  </p>
                </div>
              </div>
            )}

            {stage === "preparing" && (
              <div className="flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2
                      id="export-modal-title"
                      className="text-[20px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground"
                    >
                      Preparing your flyer
                    </h2>
                    <p className="mt-1 text-[13px] leading-[1.4] text-muted-foreground">
                      Rendering your high-resolution file and verifying quality.
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-tint px-3 py-1 text-[12px] font-medium text-brand">
                    <Loader2 className="size-3.5 animate-spin" strokeWidth={2} absoluteStrokeWidth />
                    Processing
                  </span>
                </div>

                {/* Preview stage */}
                <div className="mt-4 flex flex-col items-center rounded-[14px] bg-brand-tint px-4 py-3.5">
                  <div className="relative">
                    <div
                      className="h-[160px] max-w-[240px] overflow-hidden rounded-[12px] bg-background shadow-2"
                      style={{ aspectRatio: `${dimensions.width} / ${dimensions.height}` }}
                    >
                      {displayedPreviewUrl ? (
                        <img
                          src={displayedPreviewUrl}
                          alt={flyerTitle}
                          className={cn(
                            "size-full object-cover transition-[opacity,filter] duration-500 content-image-edge",
                            activeStep === 1 && "opacity-75 saturate-[0.8] blur-[1px]",
                            activeStep === 2 && "opacity-85 saturate-[0.9] blur-[0.4px]",
                            activeStep === 3 && "opacity-95 saturate-100 blur-0",
                          )}
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center bg-surface text-muted-foreground">
                          <ImageIcon className="size-8" strokeWidth={1.5} absoluteStrokeWidth />
                        </div>
                      )}
                    </div>
                    <span
                      aria-hidden="true"
                      className="absolute -right-2.5 -top-2.5 flex size-8 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-2 ring-2 ring-background"
                    >
                      <ImageIcon className="size-4" strokeWidth={1.8} absoluteStrokeWidth />
                    </span>
                  </div>

                  <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-[11.5px] text-foreground shadow-1">
                    <ImageIcon
                      className="size-3.5 shrink-0 text-muted-foreground"
                      strokeWidth={1.75}
                      absoluteStrokeWidth
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium">{exportFilename}</span>
                    <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border" />
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {dimensionsText}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-4 flex flex-col gap-1.5" aria-live="polite">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="font-medium text-foreground">{preparingStatusText}</span>
                    <span className="font-medium text-foreground tabular-nums">{progress}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                    className="h-2 w-full overflow-hidden rounded-full bg-brand-tint"
                  >
                    <div
                      className="h-full rounded-full bg-brand transition-[width] duration-500 ease-out"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                    <span>Format: {selectedOption.shortSummary}</span>
                    <span>Usually takes 3–5 seconds</span>
                  </div>
                </div>

                {/* Verification steps */}
                <div className="mt-3.5 rounded-[14px] border border-border bg-background p-1.5">
                  <div className="flex flex-col gap-1">
                    {checklistSteps.map((step) => (
                      <div
                        key={step.id}
                        className={cn(
                          "flex min-h-9 items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-[12.5px] leading-[1.35] transition-colors duration-200",
                          step.status === "active" && "bg-brand-tint font-medium text-foreground",
                          step.status === "complete" && "text-foreground",
                          step.status === "pending" && "text-muted-foreground",
                        )}
                      >
                        <span
                          className="flex size-5 shrink-0 items-center justify-center"
                          aria-hidden="true"
                        >
                          {step.status === "complete" && (
                            <span className="flex size-5 items-center justify-center rounded-full bg-brand text-brand-foreground">
                              <Check className="size-3" strokeWidth={2.5} absoluteStrokeWidth />
                            </span>
                          )}
                          {step.status === "active" && (
                            <Loader2
                              className="size-5 animate-spin text-brand"
                              strokeWidth={2}
                              absoluteStrokeWidth
                            />
                          )}
                          {step.status === "pending" && (
                            <span className="size-5 rounded-full border-[1.5px] border-[var(--border-strong)]" />
                          )}
                        </span>
                        <span>{step.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Credit protection notice */}
                <div className="mt-3.5 flex items-center justify-center gap-2 rounded-full bg-surface px-4 py-2.5 text-center text-[12px] text-muted-foreground">
                  <ShieldCheck
                    className="size-4 shrink-0 text-foreground/70"
                    strokeWidth={1.75}
                    absoluteStrokeWidth
                    aria-hidden="true"
                  />
                  <span>Your credit is only deducted once your file passes validation.</span>
                </div>
              </div>
            )}

            {stage === "ready" && (
              <div className="flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand"
                    >
                      <Check className="size-5" strokeWidth={2.25} absoluteStrokeWidth />
                    </span>
                    <div>
                      <h2
                        id="export-modal-title"
                        className="text-[20px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground"
                      >
                        Your flyer is ready!
                      </h2>
                      <p className="mt-0.5 text-[13px] leading-[1.4] text-muted-foreground">
                        Exported in high resolution and saved to My flyers.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close export modal"
                    onClick={closeModal}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="size-4" strokeWidth={2} absoluteStrokeWidth />
                  </button>
                </div>

                {/* Preview stage */}
                <div className="mt-4 flex flex-col items-center rounded-[14px] bg-brand-tint px-4 py-3.5">
                  <div className="relative">
                    <div
                      className="h-[160px] max-w-[240px] overflow-hidden rounded-[12px] bg-background shadow-2"
                      style={{ aspectRatio: `${dimensions.width} / ${dimensions.height}` }}
                    >
                      {displayedPreviewUrl ? (
                        <img
                          src={displayedPreviewUrl}
                          alt={flyerTitle}
                          className="size-full object-cover content-image-edge"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center bg-surface text-muted-foreground">
                          <ImageIcon className="size-8" strokeWidth={1.5} absoluteStrokeWidth />
                        </div>
                      )}
                    </div>
                    <span
                      aria-hidden="true"
                      className="absolute -right-2.5 -top-2.5 flex size-8 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-2 ring-2 ring-background"
                    >
                      <Check className="size-4" strokeWidth={2.5} absoluteStrokeWidth />
                    </span>
                  </div>

                  <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-[11.5px] text-foreground shadow-1">
                    <ImageIcon
                      className="size-3.5 shrink-0 text-muted-foreground"
                      strokeWidth={1.75}
                      absoluteStrokeWidth
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium">{exportFilename}</span>
                    <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border" />
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {dimensionsText}
                    </span>
                  </div>
                </div>

                {/* Credit deduction summary */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                  <span className="text-muted-foreground">
                    {reusedExisting ? "Free re-download" : "1 credit deducted"}
                  </span>
                  <div className="flex items-center gap-3.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 font-medium tabular-nums",
                        isLowRemainingBalance ? "text-danger-text" : "text-foreground",
                      )}
                    >
                      <Coins
                        className={cn(
                          "size-3.5",
                          isLowRemainingBalance ? "text-danger-text" : "text-muted-foreground",
                        )}
                        strokeWidth={1.75}
                        absoluteStrokeWidth
                        aria-hidden="true"
                      />
                      {formatCredits(remainingCreditsDisplay)} remaining
                    </span>
                    {isLowRemainingBalance && (
                      <button
                        type="button"
                        onClick={handleTopUpCredit}
                        className="inline-flex items-center gap-1 rounded-md font-medium text-brand transition-colors hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ArrowUp className="size-3.5" strokeWidth={2} absoluteStrokeWidth />
                        Top up credit
                      </button>
                    )}
                  </div>
                </div>

                {/* Completed checklist */}
                <div className="mt-2.5 rounded-[14px] border border-border bg-background p-1.5">
                  <div className="flex flex-col gap-1">
                    {checklistSteps.map((step) => (
                      <div
                        key={step.id}
                        className="flex min-h-8 items-center gap-2.5 rounded-[8px] px-2.5 py-1 text-[12.5px] leading-[1.35] text-foreground"
                      >
                        <span
                          aria-hidden="true"
                          className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground"
                        >
                          <Check className="size-3" strokeWidth={2.5} absoluteStrokeWidth />
                        </span>
                        <span>{step.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 flex flex-col gap-2.5">
                  <Button
                    type="button"
                    variant="brand"
                    size="lg"
                    className="h-11 w-full rounded-full text-[14px] font-medium"
                    onClick={handleDownload}
                    disabled={downloadingPdf}
                  >
                    {downloadingPdf ? (
                      <Loader2 className="size-4 animate-spin" strokeWidth={2} absoluteStrokeWidth />
                    ) : (
                      <Download className="size-4" strokeWidth={2} absoluteStrokeWidth />
                    )}
                    {downloadingPdf ? "Preparing PDF..." : "Download flyer"}
                  </Button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleShare}
                      className={cn(
                        "inline-flex h-10 items-center justify-center gap-2 rounded-full border px-4 text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        shareLinkUrl
                          ? "border-brand bg-brand-tint text-brand hover:bg-brand-tint"
                          : "border-border bg-surface/80 text-foreground hover:bg-surface",
                      )}
                    >
                      <Share2 className="size-4" strokeWidth={1.75} absoluteStrokeWidth />
                      Share
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className={cn(
                        "inline-flex h-10 items-center justify-center gap-2 rounded-full border px-4 text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        copiedLink
                          ? "border-brand bg-brand-tint text-brand hover:bg-brand-tint"
                          : "border-border bg-surface/80 text-foreground hover:bg-surface",
                      )}
                    >
                      {copiedLink ? (
                        <Check className="size-4" strokeWidth={2.25} absoluteStrokeWidth />
                      ) : (
                        <Link2 className="size-4" strokeWidth={1.75} absoluteStrokeWidth />
                      )}
                      {copiedLink ? "Link copied!" : "Copy link"}
                    </button>
                  </div>

                  {shareLinkUrl && (
                    <div className="flex items-center gap-2 rounded-[14px] border border-border bg-surface/70 p-1.5 pl-3">
                      <input
                        type="text"
                        readOnly
                        aria-label="Flyer page share link"
                        value={shareLinkUrl}
                        onFocus={(event) => event.currentTarget.select()}
                        className="min-w-0 flex-1 truncate rounded-none border-0 bg-transparent text-[12px] text-foreground outline-none focus:bg-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => void copyPageShareUrl(shareLinkUrl)}
                        className={cn(
                          "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          shareLinkCopied
                            ? "bg-brand text-brand-foreground"
                            : "bg-background text-foreground shadow-1 hover:bg-surface-2",
                        )}
                      >
                        {shareLinkCopied ? (
                          <Check className="size-3.5" strokeWidth={2.25} absoluteStrokeWidth />
                        ) : (
                          <Link2 className="size-3.5" strokeWidth={1.75} absoluteStrokeWidth />
                        )}
                        {shareLinkCopied ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
