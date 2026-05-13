"use client";
import * as React from "react";
import { Input } from "./input";
import { cn } from "@/lib/utils";

// Thin wrapper around <Input /> that runs `validate()` on blur and
// applies green/red border + light bg accordingly. Reused across the
// booking form for first / last / URL fields.
export type AnimatedInputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  /** Returns true when value is valid. */
  validate?: (value: string) => boolean;
  /** Optional message shown below the input when invalid. */
  errorMessage?: string;
  /** Show the validation state immediately (don't wait for first blur). */
  validateOnChange?: boolean;
  /** Callback when blur-validation runs (true = valid). */
  onValidChange?: (valid: boolean) => void;
};

export const AnimatedInput = React.forwardRef<HTMLInputElement, AnimatedInputProps>(
  ({ className, validate, errorMessage, validateOnChange, onValidChange, value, onChange, onBlur, ...props }, ref) => {
    const [touched, setTouched] = React.useState(false);
    const [internal, setInternal] = React.useState<string>(value !== undefined ? String(value) : "");
    const v = value !== undefined ? String(value) : internal;

    const computeValid = React.useCallback((s: string) => {
      if (!validate) return true;
      if (!s) return false;
      return validate(s);
    }, [validate]);

    // Visual state (green / red borders) is only revealed AFTER blur, but
    // `onValidChange` is always emitted so autofill / paste flow through to
    // the parent form's "complete" check immediately — no extra blur required.
    const showState = touched || validateOnChange;
    const visualValid = showState && validate ? computeValid(v) : null;

    React.useEffect(() => {
      if (validate) onValidChange?.(computeValid(v));
    }, [v, validate, computeValid, onValidChange]);

    const stateClass =
      visualValid === true ? "field-valid"
      : visualValid === false && v ? "field-invalid"
      : "";

    return (
      <div className="w-full">
        <Input
          ref={ref}
          {...props}
          value={v}
          onChange={(e) => {
            if (value === undefined) setInternal(e.target.value);
            onChange?.(e);
          }}
          onBlur={(e) => {
            setTouched(true);
            onBlur?.(e);
          }}
          className={cn(stateClass, className)}
        />
        {visualValid === false && v && errorMessage ? (
          <div className="mt-1 text-xs text-red-600 px-1">{errorMessage}</div>
        ) : null}
      </div>
    );
  },
);
AnimatedInput.displayName = "AnimatedInput";
