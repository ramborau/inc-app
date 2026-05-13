"use client";
import { AppShell } from "@/components/AppShell";
import { Phone, MessageCircle, Building2, MapPin, Briefcase, Share2, Eye } from "lucide-react";
import { initials, telLink, whatsappLink } from "@/lib/utils";
import { defaultWAGreeting } from "@/lib/wa";
import { useState } from "react";

type Profile = {
  id: string; name: string; company: string; designation: string; profession: string;
  category: string; chapter_name: string; city: string; state: string; region: string;
  profile_picture_url: string; is_director: boolean; my_business: string;
  phones: { e164?: string; international?: string; phone_type?: string; valid?: boolean }[];
  phone_primary?: { e164?: string; international?: string };
};

export function BniProfileClient({
  user, unread, profile,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  unread: number;
  profile: Profile;
}) {
  const [imgErr, setImgErr] = useState(false);
  const showImg = profile.profile_picture_url && !imgErr;
  const phones = (profile.phones || []).filter(p => p.e164);
  const phone = profile.phone_primary?.e164 || phones[0]?.e164 || "";

  return (
    <AppShell user={user} unread={unread} title={profile.name}>
      <div className="space-y-3 fade-in">
        {/* Hero */}
        <div className="rounded-2xl border bg-white p-4 flex items-start gap-4">
          <div className="size-20 rounded-2xl overflow-hidden bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-display font-semibold text-2xl shrink-0">
            {showImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.profile_picture_url} alt={profile.name} onError={() => setImgErr(true)} className="w-full h-full object-cover" />
            ) : initials(profile.name)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="font-display text-xl font-semibold">{profile.name}</div>
              {profile.is_director && (
                <span className="text-[10px] uppercase tracking-wide rounded bg-[var(--color-brand-dark)] text-white px-1.5 py-0.5 font-bold">Director</span>
              )}
            </div>
            {profile.designation && profile.designation !== "member" && (
              <div className="text-xs text-muted-foreground capitalize">{profile.designation}</div>
            )}
            {profile.company && (
              <div className="text-sm mt-1 flex items-center gap-1 text-foreground"><Building2 className="size-3.5" /> {profile.company}</div>
            )}
            {profile.profession && (
              <div className="text-xs text-muted-foreground mt-0.5 flex items-start gap-1"><Briefcase className="size-3 mt-0.5 shrink-0" /> {profile.profession}</div>
            )}
          </div>
        </div>

        {/* Chapter / location */}
        <div className="rounded-2xl border bg-white p-4 space-y-1.5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Chapter</div>
          <div className="font-medium">{profile.chapter_name || "—"}</div>
          {(profile.city || profile.region) && (
            <div className="text-sm text-muted-foreground flex items-center gap-1">
              <MapPin className="size-3.5" /> {[profile.city, profile.region].filter(Boolean).join(" · ")}
            </div>
          )}
        </div>

        {/* About / my_business */}
        {profile.my_business && (
          <div className="rounded-2xl border bg-white p-4">
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">About the business</div>
            <div className="text-sm whitespace-pre-line leading-relaxed">{profile.my_business}</div>
          </div>
        )}

        {/* Phones */}
        {phones.length > 0 && (
          <div className="rounded-2xl border bg-white p-4 space-y-2">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Contact</div>
            {phones.map((p, i) => (
              <div key={`${p.e164}-${i}`} className="flex items-center gap-2">
                <Phone className="size-4 text-muted-foreground" />
                <div className="flex-1 text-sm">{p.international || p.e164}</div>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{p.phone_type || ""}</span>
              </div>
            ))}
          </div>
        )}

        {/* Action row */}
        {phone && (
          <div className="grid grid-cols-2 gap-2">
            <a href={telLink(phone)} className="control-46 rounded-xl bg-[var(--color-brand-primary)] text-white font-medium flex items-center justify-center gap-2 press">
              <Phone className="size-4" /> Call
            </a>
            <a href={whatsappLink(phone, defaultWAGreeting(profile, "bni"))} target="_blank" rel="noopener noreferrer" className="control-46 rounded-xl border bg-white font-medium flex items-center justify-center gap-2 press">
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          </div>
        )}
      </div>
    </AppShell>
  );
}
