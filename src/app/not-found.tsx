import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-5">
      <div className="max-w-md w-full text-center space-y-4">
        <div className="size-14 mx-auto rounded-2xl bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] grid place-items-center">
          <Compass className="size-7" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="text-sm text-muted-foreground">The page you tried to open doesn&apos;t exist.</p>
        <div className="flex gap-2 justify-center">
          <Button asChild>
            <Link href="/">Go home</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/contacts">Browse contacts</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
