import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium tracking-normal select-none transition-[background-color,border-color,box-shadow,transform,opacity] duration-150 ease-standard active:scale-[0.98] active:duration-75 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--button-color-focus)] disabled:pointer-events-none disabled:bg-[var(--button-color-disabled-bg)] disabled:text-[var(--button-disabled-fg)] disabled:opacity-100 [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-brand-hover active:bg-brand-active",
        brand: "bg-brand text-brand-foreground hover:bg-brand-hover active:bg-brand-active",
        secondary: "border border-[var(--button-color-border)] bg-background text-foreground hover:border-[var(--button-color-border-hover)] hover:bg-[var(--button-secondary-bg-hover)] active:bg-[var(--button-secondary-bg-pressed)]",
        ghost: "text-foreground hover:bg-[var(--button-color-subtle)] active:bg-[var(--button-color-neutral-100)]",
        link: "rounded-none px-0 text-brand-text underline-offset-4 hover:underline disabled:bg-transparent disabled:text-[var(--button-disabled-fg)]",
        destructive: "bg-[var(--button-color-danger)] text-[var(--button-danger-fg)] hover:bg-[var(--button-color-danger-hover)] active:bg-[var(--button-color-danger-pressed)]",
        outline: "border border-[var(--button-color-border)] text-foreground hover:border-[var(--button-color-border-hover)] hover:bg-[var(--button-color-subtle)]",
      },
      size: {
        sm: "h-9 rounded-[10px] px-4 text-xs [&_svg]:size-4",
        md: "h-11 px-5 text-sm",
        lg: "h-12 px-6 text-sm",
        xl: "h-14 px-8 text-base font-semibold",
        icon: "size-11 p-0",
        "icon-sm": "size-9 p-0 [&_svg]:size-4",
      },
    },
    defaultVariants: { variant: "default", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";

    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
