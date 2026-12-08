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

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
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
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/25 px-4 py-4 backdrop-blur-[7px] sm:px-6"
      role="presentation"
    >
      <div
        aria-labelledby="flyer-creation-title"
        aria-modal="true"
        className="my-auto w-full max-w-[820px] rounded-[28px] bg-background p-5 shadow-[0_24px_80px_rgb(0_0_0/0.22)] sm:p-8 md:p-9"
        role="dialog"
      >
        <div className="rounded-[20px] bg-[#eef6ff] px-4 py-8 sm:px-5 sm:py-9">
          <div className="mx-auto flex aspect-[4/5] w-[min(100%,294px)] items-center justify-center overflow-hidden rounded-[18px] border border-[#b8d5f2] bg-[linear-gradient(145deg,#9ccaff_0%,#dcecff_64%,#abd4ff_100%)] shadow-[0_8px_24px_rgb(55_119_191/0.1)]">
            <Sparkles className="size-20 text-[#2f72ec] drop-shadow-[0_8px_14px_rgb(47_114_236/0.2)] sm:size-24" strokeWidth={1.3} aria-hidden="true" />
          </div>

          <div className="mx-auto mt-4 flex w-fit items-center gap-2 rounded-full border border-[#cfd5dc] bg-background px-4 py-2 text-[14px] text-foreground shadow-[0_2px_8px_rgb(0_0_0/0.04)]">
            <ImageIcon className="size-[18px] text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
            <span>Draft v1 • {formatDimensions(dimensions)}</span>
          </div>
        </div>

        <div className="mt-8 text-center sm:mt-9">
          <h2 id="flyer-creation-title" className="text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-foreground sm:text-[32px]">
            {opening ? "Opening your editor..." : "Creating your flyer..."}
          </h2>
          <p className="mx-auto mt-3 max-w-[560px] text-[16px] leading-[1.5] text-muted-foreground sm:text-[18px]">
            {opening
              ? "Your flyer is ready. Taking you to the editor now."
              : "Blending your template style, details, and Brand Kit. Usually takes 5–10 seconds"}
          </p>
        </div>

        <div className="mt-8 rounded-[20px] border border-border bg-background p-4 sm:mt-9 sm:p-5" aria-live="polite">
          <div className="flex flex-col gap-2">
            {steps.map((step) => (
              <div
                key={step.label}
                className={cn(
                  "flex min-h-12 items-center gap-4 rounded-[16px] px-4 text-[16px] transition-colors duration-300",
                  step.status === "active" && "bg-[#eef6ff] text-foreground",
                  step.status === "complete" ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <span className="flex size-7 shrink-0 items-center justify-center" aria-hidden="true">
                  {step.status === "complete" && (
                    <span className="flex size-7 items-center justify-center rounded-full bg-[#2f72ec] text-white">
                      <Check className="size-4" strokeWidth={2.5} />
                    </span>
                  )}
                  {step.status === "active" && <Loader2 className="size-7 animate-spin text-[#2f72ec]" strokeWidth={1.8} />}
                  {step.status === "pending" && <span className="size-7 rounded-full border-2 border-[#a7adb5]" />}
                </span>
                <span className={cn(step.status === "complete" && "font-medium")}>{step.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-col-reverse gap-4 sm:mt-9 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-h-12 items-center justify-center gap-3 rounded-full bg-surface px-5 py-3 text-center text-[14px] text-muted-foreground sm:justify-start sm:px-6">
            <Info className="size-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span>Generating drafts is free • Credits are only used when you export</span>
          </div>
          {opening ? (
            <button
              type="button"
              disabled
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-brand px-7 text-[16px] font-medium text-brand-foreground opacity-100"
            >
              <Loader2 className="size-4 animate-spin" />
              Opening editor...
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-12 shrink-0 items-center justify-center rounded-full border border-border-strong bg-background px-7 text-[16px] font-medium text-foreground transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--button-color-focus)]"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
