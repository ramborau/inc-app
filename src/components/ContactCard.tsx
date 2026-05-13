"use client";
import { Attendee } from "@/lib/data";
import { Phone, MessageCircle, Building2, MapPin, Share2, Eye, Heart, Handshake, CalendarPlus, Sparkles } from "lucide-react";
import { Badge } from "./ui/badge";
import { initials, telLink } from "@/lib/utils";
import { useState } from "react";
import { track } from "@/lib/track";
import { PhonePicker } from "./PhonePicker";
import { useRouter } from "next/navigation";
import { TaskDialog } from "./TaskDialog";
import { ContactImageModal } from "./ContactImageModal";

export function ContactCard({
  a,
  rank,
  isShortlisted,
  onOpen,
  onShortlist,
  onMeeting,
  onShare,
  onWhatsApp,
}: {
  a: Attendee;
  rank?: number;
  isShortlisted: boolean;
  onOpen: () => void;
  onShortlist: () => void;
  onMeeting: () => void;
  onShare: () => void;
  onWhatsApp: () => void;
}) {
  const router = useRouter();
  const phones = a.phones?.filter(p => p.e164) || [];
  const phone = phones[0]?.e164 || a.phone_primary?.e164 || "";
  const [imgErr, setImgErr] = useState(false);
  const showImg = a.profile_picture_url && !imgErr;
  const [pickIntent, setPickIntent] = useState<"call" | "wa" | null>(null);
  const [taskOpen, setTaskOpen] = useState(false);
  const [imgOpen, setImgOpen] = useState(false);

  function callHandler() {
    if (!phone) return;
    track("call", a.id);
    if (phones.length > 1) { setPickIntent("call"); return; }
    window.location.href = telLink(phone);
  }
  function waHandler() {
    if (!phone) { onWhatsApp(); return; }
    track("wa", a.id);
    if (phones.length > 1) { setPickIntent("wa"); return; }
    onWhatsApp();
  }

  function openProfile() {
    onOpen();
    // Always also navigate to the dedicated detail page so we never get a no-op.
    router.push(`/contacts/${encodeURIComponent(a.id)}`);
  }

  return (
    <div className="attendee-card group rounded-2xl bg-white p-4 flex flex-col gap-2.5 fade-in relative">
      {/* Right-side vertical button stack (#3) */}
      <div className="absolute top-3 right-3 flex flex-col items-center gap-1.5 z-10">
        <button
          type="button"
          title="View profile"
          aria-label="View profile"
          onClick={(e) => { e.stopPropagation(); openProfile(); }}
          className="size-8 rounded-full bg-white border grid place-items-center press hover:bg-[var(--color-brand-light)]/60 text-muted-foreground hover:text-[var(--color-brand-dark)]"
        >
          <Eye className="size-4" />
        </button>
        <button
          type="button"
          title={isShortlisted ? "Favorited" : "Favorite"}
          aria-label={isShortlisted ? "Favorited" : "Favorite"}
          onClick={(e) => { e.stopPropagation(); onShortlist(); }}
          className={`size-8 rounded-full grid place-items-center press border ${isShortlisted ? "bg-pink-500 border-pink-500 text-white" : "bg-white text-muted-foreground hover:text-pink-600 hover:bg-pink-50"}`}
        >
          <Heart className={`size-4 ${isShortlisted ? "fill-current" : ""}`} />
        </button>
        <button
          type="button"
          title="Share"
          aria-label="Share"
          onClick={(e) => { e.stopPropagation(); onShare(); }}
          className="size-8 rounded-full bg-white border grid place-items-center press hover:bg-[var(--color-brand-light)]/60 text-muted-foreground hover:text-[var(--color-brand-dark)]"
        >
          <Share2 className="size-4" />
        </button>
      </div>

      <div className="-m-2 p-2 rounded-xl space-y-1.5 pr-12">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setImgOpen(true); }}
            className="size-14 rounded-full overflow-hidden bg-[var(--color-brand-light)] grid place-items-center font-semibold text-[var(--color-brand-dark)] shrink-0 press"
            aria-label={`Preview ${a.name}`}
            title="Preview"
          >
            {showImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.profile_picture_url} alt={a.name} loading="lazy" decoding="async" onError={() => setImgErr(true)} className="w-full h-full object-cover" />
            ) : <span>{initials(a.name)}</span>}
          </button>
          <button
            type="button"
            onClick={openProfile}
            aria-label={`Open ${a.name}`}
            className="min-w-0 flex-1 text-left press rounded-md -my-1 py-1 hover:bg-[var(--color-brand-light)]/30 transition-colors"
          >
            <div className="flex items-center gap-1.5">
              <div className="text-base font-semibold truncate">{a.name}</div>
              {a.is_director && <Badge variant="dark" className="shrink-0">Director</Badge>}
              {typeof rank === "number" && rank > 0 && (
                <Badge variant="soft" className="shrink-0">★ {rank}</Badge>
              )}
            </div>
            <div className="text-xs text-muted-foreground truncate flex items-center gap-1">
              <Building2 className="size-3" /> {a.company || a.profession || "—"}
            </div>
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          {a.city && <Badge variant="outline" className="text-[11px]"><MapPin className="size-3" /> {a.city}</Badge>}
        </div>
        {(a.category || a.profession) && (
          <div className="flex items-center gap-2 text-[13px] text-foreground/80">
            <Sparkles className="size-4 text-[var(--color-brand-dark)] shrink-0" />
            <span className="truncate">{[a.category, a.profession].filter(Boolean).join(" | ")}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 gap-1 mt-1">
        <IconBtn label="Task" onClick={() => setTaskOpen(true)} icon={<CalendarPlus className="size-4" />} />
        <IconBtn label="Meeting" onClick={onMeeting} icon={<Handshake className="size-4" />} />
        <IconBtn label="WhatsApp" disabled={!phone} onClick={waHandler} icon={<MessageCircle className="size-4" />} />
        <IconBtn label="Call" disabled={!phone} onClick={callHandler} icon={<Phone className="size-4" />} />
      </div>

      <PhonePicker
        open={pickIntent !== null}
        onOpenChange={(v) => !v && setPickIntent(null)}
        phones={a.phones || []}
        intent={(pickIntent || "call") as "call" | "wa"}
        name={a.name}
        contact={a}
        source="card"
      />

      <TaskDialog
        open={taskOpen}
        onOpenChange={setTaskOpen}
        kind="todo"
        attendee={a}
        onCreated={() => setTaskOpen(false)}
      />

      <ContactImageModal
        open={imgOpen}
        onOpenChange={setImgOpen}
        name={a.name}
        company={a.company || a.profession || ""}
        category={[a.category, a.profession].filter(Boolean).join(" | ")}
        photoUrl={showImg ? a.profile_picture_url : ""}
      />
    </div>
  );
}

function IconBtn({ label, icon, onClick, disabled, active }: { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      disabled={disabled}
      className={`h-9 rounded-lg border bg-white flex items-center justify-center press disabled:opacity-40 ${active ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "hover:bg-[var(--color-brand-light)]/60"}`}
    >
      {icon}
    </button>
  );
}
