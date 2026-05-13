"use client";
import { useEffect, useRef, useState } from "react";
import { Heart, Phone, MessageCircle, CalendarDays, X, ArrowRight, ArrowLeft, ArrowUp, Sparkles } from "lucide-react";
import type { Attendee } from "@/lib/data";
import { initials, telLink, whatsappLink } from "@/lib/utils";
import { defaultWAGreeting } from "@/lib/wa";
import { sfx } from "@/lib/sounds";
import { TaskDialog } from "./TaskDialog";
import { ShareDialog } from "./ShareDialog";
import { Button } from "./ui/button";
import { track } from "@/lib/track";

type Direction = "left" | "right" | "up";

export function SwipeDeck({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [items, setItems] = useState<Attendee[]>([]);
  const [idx, setIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [shareFor, setShareFor] = useState<Attendee | null>(null);
  const [taskFor, setTaskFor] = useState<Attendee | null>(null);
  const [favOk, setFavOk] = useState<string>("");
  const [shortlist, setShortlist] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setItems([]); setIdx(0); setBusy(true); setFavOk("");
    fetch("/api/matched?limit=30")
      .then(r => r.json())
      .then(d => setItems(d.attendees || []))
      .finally(() => setBusy(false));
    fetch("/api/shortlist").then(r => r.json()).then(d => setShortlist(d.list || [])).catch(() => {});
  }, [open]);

  const current = items[idx] || null;
  const next = items[idx + 1] || null;

  function advance() { setIdx(i => i + 1); }

  async function addToFavs(a: Attendee, silent = false) {
    if (shortlist.includes(a.id)) return;
    setShortlist(s => [...s, a.id]);
    if (!silent) setFavOk(a.name.split(" ")[0] + " saved");
    try {
      const r = await fetch("/api/shortlist", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendee_id: a.id }),
      });
      const d = await r.json();
      setShortlist(d.list || shortlist);
    } catch {}
  }

  async function onSwiped(dir: Direction) {
    if (!current) return;
    sfx.tap();
    if (dir === "left") { advance(); return; }
    if (dir === "right") { await addToFavs(current); advance(); return; }
    if (dir === "up") { setShareFor(current); return; }
  }

  function pick(kind: "call" | "wa" | "task" | "fav" | "share" | "pass") {
    const a = current; if (!a) return;
    sfx.tap();
    if (kind === "call") {
      const phone = a.phones?.[0]?.e164 || a.phone_primary?.e164 || "";
      track("call", a.id, { source: "swipe" });
      if (phone) window.location.href = telLink(phone);
    } else if (kind === "wa") {
      const phone = a.phones?.[0]?.e164 || a.phone_primary?.e164 || "";
      track("wa", a.id, { source: "swipe" });
      if (phone) window.open(whatsappLink(phone, defaultWAGreeting(a, "card")), "_blank");
    } else if (kind === "task") {
      setTaskFor(a); return;
    } else if (kind === "fav") {
      addToFavs(a); advance(); return;
    } else if (kind === "share") {
      setShareFor(a); return;
    } else if (kind === "pass") {
      advance(); return;
    }
  }

  if (!open) return null;

  const phone = current?.phones?.[0]?.e164 || current?.phone_primary?.e164 || "";

  return (
    <div className="fixed inset-0 z-[60] bg-[var(--color-brand-dark)] text-white flex flex-col">
      <div className="px-4 pt-5 pb-3 flex items-center gap-3">
        <Heart className="size-5 text-[var(--color-brand-primary)] fill-[var(--color-brand-primary)]" />
        <div className="flex-1 min-w-0">
          <div className="font-display text-lg font-semibold leading-tight">Best matches for you</div>
          <div className="text-xs text-white/70 truncate">{idx + 1} of {items.length || "—"} · Swipe right to favorite</div>
        </div>
        <button onClick={() => onOpenChange(false)} className="size-10 rounded-full bg-white/10 grid place-items-center press" aria-label="Close">
          <X className="size-5" />
        </button>
      </div>

      <div className="flex-1 px-4 pb-2 flex items-center justify-center">
        {busy && <Skeleton />}
        {!busy && !current && <Done onClose={() => onOpenChange(false)} />}

        {current && (
          <div className="relative w-full max-w-[640px] h-full max-h-[640px]">
            {next && <Card a={next} stacked />}
            <Swipeable key={current.id} a={current} onSwipe={onSwiped} />
          </div>
        )}
      </div>

      {favOk && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-[var(--color-brand-primary)] text-white text-xs font-medium fade-in z-50 shadow-lg">
          ★ {favOk}
        </div>
      )}

      {/* Tinder-style action bar */}
      {current && (
        <div className="px-4 pb-6 pt-2 relative z-30">
          <div className="grid grid-cols-5 gap-2 max-w-[640px] mx-auto">
            <ActionBtn label="Pass" onClick={() => pick("pass")} bg="bg-white/15" iconColor="text-white"><X className="size-6" /></ActionBtn>
            <ActionAnchor
              label="Call"
              disabled={!phone}
              href={phone ? telLink(phone) : "#"}
              target="_self"
              onTap={() => { sfx.tap(); track("call", current.id, { source: "swipe" }); }}
              bg="bg-white" iconColor="text-[var(--color-brand-dark)]"
            >
              <Phone className="size-5" />
            </ActionAnchor>
            <ActionAnchor
              label="WhatsApp"
              disabled={!phone}
              href={phone ? whatsappLink(phone, defaultWAGreeting(current, "card")) : "#"}
              target="_blank"
              onTap={() => { sfx.tap(); track("wa", current.id, { source: "swipe" }); }}
              bg="bg-[var(--color-brand-primary)]" iconColor="text-white" big
            >
              <MessageCircle className="size-7" />
            </ActionAnchor>
            <ActionBtn label="Task" onClick={() => pick("task")} bg="bg-white" iconColor="text-[var(--color-brand-dark)]"><CalendarDays className="size-5" /></ActionBtn>
            <ActionBtn label="Fav" onClick={() => pick("fav")} bg="bg-pink-500" iconColor="text-white"><Heart className="size-5 fill-current" /></ActionBtn>
          </div>
          <div className="flex items-center justify-center gap-4 pt-3 text-[11px] text-white/60">
            <span className="flex items-center gap-1"><ArrowLeft className="size-3" /> Pass</span>
            <span className="flex items-center gap-1"><ArrowUp className="size-3" /> Share</span>
            <span className="flex items-center gap-1"><ArrowRight className="size-3" /> Favorite</span>
          </div>
        </div>
      )}

      <TaskDialog
        open={!!taskFor}
        onOpenChange={(v) => { if (!v) { setTaskFor(null); advance(); } }}
        kind="callback"
        attendee={taskFor}
        onCreated={() => { setTaskFor(null); advance(); }}
      />
      <ShareDialog
        open={!!shareFor}
        onOpenChange={(v) => { if (!v) { setShareFor(null); advance(); } }}
        attendee={shareFor}
      />
    </div>
  );
}

function Skeleton() {
  return (
    <div className="w-full max-w-[640px] aspect-[3/4] rounded-3xl bg-white/10 border border-white/15 animate-pulse" />
  );
}

function ActionBtn({ children, label, onClick, disabled, bg, iconColor, big }: {
  children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; bg: string; iconColor: string; big?: boolean;
}) {
  return (
    <button
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`flex flex-col items-center gap-1 press disabled:opacity-40`}
    >
      <span className={`grid place-items-center rounded-full shadow-xl ${big ? "size-16" : "size-12"} ${bg} ${iconColor}`}>
        {children}
      </span>
      <span className="text-[10px] text-white/80">{label}</span>
    </button>
  );
}

function ActionAnchor({ children, label, href, disabled, bg, iconColor, big, onTap, target = "_blank" }: {
  children: React.ReactNode; label: string; href: string; disabled?: boolean; bg: string; iconColor: string; big?: boolean;
  onTap?: () => void; target?: string;
}) {
  if (disabled) {
    return (
      <span className={`flex flex-col items-center gap-1 opacity-40`} aria-label={label}>
        <span className={`grid place-items-center rounded-full shadow-xl ${big ? "size-16" : "size-12"} ${bg} ${iconColor}`}>
          {children}
        </span>
        <span className="text-[10px] text-white/80">{label}</span>
      </span>
    );
  }
  return (
    <a
      href={href}
      target={target}
      rel={target === "_blank" ? "noreferrer" : undefined}
      onClick={() => onTap?.()}
      title={label}
      aria-label={label}
      className="flex flex-col items-center gap-1 press"
    >
      <span className={`grid place-items-center rounded-full shadow-xl ${big ? "size-16" : "size-12"} ${bg} ${iconColor}`}>
        {children}
      </span>
      <span className="text-[10px] text-white/80">{label}</span>
    </a>
  );
}

function Done({ onClose }: { onClose: () => void }) {
  return (
    <div className="text-center max-w-md px-6">
      <Sparkles className="size-10 mx-auto text-[var(--color-brand-primary)]" />
      <div className="font-display text-2xl font-semibold mt-3">All caught up</div>
      <div className="text-white/70 mt-1">You've reviewed every top match. Come back later for new ones.</div>
      <Button onClick={onClose} className="mt-5">Close</Button>
    </div>
  );
}

function Card({ a, stacked, dragX = 0, dragY = 0, rotate = 0, opacity = 1, ref }: any) {
  const showImg = a.profile_picture_url;
  const transform = `translate(${dragX}px, ${dragY}px) rotate(${rotate}deg)`;
  return (
    <div
      ref={ref}
      style={{ transform, opacity, scale: stacked ? 0.95 : 1 }}
      className={`absolute inset-0 rounded-3xl bg-white text-foreground border shadow-2xl overflow-hidden select-none ${stacked ? "translate-y-2" : ""}`}
    >
      <div className="relative w-full h-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-display font-bold text-7xl overflow-hidden">
        {showImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.profile_picture_url} alt={a.name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
        ) : (
          <span>{initials(a.name)}</span>
        )}
        {a.is_director && (
          <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-[var(--color-brand-dark)] text-white text-[11px] font-medium">DIRECTOR</div>
        )}
        <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white">
          <div className="font-display text-3xl font-semibold leading-tight">{a.name}</div>
          {a.profession && <div className="text-sm opacity-90 truncate mt-0.5">{a.profession}</div>}
        </div>
      </div>
    </div>
  );
}

function Swipeable({ a, onSwipe }: { a: Attendee; onSwipe: (dir: Direction) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const exiting = useRef(false);

  function onPointerDown(e: React.PointerEvent) {
    if (exiting.current) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    setDrag({ x: 0, y: 0, active: true });
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!start.current) return;
    setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y, active: true });
  }
  function onPointerUp() {
    if (!start.current) return;
    const { x, y } = drag;
    start.current = null;

    const X_THRESH = 110;
    const Y_THRESH = 110;
    const dir: Direction | null =
      y < -Y_THRESH && Math.abs(y) > Math.abs(x) ? "up"
      : x > X_THRESH ? "right"
      : x < -X_THRESH ? "left"
      : null;

    if (!dir) {
      setDrag({ x: 0, y: 0, active: false });
      return;
    }
    exiting.current = true;
    const targetX = dir === "right" ? 800 : dir === "left" ? -800 : 0;
    const targetY = dir === "up" ? -800 : 0;
    setDrag({ x: targetX, y: targetY, active: false });
    setTimeout(() => onSwipe(dir), 220);
  }

  const rotate = drag.x / 20;
  const opacity = 1 - Math.min(1, Math.max(Math.abs(drag.x), Math.abs(drag.y)) / 500);

  const goingRight = drag.x > 60;
  const goingLeft = drag.x < -60;
  const goingUp = drag.y < -60 && Math.abs(drag.y) > Math.abs(drag.x);

  return (
    <div className="absolute inset-0 touch-none cursor-grab active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        transform: `translate(${drag.x}px, ${drag.y}px) rotate(${rotate}deg)`,
        transition: drag.active ? "none" : "transform .25s cubic-bezier(.2,.8,.2,1), opacity .25s",
        opacity,
      }}
    >
      <Card a={a} ref={ref} />
      {goingRight && <Stamp text="Favorite" color="#ec4899" />}
      {goingLeft && <Stamp text="Pass" color="#dc2626" />}
      {goingUp && <Stamp text="Share" color="#075e54" position="top" />}
    </div>
  );
}

function Stamp({ text, color, position = "left" }: { text: string; color: string; position?: "left" | "right" | "top" }) {
  const pos = position === "top" ? "top-6 left-1/2 -translate-x-1/2 -rotate-12" : position === "right" ? "top-8 right-6 -rotate-12" : "top-8 left-6 rotate-12";
  return (
    <div className={`absolute ${pos} px-3 py-1 rounded-md border-2 font-display font-bold text-2xl tracking-wider`} style={{ borderColor: color, color }}>
      {text}
    </div>
  );
}
