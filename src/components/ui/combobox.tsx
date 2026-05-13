"use client";
import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { ScrollArea } from "./scroll-area";

export type ComboboxOption = { value: string; label: string };

// shadcn-style searchable combobox. Empty `value === ""` is treated as the
// "all" option and rendered with `emptyLabel` as its label.
export function Combobox({
  value,
  onChange,
  options,
  placeholder = "Select…",
  emptyLabel = "All",
  searchPlaceholder = "Search…",
  className,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  emptyLabel?: string;
  searchPlaceholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((o) => o.value === value);
  const label = value === "" ? emptyLabel : selected?.label || placeholder;
  const isAll = value === "";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "control-46 w-full rounded-xl border bg-white px-3 text-sm inline-flex items-center justify-between gap-2 focus-ring disabled:opacity-50",
            isAll ? "text-muted-foreground" : "text-foreground",
            className,
          )}
        >
          <span className="truncate text-left flex-1">{label}</span>
          <ChevronsUpDown className="size-4 opacity-50 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(360px,calc(100vw-32px))] p-0" align="start">
        <Command shouldFilter>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <ScrollArea className="max-h-72">
              <CommandEmpty>No matches.</CommandEmpty>
              <CommandGroup>
                <CommandItem
                  value={emptyLabel}
                  onSelect={() => { onChange(""); setOpen(false); }}
                >
                  <Check className={cn("mr-2 size-4", value === "" ? "opacity-100" : "opacity-0")} />
                  <span className="text-muted-foreground">{emptyLabel}</span>
                </CommandItem>
                {options.map((o) => (
                  <CommandItem
                    key={o.value}
                    value={o.label}
                    onSelect={() => { onChange(o.value); setOpen(false); }}
                  >
                    <Check className={cn("mr-2 size-4", value === o.value ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">{o.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </ScrollArea>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
