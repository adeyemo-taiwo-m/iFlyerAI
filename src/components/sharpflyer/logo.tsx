import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Temporary iFlyerAI logo component built from the construction rules in Design System Section 2.3.
 * TODO(temporary-logo): Replace this temporary text wordmark and SVG symbol with the final commissioned vector asset when ready.
 */
export function IFlyerAILogo({
  className,
  showWordmark = true,
  size = 24,
  variant = "default",
  wordmark = "iflyer",
  wordmarkOnly = false,
}: {
  className?: string;
  showWordmark?: boolean;
  size?: number;
  variant?: "default" | "accent" | "inverse";
  wordmark?: "iflyer";
  wordmarkOnly?: boolean;
}) {
  return (
    <span
      data-temporary-logo="true"
      className={cn("inline-flex items-center gap-2 select-none", className)}
    >
      {!wordmarkOnly && (
        <svg
          width={size}
          height={size}
          viewBox="0 0 1024 1024"
          fill="none"
          aria-hidden="true"
          className={cn(
            "shrink-0",
            variant === "accent"
              ? "text-brand"
              : variant === "inverse"
                ? "text-brand-foreground"
                : "text-foreground",
          )}
        >
          {/* 1024x1024 square: three corners rounded with r=288, top-right corner cut square (r=0) */}
          <path
            d="M 288 0 L 1024 0 L 1024 736 A 288 288 0 0 1 736 1024 L 288 1024 A 288 288 0 0 1 0 736 L 0 288 A 288 288 0 0 1 288 0 Z"
            fill="currentColor"
          />
          <text
            x="512"
            y="710"
            textAnchor="middle"
            fill={
              variant === "accent"
                ? "var(--brand-foreground)"
                : variant === "inverse"
                  ? "var(--brand)"
                  : "var(--background)"
            }
            fontFamily="var(--font-sans), sans-serif"
            fontWeight="700"
            fontSize="560"
          >
            S
          </text>
        </svg>
      )}
      {showWordmark && (
        <span className="inline-flex items-baseline text-[17px] leading-none">
          <span className={cn(
            "font-semibold tracking-normal",
            variant === "inverse"
              ? "text-brand-foreground"
              : wordmark === "iflyer"
                ? "text-brand"
                : "text-foreground",
          )}>
            iFlyerAI
          </span>
        </span>
      )}
    </span>
  );
}
