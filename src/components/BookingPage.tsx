"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Phone, ArrowLeft, ArrowRight, CalendarCheck, Globe, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatedInput } from "@/components/ui/AnimatedInput";
import { PhoneInput, type PhoneChange } from "@/components/ui/phone-input";
import AnimatedBorderTrail from "@/components/ui/animated-border-trail";
import Confetti from "@/components/Confetti";
import type { Owner } from "@/lib/owners";
import { SLOTS } from "@/lib/owners";
import { cn, initials } from "@/lib/utils";

type Props = { owner: Owner; prefill?: { name?: string; phone?: string } };

type Step = "pick" | "form";

const SELECT_BG = "#128c7e";
const SELECT_BG_LIGHT = "#dafffb";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Slot start hour in 24h — used to disable slots that have already started today.
const SLOT_START_HOUR: Record<string, number> = {
  "9-12": 9,
  "12-3": 12,
  "3-7": 15,
  "7-9": 19,
};

// The last slot of the day starts at 19:00 — once we cross that hour, the date is "fully past"
// and the rolling window logic applies.
const LAST_SLOT_START_HOUR = 19;

// Base window is the 14th–17th of the current month. If the 14th has fully passed,
// add the 18th *once* (so the window slides forward by one). After that, dates only
// drop off as they expire — never add anything beyond the 18th.
function bookableDays(now: Date): Date[] {
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayY = now.getFullYear();
  const todayM = now.getMonth();
  const todayD = now.getDate();

  const isFullyPast = (day: number) => {
    if (year !== todayY || month !== todayM) {
      // We render dates relative to the current calendar month. Anything in a past month is past.
      return new Date(year, month, day) < new Date(todayY, todayM, todayD);
    }
    if (day < todayD) return true;
    if (day > todayD) return false;
    return now.getHours() >= LAST_SLOT_START_HOUR; // today, but the last slot has already started
  };

  let dayNumbers: number[] = [14, 15, 16, 17];
  if (isFullyPast(14)) dayNumbers = [15, 16, 17, 18]; // one-time slide forward when 14 expires
  dayNumbers = dayNumbers.filter((d) => !isFullyPast(d));

  return dayNumbers.map((d) => new Date(year, month, d));
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function isToday(d: Date): boolean {
  const t = new Date();
  return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate();
}

function isSlotPastForDate(dateIso: string, slotId: string): boolean {
  const d = new Date(`${dateIso}T00:00:00`);
  if (!isToday(d)) return false;
  const startHour = SLOT_START_HOUR[slotId];
  if (startHour == null) return false;
  return new Date().getHours() >= startHour;
}

function FieldLabel({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block w-full">
      <span className="block text-[13px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 px-0.5">
        {label}
      </span>
      {children}
    </label>
  );
}

// Render an intro string with **bold** segments. Light surface variant.
function FormattedIntro({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <p className="text-[14px] sm:text-[15px] text-foreground/75 mt-1 line-clamp-2 sm:line-clamp-3 leading-snug sm:leading-relaxed">
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <strong key={i} className="text-[var(--color-brand-dark)] font-semibold">{p.slice(2, -2)}</strong>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        ),
      )}
    </p>
  );
}

export default function BookingPage({ owner, prefill }: Props) {
  // Recompute the rolling date window every minute so the page self-heals across
  // the 19:00 boundary without a manual refresh.
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  const days = React.useMemo(() => bookableDays(now), [now]);

  // Default-select the first available date (14 today; 15 once 14 expires; etc.)
  const defaultDateIso = days[0] ? isoDate(days[0]) : null;
  const [selectedDate, setSelectedDate] = React.useState<string | null>(defaultDateIso);
  const [selectedSlot, setSelectedSlot] = React.useState<string | null>(null);
  const [step, setStep] = React.useState<Step>("pick");

  // If the rolling window slides and our selected date falls off, snap to the new first.
  React.useEffect(() => {
    if (!selectedDate) {
      if (defaultDateIso) setSelectedDate(defaultDateIso);
      return;
    }
    const stillVisible = days.some((d) => isoDate(d) === selectedDate);
    if (!stillVisible) {
      setSelectedDate(defaultDateIso);
      setSelectedSlot(null);
    }
  }, [days, selectedDate, defaultDateIso]);

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<{ first_name: string; date: string; slot: string } | null>(null);

  // Optional URL prefill: ?name=John+Doe&phone=+919876543210 lets us skip the
  // form pane entirely and take them straight to "Book Meeting" once they pick
  // a slot. Useful when this page is opened from an in-app deep link.
  const sp = useSearchParams();
  // Prefer explicit URL params; fall back to the server-resolved prefill (from `?id=`)
  // so a single short link in a WhatsApp / email template can prefill name + phone
  // without the sender templating each guest's contact details.
  const urlName = ((sp?.get("name") || "").trim() || (prefill?.name || "").trim());
  const urlPhoneRaw = ((sp?.get("phone") || sp?.get("mobile") || "").trim() || (prefill?.phone || "").trim());
  const urlPhone = urlPhoneRaw.replace(/[^\d+]/g, "");
  const nameParts0 = urlName.split(/\s+/).filter(Boolean);
  const prefilled =
    nameParts0.length >= 2 &&
    nameParts0[0].length >= 2 &&
    /^\+?\d{8,15}$/.test(urlPhone);

  const [fullName, setFullName] = React.useState(prefilled ? urlName : "");
  const [nameValid, setNameValid] = React.useState(prefilled);
  const [phone, setPhone] = React.useState<PhoneChange>(
    prefilled
      ? { e164: urlPhone.startsWith("+") ? urlPhone : `+${urlPhone}`, country: "IN", valid: true }
      : { e164: "", country: "IN", valid: false },
  );

  function handlePickSlot(slotId: string) {
    // Slots are tentative — multiple bookings allowed; only past-today is hard-blocked.
    if (selectedDate && isSlotPastForDate(selectedDate, slotId)) return;
    setSelectedSlot(slotId);
    setSubmitError(null);
  }

  const stepLabel = React.useMemo(() => {
    if (!selectedDate || !selectedSlot) return "";
    const d = new Date(`${selectedDate}T00:00:00`);
    const day = DAY_NAMES[d.getDay()];
    const slot = SLOTS.find((s) => s.id === selectedSlot);
    return `${day}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} · ${slot?.label || ""}`;
  }, [selectedDate, selectedSlot]);

  const successPretty = React.useMemo(() => {
    if (!success) return "";
    const d = new Date(`${success.date}T00:00:00`);
    const slot = SLOTS.find((s) => s.id === success.slot);
    return `${DAY_LONG[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}, ${slot?.label || ""}`;
  }, [success]);

  function resetAll() {
    setSuccess(null);
    setSelectedDate(defaultDateIso);
    setSelectedSlot(null);
    setStep("pick");
    setFullName("");
    setPhone({ e164: "", country: "IN", valid: false });
    setNameValid(false);
    setSubmitError(null);
  }

  const pickComplete = !!selectedDate && !!selectedSlot;
  const formComplete = nameValid && phone.valid;

  function goToForm() {
    if (!pickComplete) return;
    setSubmitError(null);
    setStep("form");
  }
  function backToPick() {
    setSubmitError(null);
    setStep("pick");
  }

  async function handleSubmit() {
    if (!selectedDate || !selectedSlot || !formComplete || submitting) return;
    const dateAtSubmit = selectedDate;
    const slotAtSubmit = selectedSlot;
    const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
    const firstAtSubmit = nameParts[0] || "";
    const lastAtSubmit = nameParts.slice(1).join(" ") || "";
    const payload = {
      owner_id: owner.id,
      first_name: firstAtSubmit,
      last_name: lastAtSubmit,
      phone_e164: phone.e164,
      phone_country: phone.country,
      url: null,
      date: dateAtSubmit,
      slot: slotAtSubmit,
    };

    // Optimistic success (slots are tentative — never blocked server-side).
    setSubmitError(null);
    setSuccess({ first_name: firstAtSubmit, date: dateAtSubmit, slot: slotAtSubmit });
    setSubmitting(true);

    try {
      const r = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setSuccess(null);
        setStep(prefilled ? "pick" : "form");
        setSubmitError(j?.error || "Something went wrong. Try again.");
      }
    } catch (e: any) {
      setSuccess(null);
      setStep(prefilled ? "pick" : "form");
      setSubmitError(e?.message || "Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // Sticky footer button text/handler depend on which step we're on.
  // When name+phone come pre-filled via URL params, step-1 jumps straight to
  // "Book Meeting" (no form pane).
  const inPick = step === "pick";
  const directBook = inPick && prefilled && pickComplete;
  const footerLabel = directBook
    ? (submitting ? "Booking…" : "Book Meeting")
    : inPick
      ? (pickComplete ? "Continue" : selectedDate ? "Pick a Time Slot" : "Pick a Date")
      : (submitting ? "Booking…" : "Book Meeting");
  const footerDisabled = directBook
    ? submitting
    : inPick
      ? !pickComplete
      : (!formComplete || submitting);
  const footerOnClick = directBook ? handleSubmit : (inPick ? goToForm : handleSubmit);
  const FooterLeadingIcon = directBook || !inPick ? CalendarCheck : null;
  const FooterTrailingIcon = inPick && !directBook ? ArrowRight : null;

  return (
    <main className="h-dvh w-full flex flex-col bg-[var(--background)] overflow-hidden">
      {/* App-shell header: hero card, never scrolls. */}
      <header className="shrink-0 px-3 sm:px-4 pt-[max(env(safe-area-inset-top,0px),12px)] pb-2">
        <div className="max-w-xl mx-auto">
          <section className="rounded-2xl sm:rounded-3xl border bg-white shadow-sm overflow-hidden border-[var(--border)]">
            <div className="flex items-stretch gap-0 min-h-[96px] sm:min-h-[124px]">
              <Avatar owner={owner} />
              <div className="flex-1 min-w-0 py-3 sm:py-3.5 pl-3 sm:pl-4 pr-2 flex flex-col justify-center">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-[21px] font-display font-bold tracking-tight leading-tight text-foreground">{owner.name}</h1>
                </div>
                <div className="text-[12px] sm:text-[13px] uppercase tracking-wider text-[var(--color-brand-dark)]/80 font-semibold mt-0.5">
                  {owner.company}
                </div>
                <FormattedIntro text={owner.intro} />
              </div>
              <div className="flex flex-col self-stretch border-l border-[var(--border)] divide-y divide-[var(--border)] shrink-0">
                {owner.website && (
                  <a
                    href={owner.website}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={`${owner.name} website`}
                    title="Website"
                    className="flex-1 w-11 sm:w-12 grid place-items-center text-[var(--color-brand-dark)] hover:bg-[var(--color-brand-light)]/60 press"
                  >
                    <Globe className="size-5" />
                  </a>
                )}
                {owner.phone && (
                  <a
                    href={`tel:+${owner.phone.replace(/\D/g, "")}`}
                    aria-label={`Call ${owner.name}`}
                    title="Call"
                    className="flex-1 w-11 sm:w-12 grid place-items-center text-[var(--color-brand-primary)] hover:bg-[var(--color-brand-light)]/60 press"
                  >
                    <Phone className="size-5" />
                  </a>
                )}
              </div>
            </div>
          </section>
        </div>
      </header>

      {/* Scrollable body — momentum scroll on mobile, body never scrolls behind it. */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4 pt-3" style={{ WebkitOverflowScrolling: "touch" as any }}>
        <div className="max-w-xl mx-auto pb-4">

          {/* Sliding pane container — pick (dates+slots) ↔ form */}
          <div className="relative overflow-hidden">
        <div
          className={cn(
            "flex w-full transition-transform duration-[600ms] ease-in-out will-change-transform",
            step === "form" ? "-translate-x-1/2" : "translate-x-0",
          )}
          style={{ width: "200%" }}
        >
          {/* PANE 1 — Pick date + slot */}
          <div className="w-1/2 shrink-0 pr-2 space-y-6" aria-hidden={step !== "pick"}>
            <section>
              <h2 className="text-[18px] font-normal uppercase tracking-wider text-muted-foreground px-1 mb-2">Pick a Date</h2>
              <div className="grid grid-cols-4 gap-2 sm:flex sm:gap-2 sm:overflow-x-auto sm:no-scrollbar sm:pb-2 sm:-mx-1 sm:px-1">
                {days.map((d) => {
                  const iso = isoDate(d);
                  const sel = selectedDate === iso;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => { setSelectedDate(iso); setSelectedSlot(null); }}
                      className={cn(
                        "h-[90px] sm:h-[82px] rounded-2xl border flex flex-col items-center justify-center pop",
                        "sm:shrink-0 sm:w-[76px]",
                        "uppercase",
                        sel
                          ? "shadow-sm font-bold"
                          : "bg-white text-foreground border-[var(--border)] hover:border-[#128c7e] font-normal",
                      )}
                      style={sel ? { background: SELECT_BG_LIGHT, borderColor: SELECT_BG, color: SELECT_BG } : undefined}
                    >
                      <span className={cn("text-[16px] sm:text-[15px] uppercase tracking-wide", sel ? "" : "text-muted-foreground")}>{DAY_NAMES[d.getDay()]}</span>
                      <span className={cn("text-[30px] sm:text-[28px] leading-none mt-1.5", sel ? "font-extrabold" : "font-semibold")}>{d.getDate()}</span>
                    </button>
                  );
                })}
                {days.length === 0 && (
                  <div className="text-sm text-muted-foreground px-1 py-3">
                    No more dates available this month.
                  </div>
                )}
              </div>
            </section>

            {selectedDate && (
              <section>
                <h2 className="text-[18px] font-normal uppercase tracking-wider text-muted-foreground px-1 mb-2">Choose a Time Slot</h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
                  {SLOTS.map((slot) => {
                    const past = isSlotPastForDate(selectedDate, slot.id);
                    const disabled = past;
                    const sel = selectedSlot === slot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handlePickSlot(slot.id)}
                        aria-disabled={disabled}
                        className={cn(
                          "rounded-xl border px-3 text-[18px] uppercase pop transition tracking-wide",
                          "min-h-[64px] sm:min-h-[60px] flex items-center justify-center text-center",
                          disabled
                            ? "bg-[var(--muted)] text-muted-foreground line-through cursor-not-allowed border-[var(--border)] font-normal"
                            : sel
                              ? "shadow-sm font-bold"
                              : "bg-white text-foreground border-[var(--border)] hover:border-[#128c7e] font-normal",
                        )}
                        style={sel && !disabled ? { background: SELECT_BG_LIGHT, borderColor: SELECT_BG, color: SELECT_BG } : undefined}
                      >
                        {slot.label}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* PANE 2 — Form */}
          <div className="w-1/2 shrink-0 pl-2 space-y-4" aria-hidden={step !== "form"}>
            <div className="flex items-center gap-2 px-1 text-[12px]">
              <button
                type="button"
                onClick={backToPick}
                aria-label="Back"
                className="inline-flex items-center gap-1 text-[12px] font-medium uppercase tracking-wider text-muted-foreground hover:text-foreground press shrink-0 py-1"
              >
                <ArrowLeft className="size-4" /> Back
              </button>
              {stepLabel && (
                <>
                  <span className="text-muted-foreground/50">·</span>
                  <div className="flex-1 min-w-0 truncate uppercase tracking-wider">
                    <span className="text-muted-foreground/80">Booking for </span>
                    <span className="font-semibold" style={{ color: SELECT_BG }}>{stepLabel}</span>
                  </div>
                </>
              )}
            </div>
            <p className="text-[14px] text-muted-foreground px-1">
              Fill in your details — we&apos;ll WhatsApp you a confirmation.
            </p>
            <FieldLabel label="Full Name">
              <AnimatedInput
                placeholder="Your full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                validate={(s) => {
                  const parts = s.trim().split(/\s+/).filter(Boolean);
                  return parts.length >= 2 && parts[0].length >= 2;
                }}
                onValidChange={setNameValid}
                errorMessage="Please enter your first and last name."
                autoComplete="name"
                className="!min-h-[56px] !text-[16px] border-[var(--color-brand-primary)] focus-visible:ring-4 focus-visible:ring-[var(--color-brand-primary)]/35"
              />
            </FieldLabel>
            <FieldLabel label="Mobile">
              <PhoneInput
                defaultCountry={(phone.country as "IN") || "IN"}
                onChange={(p) => setPhone(p)}
                placeholder="Mobile number"
                className="!min-h-[56px] !text-[16px]"
              />
            </FieldLabel>
            {submitError && (
              <div className="rounded-lg border border-red-200 bg-red-50/60 px-3 py-2 text-sm text-red-700">
                {submitError}
              </div>
            )}
          </div>
        </div>
          </div>
        </div>
      </div>

      {/* Sticky CTA — layout-bound (not fixed) so it never overlaps the keyboard. */}
      <div
        className="shrink-0 bg-[#00c307] pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="max-w-xl mx-auto">
          <AnimatedBorderTrail
            className={cn("rounded-none", footerDisabled && "opacity-90")}
            duration="3.5s"
            trailColor="#ffffff"
            trailSize="lg"
            borderWidth={0}
            contentClassName="bg-[#00c307] rounded-none"
          >
            <button
              type="button"
              onClick={footerOnClick}
              disabled={footerDisabled}
              className="cta-flash relative overflow-hidden w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-none border-0 text-white tracking-wider text-[21px] focus-ring transition disabled:cursor-not-allowed disabled:opacity-80"
              style={{
                background: "#00c307",
                fontWeight: 700,
                padding: "22px",
                height: "auto",
                textTransform: "uppercase",
              }}
            >
              {FooterLeadingIcon && <FooterLeadingIcon className="size-5 mr-1 relative z-10" />}
              <span className="relative z-10">{footerLabel}</span>
              {FooterTrailingIcon && <FooterTrailingIcon className="size-5 ml-1 relative z-10" />}
            </button>
          </AnimatedBorderTrail>
        </div>
      </div>

      {/* Success overlay */}
      {success && (
        <div className="fixed inset-0 z-[60] grid place-items-center px-4 fade-in bg-gradient-to-br from-emerald-900/50 via-black/50 to-emerald-900/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-7 sm:p-8 shadow-2xl text-center booking-success-pop ring-1 ring-emerald-100">
            <div
              aria-hidden
              className="mx-auto mb-1 size-20 rounded-full grid place-items-center bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-lg booking-success-emoji"
            >
              <CalendarCheck className="size-10 text-white" strokeWidth={2.5} />
            </div>
            <div className="mt-3 booking-success-emoji" style={{ animationDelay: "0.15s" }}>
              <PartyPopper className="size-10 text-emerald-600 mx-auto" strokeWidth={2} />
            </div>
            <h2 className="mt-3 text-[26px] sm:text-[28px] font-display font-semibold tracking-tight leading-tight">
              Thank you, {success.first_name}!
            </h2>
            <p className="mt-2 text-[15px] sm:text-base text-muted-foreground">
              Booking confirmed for
            </p>
            <p className="mt-1 text-[16px] sm:text-[17px] font-semibold text-emerald-700">
              {successPretty}
            </p>
            <p className="mt-3 text-[13px] sm:text-sm text-muted-foreground">
              We&apos;ll WhatsApp you a confirmation shortly.
            </p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-6 text-[13px] sm:text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Book another meeting
            </button>
          </div>
        </div>
      )}

      <Confetti show={!!success} />
    </main>
  );
}

function Avatar({ owner }: { owner: Owner }) {
  const [errored, setErrored] = React.useState(false);
  if (errored) {
    return (
      <div
        className="bg-[var(--color-brand-light)] grid place-items-center text-2xl font-semibold text-[var(--color-brand-dark)] shrink-0 self-stretch w-[96px] min-w-[96px] sm:w-[124px] sm:min-w-[124px]"
        style={{ borderRadius: "16px 0 0 16px" }}
      >
        {initials(owner.name)}
      </div>
    );
  }
  return (
    <div
      className="overflow-hidden bg-[var(--color-brand-light)] shrink-0 relative self-stretch w-[96px] min-w-[96px] sm:w-[124px] sm:min-w-[124px]"
      style={{ borderRadius: "16px 0 0 16px" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={owner.photo}
        alt={owner.name}
        className="absolute inset-0 w-full h-full object-cover"
        onError={() => setErrored(true)}
      />
    </div>
  );
}
