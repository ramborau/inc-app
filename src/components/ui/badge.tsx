import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, variant = "default", ...p }: React.HTMLAttributes<HTMLSpanElement> & { variant?: "default" | "outline" | "soft" | "dark" }) {
  const v = {
    default: "bg-[var(--color-brand-primary)] text-white",
    outline: "border bg-white text-foreground",
    soft: "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]",
    dark: "bg-[var(--color-brand-dark)] text-white",
  }[variant];
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium", v, className)} {...p} />;
}
