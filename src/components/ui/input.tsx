"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "control-46 w-full rounded-xl border bg-white px-4 text-[15px] placeholder:text-muted-foreground focus-ring",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn("min-h-[110px] w-full rounded-xl border bg-white px-4 py-3 text-[15px] focus-ring", className)}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";
