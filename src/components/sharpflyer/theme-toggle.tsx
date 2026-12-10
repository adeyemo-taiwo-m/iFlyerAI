"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";

import { useAppShell } from "@/components/sharpflyer/app-shell";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

/**
 * Light / dark mode toggle button designed to sit beside the CreditBadge in the top bar.
 * Uses CSS `dark:` visibility for the Sun/Moon icons to prevent hydration mismatch and flicker.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, toggleTheme } = useAppShell();
  const hydrated = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const isDark = hydrated ? resolvedTheme === "dark" : false;
  const label = hydrated
    ? isDark
      ? "Switch to light mode"
      : "Switch to dark mode"
    : "Toggle light and dark mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={hydrated ? isDark : undefined}
      data-testid="theme-toggle"
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
        className,
      )}
    >
      <Sun
        aria-hidden="true"
        className="hidden size-4 shrink-0 dark:block"
        strokeWidth={1.75}
      />
      <Moon
        aria-hidden="true"
        className="block size-4 shrink-0 dark:hidden"
        strokeWidth={1.75}
      />
    </button>
  );
}
