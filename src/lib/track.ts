// Tiny, fire-and-forget event logger used by client UIs.
export function track(kind: string, attendee_id?: string | null, meta?: any) {
  try {
    fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, attendee_id: attendee_id ?? null, meta: meta ?? null }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
