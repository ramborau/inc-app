"use client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Image as ImageIcon, Camera, Sparkles, Trash2, X, Download } from "lucide-react";
import { useMemo, useState } from "react";
import { SortFilterBar } from "@/components/SortFilterBar";

const GALLERY_SORT = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
];

type Img = { id: string; user_id: string; kind: string; data_url?: string | null; url?: string | null; attendee_id?: string | null; caption?: string | null; created_at: string };

export default function GalleryClient({ user, unread, images: initial }: { user: any; unread: number; images: Img[] }) {
  const [imgs, setImgs] = useState<Img[]>(initial);
  const [active, setActive] = useState<Img | null>(null);
  const [sort, setSort] = useState("newest");

  const sorted = useMemo(() => {
    const arr = [...imgs];
    const t = (s: string) => new Date(s).getTime();
    if (sort === "oldest") arr.sort((a, b) => t(a.created_at) - t(b.created_at));
    else arr.sort((a, b) => t(b.created_at) - t(a.created_at));
    return arr;
  }, [imgs, sort]);

  async function remove(id: string) {
    setImgs(imgs.filter(i => i.id !== id));
    setActive(null);
    await fetch(`/api/images?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  function download(img: Img) {
    const src = img.data_url || img.url; if (!src) return;
    const a = document.createElement("a");
    a.href = src;
    a.download = `inc-${img.kind}-${img.id.slice(0, 8)}.png`;
    a.click();
  }

  return (
    <AppShell user={user} unread={unread} title="Gallery">
      <div className="space-y-3 fade-in">
        <div className="flex items-center gap-2">
          <ImageIcon className="size-5 text-[var(--color-brand-dark)]" />
          <div className="font-display text-xl font-semibold tracking-tight">Generated images</div>
          <span className="text-xs text-muted-foreground ml-auto">{imgs.length} total</span>
        </div>

        {imgs.length > 0 && (
          <SortFilterBar sortOptions={GALLERY_SORT} value={sort} onChange={setSort} />
        )}

        {imgs.length === 0 && (
          <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">
            No images yet. Take a selfie or send a Pixar request from your profile.
          </div>
        )}

        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2">
          {sorted.map(img => (
            <button
              key={img.id}
              onClick={() => setActive(img)}
              className="relative aspect-square rounded-2xl border bg-white overflow-hidden press hover:border-[var(--color-brand-primary)]"
            >
              {(img.data_url || img.url) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img.data_url || img.url || ""} alt={img.caption || img.kind} loading="lazy" decoding="async" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full grid place-items-center text-muted-foreground text-xs">{img.kind}</div>
              )}
              <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[10px] flex items-center gap-1">
                {img.kind === "selfie" ? <Camera className="size-3" /> : <Sparkles className="size-3" />}
                {img.kind}
              </div>
            </button>
          ))}
        </div>
      </div>

      {active && (
        <div className="fixed inset-0 z-[60] bg-black/85 grid place-items-center fade-in" onClick={() => setActive(null)}>
          <div className="absolute top-3 right-3 flex items-center gap-2">
            <Button variant="outline" size="iconSm" onClick={(e) => { e.stopPropagation(); download(active); }}><Download className="size-4" /></Button>
            <Button variant="outline" size="iconSm" onClick={(e) => { e.stopPropagation(); remove(active.id); }}><Trash2 className="size-4" /></Button>
            <Button variant="outline" size="iconSm" onClick={(e) => { e.stopPropagation(); setActive(null); }}><X className="size-4" /></Button>
          </div>
          <div className="max-w-[92vw] max-h-[80vh]" onClick={(e) => e.stopPropagation()}>
            {(active.data_url || active.url) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={active.data_url || active.url || ""} alt={active.caption || ""} className="max-w-full max-h-[80vh] object-contain rounded-xl" />
            )}
            {active.caption && <div className="text-center text-white/80 text-sm mt-2">{active.caption}</div>}
          </div>
        </div>
      )}
    </AppShell>
  );
}
