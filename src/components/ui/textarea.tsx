import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => (
    <textarea
      className={cn(
        "flex min-h-24 w-full resize-y rounded-lg border border-border/75 bg-background px-4 py-3 text-small text-[var(--input-fg)] shadow-none outline-none transition-[background-color,border-color,box-shadow] duration-150 placeholder:text-[var(--input-placeholder-fg)] hover:border-border focus:border-brand focus:bg-[var(--input-bg)] focus:ring-[3px] focus:ring-brand/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:border-[var(--input-border-disabled)] disabled:bg-[var(--input-bg-disabled)] disabled:text-[var(--input-disabled-fg)] disabled:opacity-100 aria-invalid:border-[var(--input-border-error)] aria-invalid:focus:border-[var(--input-border-error)] aria-invalid:focus:ring-danger/15",
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

export { Textarea };
