"use client";
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "control-46 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition focus-ring disabled:opacity-50 disabled:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-[var(--color-brand-primary)] text-white hover:bg-[var(--color-brand-alt)]",
        dark: "bg-[var(--color-brand-dark)] text-white hover:bg-[var(--color-brand-alt)]",
        outline: "border bg-white hover:bg-[var(--color-brand-light)]/40",
        ghost: "hover:bg-[var(--color-brand-light)]/40",
        soft: "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] hover:bg-[var(--color-brand-light)]/70 border border-transparent",
        destructive: "bg-[var(--destructive)] text-white hover:opacity-90",
      },
      size: {
        default: "px-5 text-[15px]",
        sm: "min-h-[38px] px-3 text-sm rounded-lg",
        lg: "min-h-[52px] px-7 text-base rounded-xl",
        icon: "size-[46px] p-0 rounded-xl",
        iconSm: "size-9 p-0 rounded-md",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />;
  }
);
Button.displayName = "Button";
export { buttonVariants };
