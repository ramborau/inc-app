"use client";
import * as React from "react";
import { format, parse, isValid } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { cn } from "@/lib/utils";

/**
 * Drop-in replacement for <input type="date" />.
 * Stores the value as a "yyyy-MM-dd" string just like the native input,
 * so existing state setters keep working.
 */
export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  className,
  disabled,
  fromYear,
  toYear,
}: {
  value?: string;             // yyyy-MM-dd
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  fromYear?: number;
  toYear?: number;
}) {
  const [open, setOpen] = React.useState(false);
  const date = React.useMemo(() => {
    if (!value) return undefined;
    const d = parse(value, "yyyy-MM-dd", new Date());
    return isValid(d) ? d : undefined;
  }, [value]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "control-46 w-full rounded-xl border bg-white px-4 text-[15px] flex items-center justify-between gap-2 focus-ring text-left",
            !date && "text-muted-foreground",
            disabled && "opacity-50 pointer-events-none",
            className,
          )}
        >
          <span className="truncate">{date ? format(date, "EEE, d MMM yyyy") : placeholder}</span>
          <CalendarIcon className="size-4 text-muted-foreground shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          onSelect={(d) => {
            if (d) {
              onChange(format(d, "yyyy-MM-dd"));
              setOpen(false);
            }
          }}
          autoFocus
          captionLayout="dropdown"
          startMonth={fromYear ? new Date(fromYear, 0) : undefined}
          endMonth={toYear ? new Date(toYear, 11) : undefined}
        />
      </PopoverContent>
    </Popover>
  );
}
