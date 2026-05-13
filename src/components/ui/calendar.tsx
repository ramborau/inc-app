"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { cn } from "@/lib/utils";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

export function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-2", className)}
      classNames={{
        months: "flex flex-col sm:flex-row gap-2",
        month: "flex flex-col gap-3",
        month_caption: "flex justify-center pt-1 relative items-center",
        caption_label: "text-sm font-semibold",
        nav: "flex items-center gap-1 absolute inset-x-1 top-1 justify-between",
        button_previous:
          "size-7 grid place-items-center rounded-md border bg-white hover:bg-[var(--color-brand-light)]/60 press",
        button_next:
          "size-7 grid place-items-center rounded-md border bg-white hover:bg-[var(--color-brand-light)]/60 press",
        month_grid: "w-full border-collapse",
        weekdays: "grid grid-cols-7",
        weekday: "text-[11px] uppercase tracking-wider text-muted-foreground font-medium pb-1",
        week: "grid grid-cols-7",
        day: "p-0 text-center",
        day_button:
          "size-9 rounded-lg text-sm font-medium press hover:bg-[var(--color-brand-light)]/60 disabled:opacity-40 disabled:pointer-events-none aria-selected:bg-[var(--color-brand-primary)] aria-selected:text-white aria-selected:hover:bg-[var(--color-brand-primary)]",
        today: "ring-1 ring-[var(--color-brand-primary)] rounded-lg",
        outside: "text-muted-foreground/50",
        disabled: "opacity-40",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />,
      }}
      {...props}
    />
  );
}
