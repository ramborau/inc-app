"use client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScanLine, Camera, RefreshCcw, Check, Star, Bookmark, Save, X, Handshake, Loader2, CloudUpload, CloudCheck, Upload, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sfx } from "@/lib/sounds";
import { useRouter } from "next/navigation";
import { HandshakeDialog } from "@/components/HandshakeDialog";
import { toast } from "@/components/Toast";

const DRAFT_KEY = "scan:draft:v3";
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_DIM = 1600;
const JPEG_Q = 0.78;
const MAX_IMAGES = 8;

type Stage = "camera" | "preview" | "processing" | "review";
type Draft = {
  snapshots: string[];
  stage: Stage;
  recordId?: string;
  data?: any;
  starred?: boolean;
  shortlisted?: boolean;
  ts: number;
};

function loadDraft(): Draft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    if (!d?.snapshots || !d.snapshots.length) return null;
    if (Date.now() - (d.ts || 0) > DRAFT_TTL_MS) {
      localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    return d;
  } catch { return null; }
}

function writeDraft(patch: Partial<Draft> | null) {
  if (typeof window === "undefined") return;
  try {
    if (!patch) { localStorage.removeItem(DRAFT_KEY); return; }
    const cur = loadDraft() || ({ snapshots: [], stage: "preview", ts: Date.now() } as Draft);
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...cur, ...patch, ts: Date.now() }));
  } catch {}
}

// Client-side resize + JPEG re-encode. Keeps the post body small even when a
// user uploads a 12-megapixel photo from a phone gallery.
async function resizeDataUrl(input: string, maxDim = MAX_DIM, quality = JPEG_Q): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w0 = img.naturalWidth, h0 = img.naturalHeight;
      const k = Math.min(1, maxDim / w0, maxDim / h0);
      const w = Math.round(w0 * k), h = Math.round(h0 * k);
      const out = document.createElement("canvas");
      out.width = w; out.height = h;
      const ctx = out.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);
      resolve(out.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(input);
    img.src = input;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function ScanClient({ user, unread }: { user: any; unread: number }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // OCR coordination. Speculatively started on capture, awaited by processImage.
  const ocrAbort = useRef<AbortController | null>(null);
  const ocrPromise = useRef<Promise<{ id: string; data: any; ocr_failed?: boolean; ocr_count?: number; image_count?: number }> | null>(null);

  const currentDataRef = useRef<any>(null);
  const lastSavedRef = useRef<any>(null);
  const autosaveTimer = useRef<any>(null);

  const [stage, setStage] = useState<Stage>("camera");
  const [snapshots, setSnapshots] = useState<string[]>([]);
  const [data, setData] = useState<any>(null);
  const [recordId, setRecordId] = useState<string>("");
  const [err, setErr] = useState<string>("");
  const [starred, setStarred] = useState(false);
  const [shortlisted, setShortlisted] = useState(false);
  const [handshakeOpen, setHandshakeOpen] = useState(false);
  const [savingState, setSavingState] = useState<"idle" | "saving" | "saved">("idle");
  const [restored, setRestored] = useState(false);
  const [ocrFailed, setOcrFailed] = useState(false);

  useEffect(() => {
    const d = loadDraft();
    if (!d) return;
    setSnapshots(d.snapshots);
    setRecordId(d.recordId || "");
    setData(d.data ?? null);
    currentDataRef.current = d.data ?? null;
    lastSavedRef.current = d.data ?? null;
    setStarred(!!d.starred);
    setShortlisted(!!d.shortlisted);
    setStage(d.stage === "camera" ? "preview" : d.stage);
    setRestored(true);
  }, []);

  useEffect(() => {
    if (stage !== "camera") return;
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        });
        if (cancelled) { s.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => {});
        }
      } catch (e: any) {
        setErr(e?.message || "Could not open camera. Make sure you allow camera permission.");
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
  }, [stage]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const dirty = currentDataRef.current !== lastSavedRef.current;
      const hasUnsavedSnapshot = snapshots.length > 0 && stage !== "camera" && !recordId;
      if (dirty || hasUnsavedSnapshot) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [snapshots, stage, recordId]);

  function downscale(srcCanvas: HTMLCanvasElement): string {
    const w0 = srcCanvas.width, h0 = srcCanvas.height;
    if (w0 <= MAX_DIM && h0 <= MAX_DIM) return srcCanvas.toDataURL("image/jpeg", JPEG_Q);
    const k = Math.min(MAX_DIM / w0, MAX_DIM / h0);
    const w = Math.round(w0 * k), h = Math.round(h0 * k);
    const out = document.createElement("canvas");
    out.width = w; out.height = h;
    const ctx = out.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(srcCanvas, 0, 0, w, h);
    return out.toDataURL("image/jpeg", JPEG_Q);
  }

  function startOcr(images: string[]) {
    ocrAbort.current?.abort();
    const ac = new AbortController();
    ocrAbort.current = ac;
    ocrPromise.current = (async () => {
      const r = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
        signal: ac.signal,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not read card");
      return d;
    })();
  }

  function capture() {
    const v = videoRef.current; const c = canvasRef.current;
    if (!v || !c) return;
    const w = v.videoWidth, h = v.videoHeight;
    if (!w || !h) return;
    if (snapshots.length >= MAX_IMAGES) {
      toast.warn("Image limit reached", `Max ${MAX_IMAGES} images per card.`);
      return;
    }
    c.width = w; c.height = h;
    const ctx = c.getContext("2d"); if (!ctx) return;
    ctx.drawImage(v, 0, 0, w, h);
    const url = downscale(c);
    const next = [...snapshots, url];
    setSnapshots(next);
    writeDraft({ snapshots: next, stage: "preview", recordId: "", data: null, starred: false, shortlisted: false });
    setStage("preview");
    sfx.tap();
  }

  async function onFiles(filesIn: FileList | null) {
    if (!filesIn || !filesIn.length) return;
    const files = Array.from(filesIn).filter(f => f.type.startsWith("image/"));
    if (!files.length) { toast.warn("No images found"); return; }
    const room = MAX_IMAGES - snapshots.length;
    if (room <= 0) { toast.warn("Image limit reached", `Max ${MAX_IMAGES} images per card.`); return; }
    const pick = files.slice(0, room);
    if (pick.length < files.length) {
      toast.info("Trimmed extras", `Only first ${pick.length} of ${files.length} added (max ${MAX_IMAGES}).`);
    }
    const datas = await Promise.all(pick.map(async f => {
      const raw = await fileToDataUrl(f);
      return resizeDataUrl(raw);
    }));
    const next = [...snapshots, ...datas];
    setSnapshots(next);
    writeDraft({ snapshots: next, stage: "preview", recordId: "", data: null, starred: false, shortlisted: false });
    if (stage === "camera") setStage("preview");
    sfx.tap();
  }

  function removeSnap(i: number) {
    const next = snapshots.filter((_, idx) => idx !== i);
    setSnapshots(next);
    writeDraft({ snapshots: next });
    if (!next.length) {
      ocrAbort.current?.abort();
      ocrPromise.current = null;
      setStage("camera");
      writeDraft(null);
    }
    sfx.tap();
  }

  async function processImage() {
    if (!snapshots.length) return;
    setStage("processing"); setErr("");
    try {
      if (!ocrPromise.current) startOcr(snapshots);
      const d = await ocrPromise.current!;
      setRecordId(d.id);
      setData(d.data);
      currentDataRef.current = d.data;
      lastSavedRef.current = d.data;
      setOcrFailed(!!d.ocr_failed);
      writeDraft({ recordId: d.id, data: d.data, stage: "review" });
      sfx.ding();
      setStage("review");
      if (d.ocr_failed) toast.warn("OCR didn't read cleanly", "Image is saved. Fill the fields manually below.");
      else toast.ok("Card read", `${d.ocr_count || 1} of ${d.image_count || 1} images parsed.`);
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      setErr(e?.message || "Failed");
      toast.warn("Couldn't read card", e?.message || "Try again");
      setStage("preview");
    }
  }

  async function patch(p: any) {
    if (!recordId) return false;
    try {
      const r = await fetch(`/api/scan/${recordId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
      });
      return r.ok;
    } catch { return false; }
  }

  async function savePending() {
    if (!recordId) return;
    const snap = currentDataRef.current;
    if (snap === lastSavedRef.current) return;
    setSavingState("saving");
    const ok = await patch({ data: snap });
    if (!ok) { setSavingState("idle"); return; }
    if (currentDataRef.current === snap) {
      lastSavedRef.current = snap;
      setSavingState("saved");
      setTimeout(() => setSavingState(s => s === "saved" ? "idle" : s), 1200);
    }
  }

  function updateData(next: any) {
    currentDataRef.current = next;
    setData(next);
    writeDraft({ data: next });
    setSavingState("saving");
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(savePending, 500);
  }

  async function flushSave() {
    if (autosaveTimer.current) { clearTimeout(autosaveTimer.current); autosaveTimer.current = null; }
    await savePending();
  }

  async function setStarredV(v: boolean) {
    setStarred(v); writeDraft({ starred: v });
    await patch({ starred: v }); sfx.tap();
  }
  async function setShortV(v: boolean) {
    setShortlisted(v); writeDraft({ shortlisted: v });
    await patch({ shortlisted: v }); sfx.tap();
  }

  async function saveData() {
    if (!recordId) return;
    await flushSave();
    sfx.ok();
    writeDraft(null);
    router.push("/scanned");
  }

  async function scanAnother() {
    await flushSave();
    writeDraft(null);
    ocrAbort.current?.abort();
    ocrPromise.current = null;
    currentDataRef.current = null;
    lastSavedRef.current = null;
    setStage("camera");
    setSnapshots([]);
    setData(null);
    setRecordId("");
    setStarred(false);
    setShortlisted(false);
    setOcrFailed(false);
    setErr("");
    setRestored(false);
  }

  function discardDraft() {
    writeDraft(null);
    ocrAbort.current?.abort();
    ocrPromise.current = null;
    setSnapshots([]);
    setData(null);
    setRecordId("");
    setStarred(false);
    setShortlisted(false);
    setOcrFailed(false);
    setErr("");
    setRestored(false);
    setStage("camera");
  }

  function backToCameraForMore() {
    setStage("camera");
    setErr("");
  }

  const primarySnap = snapshots[0] || "";

  return (
    <AppShell user={user} unread={unread} title="Scan card">
      <div className="space-y-3 fade-in">
        {restored && stage !== "camera" && (
          <div className="rounded-xl border bg-[var(--color-brand-light)]/40 px-3 py-2 text-xs flex items-center gap-2">
            <RefreshCcw className="size-4 text-[var(--color-brand-dark)]" />
            <span className="flex-1">Restored your last unsaved scan.</span>
            <button onClick={discardDraft} className="underline text-muted-foreground">Discard</button>
          </div>
        )}

        {stage === "camera" && (
          <div className="space-y-3">
            <div className="rounded-2xl overflow-hidden border bg-black aspect-[3/4] sm:aspect-video grid place-items-center relative">
              {err ? (
                <div className="text-white p-6 text-center">{err}</div>
              ) : (
                <>
                  <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
                  <canvas ref={canvasRef} className="hidden" />
                  <div className="absolute inset-x-0 bottom-3 grid place-items-center">
                    <Button onClick={capture} size="lg" className="rounded-full size-16 grid place-items-center shadow-xl">
                      <Camera className="size-6" />
                    </Button>
                  </div>
                  <div className="absolute top-3 left-3 right-3 text-xs text-white/90 px-3 py-1.5 rounded-md bg-black/40 inline-flex items-center gap-2">
                    <ScanLine className="size-4" /> Frame the card, tap to capture. Front + back + extras supported.
                  </div>
                  {snapshots.length > 0 && (
                    <div className="absolute bottom-3 right-3">
                      <Button size="sm" variant="default" onClick={() => setStage("preview")} className="shadow-xl">
                        <Check className="size-4" /> Done · {snapshots.length}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[46px]"
              >
                <Upload className="size-4" /> Upload images
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => onFiles(e.target.files).finally(() => { if (fileInputRef.current) fileInputRef.current.value = ""; })}
              />
              <div className="text-xs text-muted-foreground self-center px-1">
                Tip: tap multiple times to capture front + back. Or upload from gallery.
              </div>
            </div>
          </div>
        )}

        {stage === "preview" && (
          <div className="space-y-3">
            {/* Thumbnail strip */}
            <div className="rounded-2xl border bg-white p-2">
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {snapshots.map((s, i) => (
                  <div key={i} className="relative shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s} alt={`Image ${i + 1}`} className="h-28 w-28 object-cover rounded-xl border" />
                    <button
                      onClick={() => removeSnap(i)}
                      aria-label={`Remove image ${i + 1}`}
                      className="absolute -top-1.5 -right-1.5 size-6 rounded-full bg-white border shadow grid place-items-center text-red-600 hover:bg-red-50 press"
                    >
                      <Trash2 className="size-3" />
                    </button>
                    <span className="absolute bottom-1 left-1 text-[10px] bg-black/60 text-white rounded-md px-1.5 py-0.5">
                      {i === 0 ? "Front" : i === 1 ? "Back" : `#${i + 1}`}
                    </span>
                  </div>
                ))}
                {snapshots.length < MAX_IMAGES && (
                  <button
                    onClick={backToCameraForMore}
                    className="shrink-0 h-28 w-28 rounded-xl border border-dashed bg-[var(--color-brand-light)]/30 grid place-items-center text-[var(--color-brand-dark)] press hover:bg-[var(--color-brand-light)]/60"
                    aria-label="Add another image"
                  >
                    <span className="flex flex-col items-center text-xs gap-1">
                      <Plus className="size-5" />
                      Add more
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="text-xs text-muted-foreground flex items-center gap-1.5">
              <CloudUpload className="size-3.5" /> {snapshots.length} image{snapshots.length === 1 ? "" : "s"} ready. We'll read all sides together.
            </div>
            {err && <div className="text-sm text-red-600">{err}</div>}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={discardDraft} className="min-h-[46px]"><RefreshCcw className="size-4" /> Start over</Button>
              <Button onClick={processImage} className="min-h-[46px]" disabled={!snapshots.length}><Check className="size-4" /> Read {snapshots.length > 1 ? `${snapshots.length} sides` : "card"}</Button>
            </div>
          </div>
        )}

        {stage === "processing" && (
          <div className="rounded-2xl border bg-white p-6 text-center space-y-2">
            <div className="flex items-center justify-center gap-2">
              <Loader2 className="size-5 animate-spin text-[var(--color-brand-dark)]" />
              <div className="font-display text-lg font-semibold">Reading {snapshots.length > 1 ? `${snapshots.length} sides` : "card"}…</div>
            </div>
            <div className="text-sm text-muted-foreground">AI is extracting and merging the contact details.</div>
            <div className="text-[11px] text-muted-foreground">Images are already saved. Your scan won't be lost.</div>
          </div>
        )}

        {stage === "review" && data && (
          <div className="space-y-3">
            <div className="rounded-2xl border bg-white p-3 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={primarySnap} alt="" className="size-20 rounded-xl object-cover border" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-lg leading-tight">{data.name || "Untitled"}</div>
                <div className="text-sm text-muted-foreground truncate">{[data.role, data.company].filter(Boolean).join(" · ") || "Add details below"}</div>
                {snapshots.length > 1 && (
                  <div className="text-[11px] text-muted-foreground mt-0.5">{snapshots.length} images merged</div>
                )}
              </div>
              <div className="text-[11px] text-muted-foreground inline-flex items-center gap-1 shrink-0" aria-live="polite">
                {savingState === "saving" && (<><Loader2 className="size-3.5 animate-spin" /> Saving…</>)}
                {savingState === "saved" && (<><CloudCheck className="size-3.5 text-emerald-600" /> Saved</>)}
              </div>
            </div>

            {snapshots.length > 1 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
                {snapshots.map((s, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={s} alt={`Side ${i + 1}`} className="h-16 w-16 object-cover rounded-lg border shrink-0" />
                ))}
              </div>
            )}

            {ocrFailed && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Couldn't auto-read the card cleanly. Image is saved, fill in details below and they'll save automatically.
              </div>
            )}

            <div className="rounded-2xl border bg-white p-4 space-y-3">
              <Field label="Name"        value={data.name}       onChange={(v) => updateData({ ...data, name: v })} />
              <Field label="Role"        value={data.role}       onChange={(v) => updateData({ ...data, role: v })} />
              <Field label="Company"     value={data.company}    onChange={(v) => updateData({ ...data, company: v })} />
              <Field label="Phones"      value={(data.phones || []).join(", ")} onChange={(v) => updateData({ ...data, phones: v.split(",").map((s: string) => s.trim()).filter(Boolean) })} />
              <Field label="Emails"      value={(data.emails || []).join(", ")} onChange={(v) => updateData({ ...data, emails: v.split(",").map((s: string) => s.trim()).filter(Boolean) })} />
              <Field label="Website"     value={data.website}    onChange={(v) => updateData({ ...data, website: v })} />
              <Field label="Address"     value={data.address}    onChange={(v) => updateData({ ...data, address: v })} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setStarredV(!starred)} className={`control-46 rounded-xl border bg-white flex items-center justify-center gap-2 press ${starred ? "border-yellow-400 text-yellow-700 bg-yellow-50" : ""}`}>
                <Star className={`size-4 ${starred ? "fill-yellow-400" : ""}`} /> {starred ? "Starred" : "Star"}
              </button>
              <button onClick={() => setShortV(!shortlisted)} className={`control-46 rounded-xl border bg-white flex items-center justify-center gap-2 press ${shortlisted ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : ""}`}>
                <Bookmark className={`size-4 ${shortlisted ? "fill-current" : ""}`} /> {shortlisted ? "Shortlisted" : "Shortlist"}
              </button>
            </div>

            <Button onClick={() => setHandshakeOpen(true)} variant="dark" size="lg" className="w-full">
              <Handshake className="size-5" /> Handshake, log this meeting
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={scanAnother}><X className="size-4" /> Scan another</Button>
              <Button onClick={saveData}><Save className="size-4" /> Done</Button>
            </div>
          </div>
        )}
      </div>

      <HandshakeDialog
        open={handshakeOpen}
        onOpenChange={setHandshakeOpen}
        scannedCardId={recordId || null}
        initialContact={data ? {
          id: `scan:${recordId || "new"}`,
          name: data.name || "(scanned)",
          company: data.company || "",
          profession: data.role || "",
          phone: (data.phones || [])[0] || "",
        } : null}
      />
    </AppShell>
  );
}

function Field({ label, value, onChange }: { label: string; value: any; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <Input value={value || ""} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
