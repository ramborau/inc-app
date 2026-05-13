"use client";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const BottomDrawer = DialogPrimitive.Root;
export const BottomDrawerTrigger = DialogPrimitive.Trigger;
export const BottomDrawerClose = DialogPrimitive.Close;

export const BottomDrawerContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { maxHeight?: string }
>(({ className, maxHeight = "85vh", children, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm fade-in" />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-0 right-0 bottom-0 z-50 bg-white border-t shadow-2xl drawer-enter",
        "rounded-t-3xl px-0",
        className
      )}
      style={{ maxHeight }}
      {...props}
    >
      <div className="w-full grid place-items-center pt-2 pb-1">
        <div className="w-12 h-1.5 rounded-full bg-[var(--border)]" />
      </div>
      <div className="overflow-y-auto safe-bottom" style={{ maxHeight: `calc(${maxHeight} - 24px)` }}>
        {children}
      </div>
      <DialogPrimitive.Close className="absolute right-3 top-3 size-9 inline-flex items-center justify-center rounded-md hover:bg-[var(--color-brand-light)]">
        <X className="size-4" />
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
BottomDrawerContent.displayName = "BottomDrawerContent";

export const BottomDrawerHeader = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("px-5 pt-2 pb-3 border-b", className)} {...p} />
);
export const BottomDrawerTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...p }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn("text-lg font-semibold tracking-tight", className)} {...p} />
));
BottomDrawerTitle.displayName = "BottomDrawerTitle";

export const BottomDrawerDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...p }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...p} />
));
BottomDrawerDescription.displayName = "BottomDrawerDescription";
