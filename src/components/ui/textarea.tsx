import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => (
    <textarea
      className={cn(
        "flex min-h-24 w-full resize-y rounded-lg border border-input bg-background px-4 py-3 text-small text-[var(--input-fg)] shadow-none outline-none transition-[background-color,border-color,box-shadow] placeholder:text-[var(--input-placeholder-fg)] focus:bg-[var(--input-bg)] focus-visible:border-2 focus-visible:border-[var(--input-border-active)] focus-visible:ring-0 disabled:cursor-not-allowed disabled:border-[var(--input-border-disabled)] disabled:bg-[var(--input-bg-disabled)] disabled:text-[var(--input-disabled-fg)] disabled:opacity-100 aria-invalid:border-[var(--input-border-error)] aria-invalid:focus-visible:border-[var(--input-border-error)]",
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

export { Textarea };
