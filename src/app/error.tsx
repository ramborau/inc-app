"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app error]", error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-5">
      <div className="max-w-md w-full text-center space-y-4">
        <div className="size-14 mx-auto rounded-2xl bg-amber-50 text-amber-600 grid place-items-center">
          <AlertTriangle className="size-7" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Something went wrong.</h1>
        <p className="text-sm text-muted-foreground">
          We hit an unexpected error. Try again — and if it keeps happening, sign out and back in.
        </p>
        {error?.digest && (
          <code className="block text-[11px] text-muted-foreground bg-muted/40 rounded px-2 py-1 break-all">
            {error.digest}
          </code>
        )}
        <div className="flex gap-2 justify-center">
          <Button onClick={reset}>Try again</Button>
          <Button variant="outline" asChild>
            <a href="/">Go home</a>
          </Button>
        </div>
      </div>
    </div>
  );
}
