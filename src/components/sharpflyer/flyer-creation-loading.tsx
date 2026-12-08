"use client";

import * as React from "react";
import { Check, Image as ImageIcon, Info, Loader2, Sparkles } from "lucide-react";

import { FORMAT_SIZES, type FlyerFormat } from "@/schemas/format";
import { cn } from "@/lib/utils";

type FlyerCreationLoadingProps = {
  open: boolean;
  onCancel: () => void;
  phase?: "creating" | "opening";
  brandName?: string | null;
  format?: FlyerFormat;
  previewDimensions?: { width: number; height: number };
};

type CreationStep = {
  label: string;
  status: "complete" | "active" | "pending";
};

const DEFAULT_PREVIEW_DIMENSIONS = { width: 1080, height: 1350 };

function formatDimensions(dimensions: { width: number; height: number }): string {
  return `${dimensions.width} × ${dimensions.height} px`;
}

export function FlyerCreationLoading({
  open,
  onCancel,
  phase = "creating",
  brandName,
  format,
  previewDimensions,
}: FlyerCreationLoadingProps) {
  const [activeStep, setActiveStep] = React.useState(1);
  const opening = phase === "opening";

  React.useEffect(() => {
    if (!open) return;
    if (opening) return;

    const reset = window.setTimeout(() => setActiveStep(1), 0);
    const secondStep = window.setTimeout(() => setActiveStep(2), 850);
    const thirdStep = window.setTimeout(() => setActiveStep(3), 2_200);

    return () => {
      window.clearTimeout(reset);
      window.clearTimeout(secondStep);
      window.clearTimeout(thirdStep);
    };
  }, [open, opening]);

  React.useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onCancel, open]);

  if (!open) return null;

  const dimensions = previewDimensions ?? (format ? FORMAT_SIZES[format] : DEFAULT_PREVIEW_DIMENSIONS);
  const brandLabel = brandName?.trim() ? `${brandName.trim()} ` : "";
  const steps: CreationStep[] = opening
    ? [
        { label: "Analyzing template layout...", status: "complete" },
        { label: `Applying ${brandLabel}Brand Kit...`, status: "complete" },
        { label: "Opening your flyer editor...", status: "active" },
      ]
    : [
        { label: "Analyzing template layout...", status: activeStep > 1 ? "complete" : "active" },
        { label: `Applying ${brandLabel}Brand Kit...`, status: activeStep > 2 ? "complete" : activeStep === 2 ? "active" : "pending" },
        { label: "Generating flyer copy & visuals...", status: activeStep === 3 ? "active" : "pending" },
      ];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 p-4 backdrop-blur-[6px]"
      role="presentation"
    >
      <div
        aria-labelledby="flyer-creation-title"
        aria-modal="true"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-[440px] overflow-y-auto overscroll-contain rounded-[28px] border border-transparent bg-background p-4 text-foreground shadow-4"
        role="dialog"
      >
        <div className="flex flex-col items-center rounded-[12px] bg-brand-tint px-4 py-4">
          <div className="flex aspect-[4/5] w-[68px] items-center justify-center overflow-hidden rounded-[10px] border border-blue-200/80 bg-[linear-gradient(145deg,#9ccaff_0%,#dcecff_64%,#abd4ff_100%)] shadow-[0_6px_16px_rgb(55_119_191/0.14)] dark:border-blue-400/25 dark:bg-[linear-gradient(145deg,#1d4ed8_0%,#1e3a8a_64%,#172554_100%)]">
            <Sparkles
              className="size-8 text-brand motion-safe:animate-pulse dark:text-blue-200"
              strokeWidth={1.6}
              absoluteStrokeWidth
              aria-hidden="true"
            />
          </div>

          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/95 px-3 py-1 text-[12px] font-medium leading-[1.2] text-foreground shadow-1">
            <ImageIcon
              className="size-3.5 shrink-0 text-muted-foreground"
              strokeWidth={1.75}
              absoluteStrokeWidth
              aria-hidden="true"
            />
            <span className="tabular-nums">Draft v1 • {formatDimensions(dimensions)}</span>
          </div>
        </div>

        <div className="mt-4 px-1 text-center">
          <h2
            id="flyer-creation-title"
            className="text-[20px] font-semibold leading-[1.25] tracking-[-0.02em] text-foreground"
          >
            {opening ? "Opening your editor..." : "Creating your flyer..."}
          </h2>
          <p className="mx-auto mt-1 max-w-[360px] text-[13.5px] leading-[1.45] text-muted-foreground">
            {opening
              ? "Your flyer is ready. Taking you to the editor now."
              : "Blending your template style, details, and Brand Kit. Usually takes 5–10 seconds."}
          </p>
        </div>

        <div
          className="mt-4 rounded-[14px] border border-border bg-background p-1.5"
          aria-live="polite"
        >
          <div className="flex flex-col gap-1">
            {steps.map((step) => (
              <div
                key={step.label}
                className={cn(
                  "flex min-h-9 items-center gap-3 rounded-[8px] px-3 py-1.5 text-[13.5px] leading-[1.35] transition-colors duration-200",
                  step.status === "active" && "bg-brand-tint font-medium text-foreground",
                  step.status === "complete" && "text-foreground",
                  step.status === "pending" && "text-muted-foreground",
                )}
              >
                <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden="true">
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
                <span className={cn(step.status === "complete" && "font-medium")}>{step.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-center gap-1.5 rounded-[10px] bg-surface px-3 py-2 text-center text-[12px] leading-[1.35] text-muted-foreground">
            <Info
              className="size-3.5 shrink-0"
              strokeWidth={1.75}
              absoluteStrokeWidth
              aria-hidden="true"
            />
            <span>Generating drafts is free • Credits are only used when you export</span>
          </div>

          {opening ? (
            <button
              type="button"
              disabled
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-brand px-5 text-[14px] font-medium text-brand-foreground opacity-100"
            >
              <Loader2 className="size-4 animate-spin" strokeWidth={2} absoluteStrokeWidth />
              Opening editor...
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-10 w-full items-center justify-center rounded-full border border-[var(--border-strong)] bg-background px-5 text-[14px] font-medium text-foreground transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--button-color-focus)]"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
