"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function login(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true); setErr(null);
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const d = await r.json().catch(() => ({} as any));
    setBusy(false);
    if (!r.ok) { setErr(d.error || "Login failed"); return; }
    router.push(d.next || "/");
    router.refresh();
  }

  return (
    <div className="flex-1 flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-3 mb-7">
            <div className="size-12 rounded-2xl grid place-items-center text-white shadow-lg" style={{ background: "var(--color-brand-primary)" }}>
              <Sparkles className="size-6" />
            </div>
            <div>
              <div className="font-display text-2xl font-semibold leading-tight tracking-tight">BotPe INC</div>
              <div className="text-sm text-muted-foreground">Smart networking for INC delegates</div>
            </div>
          </div>

          <div className="rounded-2xl border bg-white p-5">
            <form onSubmit={login} className="space-y-3">
              <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
              <Input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
              {err && <div className="text-sm text-red-600">{err}</div>}
              <Button type="submit" disabled={busy} className="w-full">{busy ? "Signing in..." : "Sign in"}</Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
