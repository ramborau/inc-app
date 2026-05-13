"use client";
import { ArrowUpDown } from "lucide-react";

export type SortOption = { value: string; label: string };
export type FilterChip = { value: string; label: string; active: boolean };

export function SortFilterBar({
  sortOptions, value, onChange, filterChips, onChipClick, label,
}: {
  sortOptions: SortOption[];
  value: string;
  onChange: (v: string) => void;
  filterChips?: FilterChip[];
  onChipClick?: (v: string) => void;
  label?: string;
}) {
  return (
    <div className="sticky top-[64px] z-20 -mx-1 px-1 py-1.5 bg-[var(--color-brand-bg)]/85 backdrop-blur supports-[backdrop-filter]:bg-[var(--color-brand-bg)]/60 flex items-center gap-2 flex-wrap">
      {filterChips && filterChips.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {filterChips.map(c => (
            <button
              key={c.value}
              type="button"
              onClick={() => onChipClick?.(c.value)}
              className={`chip pop press text-xs ${c.active ? "" : ""}`}
              data-active={c.active ? "true" : undefined}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="ml-auto flex items-center gap-1.5">
        <ArrowUpDown className="size-3.5 text-muted-foreground" />
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground hidden sm:inline">
          {label || "Sort"}
        </span>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 rounded-lg border bg-white px-2 text-xs focus-ring"
        >
          {sortOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
