"use client";
import {
  Phone, MessageCircle, Building2, MapPin, Share2, Eye, Heart,
  Handshake, CalendarPlus, Sparkles,
} from "lucide-react";
import { ContactImageModal } from "./ContactImageModal";
import { Badge } from "./ui/badge";
import { initials, telLink, whatsappLink } from "@/lib/utils";
import { defaultWAGreeting } from "@/lib/wa";
import { useState } from "react";
import { track } from "@/lib/track";
import { PhonePicker } from "./PhonePicker";
import { useRouter } from "next/navigation";
import { TaskDialog } from "./TaskDialog";
import type { Attendee, Phone as PhoneShape } from "@/lib/data";
import type { Task } from "@/lib/db";

export type UnifiedRow = {
  id: string;
  name: string;
  company?: string;
  profession?: string;
  category?: string;
  chapter_name?: string;
  city?: string;
  region?: string;
  profile_picture_url?: string;
  is_director?: boolean;
  has_phone: boolean;
  source: "inc" | "bni";
  // When caller already has full phone data (Attendee path), pass these to skip lazy fetch.
  phones?: PhoneShape[];
  phone_primary?: PhoneShape | null;
};

export function UnifiedContactCard({
  row, isShortlisted, onShortlist, onShare, onMeeting, onWhatsApp, onTaskCreated, rank,
}: {
  row: UnifiedRow;
  isShortlisted?: boolean;
  onShortlist?: () => void;
  onShare?: () => void;
  onMeeting?: () => void;
  onWhatsApp?: () => void;
  onTaskCreated?: (t: Task) => void;
  rank?: number;
}) {
  const router = useRouter();
  const [imgErr, setImgErr] = useState(false);
  const showImg = !!row.profile_picture_url && !imgErr;
  const [pickIntent, setPickIntent] = useState<"call" | "wa" | null>(null);
  const [taskOpen, setTaskOpen] = useState(false);
  const [imgOpen, setImgOpen] = useState(false);
  const [resolvedPhones, setResolvedPhones] = useState<PhoneShape[] | null>(
    row.phones && row.phones.length ? row.phones.filter(p => p.e164) : null
  );
  const [resolvingFor, setResolvingFor] = useState<"call" | "wa" | null>(null);

  // Effective phone list (provided or resolved).
  const phones = resolvedPhones || [];
  const phone = phones[0]?.e164 || row.phone_primary?.e164 || "";
  const canPhone = !!phone || row.has_phone;

  async function ensurePhones(): Promise<PhoneShape[]> {
    if (resolvedPhones) return resolvedPhones;
    if (row.source !== "bni") {
      // INC path: caller should have passed phones — but be defensive.
      return [];
    }
    try {
      const r = await fetch(`/api/bni/profile/${encodeURIComponent(row.id)}`);
      if (!r.ok) return [];
      const d = await r.json();
      const list: PhoneShape[] = (d?.phones || []).filter((p: PhoneShape) => p?.e164);
      setResolvedPhones(list);
      return list;
    } catch {
      return [];
    }
  }

  async function callHandler() {
    if (!canPhone) return;
    if (resolvedPhones === null && row.source === "bni") {
      setResolvingFor("call");
      const list = await ensurePhones();
      setResolvingFor(null);
      if (!list.length) return;
      track("call", row.id, { source: row.source });
      if (list.length > 1) { setPickIntent("call"); return; }
      window.location.href = telLink(list[0].e164!);
      return;
    }
    if (!phone) return;
    track("call", row.id, { source: row.source });
    if (phones.length > 1) { setPickIntent("call"); return; }
    window.location.href = telLink(phone);
  }

  async function waHandler() {
    if (!canPhone) { onWhatsApp?.(); return; }
    if (resolvedPhones === null && row.source === "bni") {
      setResolvingFor("wa");
      const list = await ensurePhones();
      setResolvingFor(null);
      if (!list.length) { onWhatsApp?.(); return; }
      track("wa", row.id, { source: row.source });
      if (list.length > 1) { setPickIntent("wa"); return; }
      window.open(whatsappLink(list[0].e164!, defaultWAGreeting(row, "bni")), "_blank");
      return;
    }
    if (!phone) { onWhatsApp?.(); return; }
    track("wa", row.id, { source: row.source });
    if (phones.length > 1) { setPickIntent("wa"); return; }
    if (onWhatsApp) {
      onWhatsApp();
    } else {
      window.open(whatsappLink(phone, defaultWAGreeting(row, row.source === "bni" ? "bni" : "card")), "_blank");
    }
  }

  function openProfile() {
    const path = row.source === "bni"
      ? `/bni/${encodeURIComponent(row.id)}`
      : `/contacts/${encodeURIComponent(row.id)}`;
    router.push(path);
  }

  // Synthetic Attendee for TaskDialog — TaskDialog only reads name / company / profession / picture / id.
  const taskAttendee = {
    id: row.id,
    name: row.name,
    company: row.company || "",
    designation: "",
    profession: row.profession || "",
    category: "",
    chapter_name: row.chapter_name || "",
    city: row.city || "",
    state: "",
    region: row.region || "",
    company_address: "",
    company_website: "",
    my_business: "",
    avatar: "",
    profile_picture_url: row.profile_picture_url || "",
    profile_url: "",
    phones: row.phones || [],
    phone_primary: row.phone_primary || null,
    social_links: [],
    ideal_referral: "",
    top_problem_solved: "",
    ideal_referral_partner: "",
    top_product: "",
    is_director: !!row.is_director,
    director_regions: [],
    cross_chapter: [],
  } as unknown as Attendee;

  return (
    <div className="attendee-card group rounded-2xl border bg-white p-4 flex flex-col gap-2.5 fade-in relative">
      {/* INC red badge in top-left corner */}
      {row.source === "inc" && (
        <span className="absolute top-3 left-3 z-10 text-[10px] uppercase rounded bg-red-500 text-white px-1 font-bold tracking-wider">
          INC
        </span>
      )}
      {/* Right-side vertical button stack: Eye / Heart / Share */}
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
          onClick={(e) => { e.stopPropagation(); onShortlist?.(); }}
          className={`size-8 rounded-full grid place-items-center press border ${isShortlisted ? "bg-pink-500 border-pink-500 text-white" : "bg-white text-muted-foreground hover:text-pink-600 hover:bg-pink-50"}`}
        >
          <Heart className={`size-4 ${isShortlisted ? "fill-current" : ""}`} />
        </button>
        <button
          type="button"
          title="Share"
          aria-label="Share"
          onClick={(e) => { e.stopPropagation(); onShare?.(); }}
          className="size-8 rounded-full bg-white border grid place-items-center press hover:bg-[var(--color-brand-light)]/60 text-muted-foreground hover:text-[var(--color-brand-dark)]"
        >
          <Share2 className="size-4" />
        </button>
      </div>

      <div className={`flex items-center gap-3 pr-12 ${row.source === "inc" ? "pl-8" : ""}`}>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setImgOpen(true); }}
          className="size-14 rounded-full overflow-hidden bg-[var(--color-brand-light)] grid place-items-center font-semibold text-[var(--color-brand-dark)] shrink-0 press"
          aria-label={`Preview ${row.name}`}
          title="Preview"
        >
          {showImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.profile_picture_url} alt={row.name} loading="lazy" decoding="async" onError={() => setImgErr(true)} className="w-full h-full object-cover" />
          ) : <span>{initials(row.name)}</span>}
        </button>
        <button
          type="button"
          onClick={openProfile}
          aria-label={`Open ${row.name}`}
          className="min-w-0 flex-1 text-left press rounded-md -my-1 py-1 hover:bg-[var(--color-brand-light)]/30 transition-colors"
        >
          <div className="flex items-center gap-1.5">
            <div className="text-base font-semibold truncate">{row.name}</div>
            {row.is_director && <Badge variant="dark" className="shrink-0">Director</Badge>}
            {typeof rank === "number" && rank > 0 && (
              <Badge variant="soft" className="shrink-0">★ {rank}</Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground truncate flex items-center gap-1">
            <Building2 className="size-3" /> {row.company || row.profession || "—"}
          </div>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 text-[11px]">
        {row.city && <Badge variant="outline" className="text-[11px]"><MapPin className="size-3" /> {row.city}</Badge>}
      </div>
      {(row.category || row.profession) && (
        <div className="flex items-center gap-2 text-[13px] text-foreground/80">
          <Sparkles className="size-4 text-[var(--color-brand-dark)] shrink-0" />
          <span className="truncate">{[row.category, row.profession].filter(Boolean).join(" | ")}</span>
        </div>
      )}

      <div className="grid grid-cols-4 gap-1 mt-1">
        <IconBtn label="Task" onClick={() => setTaskOpen(true)} icon={<CalendarPlus className="size-4" />} />
        <IconBtn label="Meeting" onClick={() => onMeeting?.()} icon={<Handshake className="size-4" />} />
        <IconBtn
          label={canPhone ? "WhatsApp" : "No phone on file"}
          disabled={!canPhone || resolvingFor === "wa"}
          onClick={waHandler}
          icon={<MessageCircle className="size-4" />}
        />
        <IconBtn
          label={canPhone ? "Call" : "No phone on file"}
          disabled={!canPhone || resolvingFor === "call"}
          onClick={callHandler}
          icon={<Phone className="size-4" />}
        />
      </div>

      <PhonePicker
        open={pickIntent !== null}
        onOpenChange={(v) => !v && setPickIntent(null)}
        phones={phones}
        intent={(pickIntent || "call") as "call" | "wa"}
        name={row.name}
        contact={row}
        source={row.source === "bni" ? "bni" : "card"}
      />

      <TaskDialog
        open={taskOpen}
        onOpenChange={setTaskOpen}
        kind="todo"
        attendee={taskAttendee}
        onCreated={(t) => { setTaskOpen(false); onTaskCreated?.(t); }}
      />

      <ContactImageModal
        open={imgOpen}
        onOpenChange={setImgOpen}
        name={row.name}
        company={row.company || row.profession || ""}
        category={[row.category, row.profession].filter(Boolean).join(" | ")}
        photoUrl={showImg ? row.profile_picture_url : ""}
      />
    </div>
  );
}

function IconBtn({
  label, icon, onClick, disabled, active,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      disabled={disabled}
      className={`h-9 rounded-lg border bg-white flex items-center justify-center press disabled:opacity-40 disabled:cursor-not-allowed ${active ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "hover:bg-[var(--color-brand-light)]/60"}`}
    >
      {icon}
    </button>
  );
}
