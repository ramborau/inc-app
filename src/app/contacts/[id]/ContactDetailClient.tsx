"use client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShareDialog } from "@/components/ShareDialog";
import { WhatsAppDialog } from "@/components/WhatsAppDialog";
import { HandshakeDialog } from "@/components/HandshakeDialog";
import { PhonePicker } from "@/components/PhonePicker";
import { Phone, MessageCircle, Globe, MapPin, Briefcase, Building2, Heart, Sparkles, Mail, Share2, Handshake, Target, Clock } from "lucide-react";
import type { Attendee } from "@/lib/data";
import { initials, telLink } from "@/lib/utils";
import { lookupCountry } from "@/lib/countries";
import { useState } from "react";
import { track } from "@/lib/track";

export default function ContactDetailClient({
  user, attendee, isShortlisted, unread,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  attendee: Attendee;
  isShortlisted: boolean;
  unread: number;
}) {
  const a = attendee;
  const phones = a.phones?.filter(p => p.e164) || [];
  const phone = phones[0]?.e164 || a.phone_primary?.e164 || "";
  const [imgErr, setImgErr] = useState(false);
  const showImg = a.profile_picture_url && !imgErr;
  const [shorted, setShorted] = useState(isShortlisted);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [pickIntent, setPickIntent] = useState<"call" | "wa" | null>(null);

  async function toggleShort() {
    const r = await fetch("/api/shortlist", { method: "POST", body: JSON.stringify({ attendee_id: a.id }), headers: { "Content-Type": "application/json" } });
    const d = await r.json();
    setShorted((d.list || []).includes(a.id));
  }

  function callTap() {
    if (!phone) return;
    track("call", a.id);
    if (phones.length > 1) { setPickIntent("call"); return; }
    window.location.href = telLink(phone);
  }
  function waTap() {
    track("wa", a.id);
    if (phones.length > 1) { setPickIntent("wa"); return; }
    setWaOpen(true);
  }

  return (
    <AppShell user={user} unread={unread} title="Contact">
      <div className="space-y-3 fade-in">
        <div className="rounded-2xl border bg-white p-4 flex items-center gap-3">
          <div className="size-16 rounded-full bg-[var(--color-brand-light)] grid place-items-center font-semibold text-[var(--color-brand-dark)] overflow-hidden">
            {showImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.profile_picture_url} alt={a.name} className="w-full h-full object-cover" onError={() => setImgErr(true)} />
            ) : initials(a.name)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <div className="font-semibold text-lg truncate">{a.name}</div>
              {a.is_director && <Badge variant="dark">Director</Badge>}
            </div>
            <div className="text-sm text-muted-foreground truncate">{a.designation || a.profession}</div>
            <div className="text-xs text-muted-foreground truncate">{a.company}</div>
          </div>
          <button
            onClick={toggleShort}
            aria-label={shorted ? "Favorited" : "Favorite"}
            className={`size-10 rounded-full grid place-items-center press border ${shorted ? "bg-pink-500 border-pink-500 text-white" : "bg-white text-muted-foreground hover:text-pink-600 hover:bg-pink-50"}`}
          >
            <Heart className={`size-5 ${shorted ? "fill-current" : ""}`} />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          <Button onClick={() => setShareOpen(true)} variant="outline" size="lg" className="h-14 flex-col gap-0.5">
            <Share2 className="size-5" />
            <span className="text-[11px]">Share</span>
          </Button>
          <Button onClick={() => setMeetingOpen(true)} variant="dark" size="lg" className="h-14 flex-col gap-0.5">
            <Handshake className="size-5" />
            <span className="text-[11px]">Meeting</span>
          </Button>
          <Button onClick={waTap} variant="default" size="lg" disabled={!phone} className="h-14 flex-col gap-0.5">
            <MessageCircle className="size-5" />
            <span className="text-[11px]">WhatsApp</span>
          </Button>
          <Button onClick={callTap} variant="outline" size="lg" disabled={!phone} className="h-14 flex-col gap-0.5">
            <Phone className="size-5" />
            <span className="text-[11px]">Call</span>
          </Button>
        </div>

        <div className="rounded-2xl border bg-white p-4 space-y-2">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Contact</div>
          {a.phones?.length ? a.phones.map((p, i) => {
            const c = lookupCountry(p.e164);
            return (
              <div key={i} className="flex items-center gap-2 text-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.flag} className="w-5 h-3.5 object-cover rounded-sm border" alt={c.name} />
                <span className="font-mono">{p.international || p.e164}</span>
                <Badge variant="outline" className="ml-auto">{p.phone_type || "—"}</Badge>
              </div>
            );
          }) : <div className="text-sm text-muted-foreground">No phone on file</div>}
          {a.email && (
            <div className="flex items-center gap-2 text-sm">
              <Mail className="size-4 text-muted-foreground" />
              <a className="underline truncate" href={`mailto:${a.email}`}>{a.email}</a>
            </div>
          )}
          {a.network_links?.length ? a.network_links.map((l, i) => (
            <div key={`nl-${i}`} className="flex items-center gap-2 text-sm">
              <Globe className="size-4 text-muted-foreground" />
              <a className="underline truncate" href={l.url} target="_blank" rel="noreferrer">{l.url}</a>
              {/linkedin/i.test(l.type || l.url) && <Badge variant="outline" className="ml-auto">LinkedIn</Badge>}
            </div>
          )) : null}
          {a.profile_url && (
            <Button asChild variant="outline" className="w-full mt-2">
              <a href={a.profile_url} target="_blank" rel="noreferrer"><Mail className="size-4" /> Send a message via BNI</a>
            </Button>
          )}
        </div>

        <div className="rounded-2xl border bg-white p-4 space-y-2">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Business</div>
          <Row icon={<Building2 className="size-4" />}>{a.company || "—"}</Row>
          {a.profession && <Row icon={<Briefcase className="size-4" />}>{a.profession}</Row>}
          {a.category && <Row icon={<Sparkles className="size-4" />}>{a.category}</Row>}
          {a.company_website && <Row icon={<Globe className="size-4" />}><a className="underline" href={a.company_website} target="_blank" rel="noreferrer">{a.company_website}</a></Row>}
          {a.company_address
            ? <div className="text-sm whitespace-pre-line text-muted-foreground border-l-2 pl-3 mt-1">{a.company_address}</div>
            : a.address && (a.address.line1 || a.address.city || a.address.postcode)
              ? <div className="text-sm whitespace-pre-line text-muted-foreground border-l-2 pl-3 mt-1">{[a.address.line1, a.address.line2, a.address.city, a.address.state, a.address.postcode, a.address.country].filter(Boolean).join("\n")}</div>
              : null}
        </div>

        {(a.ideal_referral || a.top_problem_solved || a.ideal_referral_partner || a.top_product || a.my_business || a.tops_extras?.my_favorite_bni_story || a.tops_extras?.my_ideal_referral_partner) && (
          <div className="rounded-2xl border bg-white p-4 space-y-3">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">BNI Profile</div>
            {a.my_business && <KV label="My Business">{a.my_business}</KV>}
            {a.ideal_referral && <KV label="Ideal Referral">{a.ideal_referral}</KV>}
            {a.top_problem_solved && <KV label="Top Problem Solved">{a.top_problem_solved}</KV>}
            {(a.ideal_referral_partner || a.tops_extras?.my_ideal_referral_partner) && <KV label="Ideal Referral Partner">{a.ideal_referral_partner || a.tops_extras?.my_ideal_referral_partner}</KV>}
            {a.top_product && <KV label="Top Product">{a.top_product}</KV>}
            {a.tops_extras?.my_favorite_bni_story && <KV label="My Favorite BNI Story">{a.tops_extras.my_favorite_bni_story}</KV>}
          </div>
        )}

        {a.gains && Object.values(a.gains).some(Boolean) && (
          <div className="rounded-2xl border bg-white p-4 space-y-3">
            <div className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1"><Target className="size-3.5" /> GAINS Profile</div>
            {a.gains.goals && <KV label="Goals">{a.gains.goals}</KV>}
            {a.gains.accomplishments && <KV label="Accomplishments">{a.gains.accomplishments}</KV>}
            {a.gains.interests && <KV label="Interests">{a.gains.interests}</KV>}
            {a.gains.networks && <KV label="Networks">{a.gains.networks}</KV>}
            {a.gains.skills && <KV label="Skills">{a.gains.skills}</KV>}
          </div>
        )}

        {a.bio_extra && Object.values(a.bio_extra).some(Boolean) && (
          <div className="rounded-2xl border bg-white p-4 space-y-3">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">About them</div>
            {a.bio_extra.years_in_business != null && a.bio_extra.years_in_business !== "" && <KV label="Years in Business">{String(a.bio_extra.years_in_business)}</KV>}
            {a.bio_extra.previous_jobs && a.bio_extra.previous_jobs !== "--" && <KV label="Previous Jobs">{a.bio_extra.previous_jobs}</KV>}
            {a.bio_extra.hobbies_interests && <KV label="Hobbies & Interests">{a.bio_extra.hobbies_interests}</KV>}
            {a.bio_extra.city_residence && <KV label="Lives in">{a.bio_extra.city_residence}{a.bio_extra.city_years ? ` (${a.bio_extra.city_years} years)` : ""}</KV>}
            {a.bio_extra.desire && <KV label="Desire">{a.bio_extra.desire}</KV>}
            {a.bio_extra.key_to_success && <KV label="Key to Success">{a.bio_extra.key_to_success}</KV>}
            {a.bio_extra.something_no_one_knows && <KV label="Something no one knows">{a.bio_extra.something_no_one_knows}</KV>}
          </div>
        )}

        {a.membership?.bni_member_for && (
          <div className="rounded-2xl border bg-white p-4 space-y-1">
            <div className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1"><Clock className="size-3.5" /> Membership</div>
            <Row icon={<Sparkles className="size-4" />}>BNI member for {a.membership.bni_member_for}</Row>
            {a.membership.role_info && <div className="text-xs text-muted-foreground whitespace-pre-line" dangerouslySetInnerHTML={{ __html: a.membership.role_info }} />}
          </div>
        )}

        <div className="rounded-2xl border bg-white p-4 space-y-1">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Chapter & Location</div>
          {a.chapter_name && <Row icon={<Sparkles className="size-4" />}>{a.chapter_name}</Row>}
          {a.region && <Row icon={<Sparkles className="size-4" />}>Region: {a.region}</Row>}
          {(a.city || a.state) && <Row icon={<MapPin className="size-4" />}>{[a.city, a.state].filter(Boolean).join(", ")}</Row>}
          {a.cross_chapter?.length ? <div className="text-xs text-muted-foreground mt-1">Also in: {a.cross_chapter.map((c: any) => c.chapter_name).filter(Boolean).join(", ")}</div> : null}
        </div>
      </div>

      <HandshakeDialog
        open={meetingOpen}
        onOpenChange={setMeetingOpen}
        initialContact={{
          id: a.id,
          name: a.name,
          company: a.company,
          profession: a.profession,
          chapter_name: a.chapter_name,
          profile_picture_url: a.profile_picture_url,
          phone,
        }}
      />
      <ShareDialog open={shareOpen} onOpenChange={setShareOpen} attendee={a} />
      <WhatsAppDialog open={waOpen} onOpenChange={setWaOpen} attendee={a} />
      <PhonePicker
        open={pickIntent !== null}
        onOpenChange={(v) => !v && setPickIntent(null)}
        phones={a.phones || []}
        intent={(pickIntent || "call") as "call" | "wa"}
        name={a.name}
        contact={a}
        source="inc"
      />
    </AppShell>
  );
}

function Row({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return <div className="flex items-center gap-2 text-sm">{icon}<span className="truncate">{children}</span></div>;
}
function KV({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="text-sm">
      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-0.5">{label}</div>
      <div className="whitespace-pre-line">{children}</div>
    </div>
  );
}
