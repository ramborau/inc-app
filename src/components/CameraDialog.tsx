"use client";
import { BottomDrawer, BottomDrawerContent, BottomDrawerHeader, BottomDrawerTitle } from "./ui/bottom-drawer";
import { Button } from "./ui/button";
import { Camera, RefreshCcw, Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sfx } from "@/lib/sounds";

export function CameraDialog({
  open, onOpenChange, onCaptured, facing = "user", title = "Take a photo",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCaptured: (dataUrl: string) => void;
  facing?: "user" | "environment";
  title?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [snap, setSnap] = useState<string>("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) {
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
      setSnap(""); setErr("");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) { s.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => {});
        }
      } catch (e: any) {
        setErr(e?.message || "Camera unavailable.");
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
  }, [open, facing]);

  function capture() {
    const v = videoRef.current; const c = canvasRef.current;
    if (!v || !c) return;
    const w = v.videoWidth, h = v.videoHeight; if (!w || !h) return;
    c.width = w; c.height = h;
    const ctx = c.getContext("2d"); if (!ctx) return;
    ctx.drawImage(v, 0, 0, w, h);
    setSnap(c.toDataURL("image/jpeg", 0.85));
    sfx.tap();
  }

  return (
    <BottomDrawer open={open} onOpenChange={onOpenChange}>
      <BottomDrawerContent>
        <BottomDrawerHeader>
          <BottomDrawerTitle>{title}</BottomDrawerTitle>
        </BottomDrawerHeader>
        <div className="px-4 pt-3 pb-6 space-y-3">
          {!snap && (
            <div className="rounded-2xl overflow-hidden border bg-black aspect-square grid place-items-center relative">
              {err ? <div className="text-white p-4 text-center">{err}</div> : (
                <>
                  <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
                  <canvas ref={canvasRef} className="hidden" />
                  <div className="absolute inset-x-0 bottom-3 grid place-items-center">
                    <Button onClick={capture} size="lg" className="rounded-full size-16 grid place-items-center shadow-xl">
                      <Camera className="size-6" />
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
          {snap && (
            <>
              <div className="rounded-2xl overflow-hidden border bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={snap} alt="Captured" className="w-full" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => setSnap("")}><RefreshCcw className="size-4" /> Retake</Button>
                <Button onClick={() => { onCaptured(snap); onOpenChange(false); }}><Check className="size-4" /> Update</Button>
              </div>
              <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full"><X className="size-4" /> Cancel</Button>
            </>
          )}
        </div>
      </BottomDrawerContent>
    </BottomDrawer>
  );
}
