"use client";
import * as React from "react";
import { CheckIcon, ChevronsUpDown } from "lucide-react";
import * as RPNInput from "react-phone-number-input";
import flags from "react-phone-number-input/flags";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

// Public contract preserved so BookingPage doesn't need to change.
export type PhoneChange = {
  e164: string;
  country: string;   // ISO-2
  valid: boolean;
};

type Props = {
  defaultCountry?: RPNInput.Country;
  onChange?: (v: PhoneChange) => void;
  placeholder?: string;
  className?: string;
};

// Heuristic: take whatever the user pasted/typed and produce an E.164 string
// when possible. Handles "9422594226" (bare national), "+91 94225 94226"
// (international with spaces), "0094225..." (leading zero), etc.
function coerceToE164(raw: string, country: RPNInput.Country): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[^\d+]/g, "");
  if (!cleaned) return undefined;
  // Already starts with + and has enough digits — let the library validate.
  if (cleaned.startsWith("+")) {
    if (RPNInput.isValidPhoneNumber(cleaned)) return cleaned;
    // Try as-is even if not yet valid (user may still be typing)
    return cleaned;
  }
  // No + prefix → treat as national for the current country.
  // Drop a single leading zero (common in Indian / European national format).
  const national = cleaned.replace(/^0+/, "");
  const dial = RPNInput.getCountryCallingCode(country);
  return `+${dial}${national}`;
}

export function PhoneInput({
  defaultCountry = "IN",
  onChange,
  placeholder = "Phone number",
  className,
}: Props) {
  const [country, setCountry] = React.useState<RPNInput.Country>(defaultCountry);
  const [value, setValue] = React.useState<RPNInput.Value | undefined>(undefined);
  const [touched, setTouched] = React.useState(false);

  const e164 = (value as string | undefined) || "";
  const isValid = e164 ? RPNInput.isValidPhoneNumber(e164) : false;
  const showState = touched && e164.length > 0;

  const emit = React.useCallback(
    (v: RPNInput.Value | undefined, c: RPNInput.Country) => {
      const eStr = (v as string | undefined) || "";
      const valid = eStr ? RPNInput.isValidPhoneNumber(eStr) : false;
      onChange?.({ e164: eStr, country: c, valid });
    },
    [onChange],
  );

  const stateClass =
    showState && isValid ? "border-green-500 ring-2 ring-green-500/30 bg-green-50/40"
    : showState && !isValid ? "border-red-500 ring-2 ring-red-500/30 bg-red-50/40"
    : "border-[var(--color-brand-primary)]";

  // Intercept paste so "9422594226" or "+91 94225 94226" get converted to E.164.
  const handlePaste = React.useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      const text = e.clipboardData.getData("text");
      if (!text) return;
      const coerced = coerceToE164(text, country);
      if (!coerced) return;
      e.preventDefault();
      const next = coerced as RPNInput.Value;
      setValue(next);
      emit(next, country);
    },
    [country, emit],
  );

  function handleBlur(e: React.FocusEvent<HTMLDivElement>) {
    // Only flip "touched" once focus actually leaves the wrapper (not when
    // focus moves between the country popover and the input).
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setTouched(true);
  }

  return (
    <div className="w-full" onPaste={handlePaste} onBlur={handleBlur}>
      <RPNInput.default
        className={cn(
          "flex w-full items-stretch rounded-xl border bg-white control-46 overflow-hidden transition focus-within:ring-4 focus-within:ring-[var(--color-brand-primary)]/35 focus-within:border-[var(--color-brand-primary)]",
          stateClass,
          className,
        )}
        international
        withCountryCallingCode
        flagComponent={FlagComponent}
        countrySelectComponent={(p) => (
          <CountrySelect
            {...p}
            onCountryChange={(c) => {
              setCountry(c);
              emit(value, c);
            }}
          />
        )}
        inputComponent={InputComponent}
        smartCaret={false}
        defaultCountry={defaultCountry}
        placeholder={placeholder}
        value={value}
        onChange={(v) => {
          const next = (v || ("" as RPNInput.Value));
          setValue(next);
          emit(next, country);
        }}
        onCountryChange={(c) => {
          if (c) {
            setCountry(c);
            emit(value, c);
          }
        }}
      />
      {showState && !isValid ? (
        <div className="mt-1 text-xs text-red-600 px-1">Enter a valid phone number.</div>
      ) : null}
    </div>
  );
}

const InputComponent = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, ...props }, ref) => (
    <Input
      className={cn(
        "h-full flex-1 rounded-none border-0 bg-transparent px-3 text-[16px] shadow-none focus-visible:ring-0 placeholder:text-muted-foreground",
        className,
      )}
      {...props}
      ref={ref}
    />
  ),
);
InputComponent.displayName = "InputComponent";

type CountryEntry = { label: string; value: RPNInput.Country | undefined };

type CountrySelectProps = {
  disabled?: boolean;
  value: RPNInput.Country;
  options: CountryEntry[];
  onChange: (country: RPNInput.Country) => void;
  onCountryChange?: (country: RPNInput.Country) => void;
};

function CountrySelect({
  disabled,
  value: selectedCountry,
  options: countryList,
  onChange,
  onCountryChange,
}: CountrySelectProps) {
  const [searchValue, setSearchValue] = React.useState("");
  const [isOpen, setIsOpen] = React.useState(false);

  // Sort: selected first, then alphabetical.
  const sortedList = React.useMemo(() => {
    const real = countryList.filter((c) => c.value);
    real.sort((a, b) => {
      if (a.value === selectedCountry) return -1;
      if (b.value === selectedCountry) return 1;
      return a.label.localeCompare(b.label);
    });
    return real;
  }, [countryList, selectedCountry]);

  return (
    <Popover
      open={isOpen}
      modal
      onOpenChange={(open) => {
        setIsOpen(open);
        if (open) setSearchValue("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="flex h-full gap-1 rounded-none border-0 border-r border-[var(--color-brand-primary)]/30 px-3 focus:z-10 bg-transparent hover:bg-[var(--color-brand-light)]/40 normal-case font-medium"
          disabled={disabled}
        >
          <FlagComponent country={selectedCountry} countryName={selectedCountry} />
          <ChevronsUpDown
            className={cn("-mr-2 size-4 opacity-50", disabled ? "hidden" : "opacity-100")}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0">
        <Command shouldFilter={false}>
          <CommandInput
            value={searchValue}
            onValueChange={setSearchValue}
            placeholder="Search country or dial code"
          />
          <CommandList>
            <ScrollArea className="h-72">
              <CommandEmpty>No country found.</CommandEmpty>
              <CommandGroup>
                {sortedList
                  .filter((c) => {
                    if (!searchValue.trim()) return true;
                    const q = searchValue.trim().toLowerCase().replace(/^\+/, "");
                    if (!c.value) return false;
                    const dial = RPNInput.getCountryCallingCode(c.value);
                    return (
                      c.label.toLowerCase().includes(q) ||
                      c.value.toLowerCase() === q ||
                      dial.includes(q)
                    );
                  })
                  .map(({ value, label }) =>
                    value ? (
                      <CountrySelectOption
                        key={value}
                        country={value}
                        countryName={label}
                        selectedCountry={selectedCountry}
                        onChange={(c) => {
                          onChange(c);
                          onCountryChange?.(c);
                        }}
                        onSelectComplete={() => setIsOpen(false)}
                      />
                    ) : null,
                  )}
              </CommandGroup>
            </ScrollArea>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

interface CountrySelectOptionProps extends RPNInput.FlagProps {
  selectedCountry: RPNInput.Country;
  onChange: (country: RPNInput.Country) => void;
  onSelectComplete: () => void;
}

function CountrySelectOption({
  country,
  countryName,
  selectedCountry,
  onChange,
  onSelectComplete,
}: CountrySelectOptionProps) {
  return (
    <CommandItem
      value={`${countryName} ${country} +${RPNInput.getCountryCallingCode(country)}`}
      className="gap-2 cursor-pointer"
      onSelect={() => {
        onChange(country);
        onSelectComplete();
      }}
    >
      <FlagComponent country={country} countryName={countryName} />
      <span className="flex-1 text-sm">{countryName}</span>
      <span className="text-sm text-foreground/50">{`+${RPNInput.getCountryCallingCode(country)}`}</span>
      <CheckIcon className={`ml-auto size-4 ${country === selectedCountry ? "opacity-100" : "opacity-0"}`} />
    </CommandItem>
  );
}

function FlagComponent({ country, countryName }: RPNInput.FlagProps) {
  const Flag = flags[country];
  return (
    <span className="flex h-4 w-6 overflow-hidden rounded-sm bg-foreground/20 [&_svg:not([class*='size-'])]:size-full">
      {Flag && <Flag title={countryName} />}
    </span>
  );
}
