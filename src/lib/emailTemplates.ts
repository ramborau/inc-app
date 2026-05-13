// BotPe / INC branded email templates.
// Colours: primary #00c307, dark #075e54, alt #128c7e, light #dcf8c6, gray #ece5dd.
// Fonts: Inter Tight (headers), Inter (body).
// Logo: https://botpe.in/wp-content/uploads/2023/01/BotPe-Logo-2024.png
// Each template is a tiny pure function that returns { subject, html, text }.
// Personalisation hooks: every template takes a context object so we can address
// the recipient, the owner (Rahul/Sachin/Vrushasen), and reference activity.

export const BRAND = {
  primary: "#00c307",
  dark: "#075e54",
  alt: "#128c7e",
  lightGreen: "#dcf8c6",
  lightGray: "#ece5dd",
  ink: "#0b1f1d",
  inkSoft: "#2d4541",
  paper: "#ffffff",
  paperWarm: "#faf8f3",
  // Letter-feel palette
  envelope: "#e9dfc8",   // outer aged-paper envelope tone
  parchment: "#fdfaf0",  // letter paper
  parchmentEdge: "#f4ebd5",
  ribbon: "#9a2c2c",     // wax-seal red
  sealGold: "#c8a96a",
  logoUrl: "https://botpe.in/wp-content/uploads/2023/01/BotPe-Logo-2024.png",
  productName: "BotPe INC",
  parentBrand: "BotPe",
  homeUrl: "https://botpe.com",
};

export type Owner = {
  id: string;
  name: string;
  firstName: string;
  title: string;
  company: string;
  email?: string;
  phoneE164?: string;
  website?: string;
  signatureLine?: string;
  /** Circular avatar shown in the letter footer. */
  photoUrl?: string;
  /** City line below the date stamp on the letterhead. */
  city?: string;
};

export type RecipientCtx = {
  firstName?: string;
  fullName?: string;
  company?: string;
  profession?: string;
  category?: string;
  city?: string;
  chapter?: string;
};

export type ActivityCtx = {
  date?: string;        // ISO yyyy-mm-dd
  slotLabel?: string;   // e.g. "9:00 AM – 12:00 PM"
  outcome?: string;     // handshake outcome string
  totalScore?: number;
  tags?: string[];      // ["WhatsApp", "Automation"]
  opportunity?: "None" | "Low" | "Medium" | "High" | "Immediate";
  followUp?: "No Follow-Up" | "Later" | "This Month" | "This Week" | "Immediate";
  meetingType?: "one-on-one" | "chapter" | "discovery" | "follow-up";
  notes?: string;
};

export type EmailRender = {
  subject: string;
  html: string;
  text: string;
};

/* ------------------------------------------------------------------ */
/*  Base shell. Reusable layout + brand chrome                         */
/* ------------------------------------------------------------------ */

function shell({
  preheader,
  title,
  body,
  cta,
  owner,
  recipient: _recipient,
  footerNote,
}: {
  preheader: string;
  title: string;
  body: string;          // pre-built HTML for the body slot
  cta?: { label: string; href: string };
  owner: Owner;
  recipient?: RecipientCtx;
  footerNote?: string;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="color-scheme" content="light only" />
<meta name="supported-color-schemes" content="light" />
<title>${escapeHtml(title)}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter+Tight:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap');
  body { margin:0; padding:0; background:${BRAND.lightGray}; font-family:'Inter',system-ui,-apple-system,Segoe UI,Roboto,sans-serif; color:${BRAND.ink}; }
  .pre { display:none !important; visibility:hidden; opacity:0; height:0; width:0; overflow:hidden; mso-hide:all; }
  h1,h2,h3 { font-family:'Inter Tight','Inter',sans-serif; font-weight:800; letter-spacing:-0.01em; color:${BRAND.dark}; margin:0; }
  p, li, td { font-family:'Inter','Inter Tight',system-ui,sans-serif; }
  a { color:${BRAND.alt}; text-decoration:none; }
  .btn {
    background:linear-gradient(135deg, ${BRAND.primary} 0%, ${BRAND.alt} 100%);
    color:#ffffff !important;
    padding:15px 28px;
    border-radius:14px;
    font-weight:700;
    font-size:15px;
    letter-spacing:0.01em;
    display:inline-block;
    font-family:'Inter Tight','Inter',sans-serif;
    box-shadow:0 12px 24px -10px rgba(0,195,7,0.55), 0 2px 0 rgba(7,94,84,0.18), inset 0 1px 0 rgba(255,255,255,0.25);
    border:1px solid rgba(7,94,84,0.18);
    text-shadow:0 1px 0 rgba(0,0,0,0.08);
  }
  .btn:hover { filter:brightness(1.04); }
  .btn-secondary {
    background:#ffffff;
    color:${BRAND.dark} !important;
    padding:13px 22px;
    border-radius:14px;
    font-weight:700;
    font-size:14px;
    display:inline-block;
    font-family:'Inter Tight','Inter',sans-serif;
    border:1.5px solid ${BRAND.primary};
    box-shadow:0 6px 14px -8px rgba(7,94,84,0.18);
  }
  .card { background:${BRAND.paper}; border-radius:20px; padding:28px; box-shadow:0 8px 28px -10px rgba(11,31,29,0.08); }
  .accent-bar { height:6px; background:linear-gradient(90deg,${BRAND.primary},${BRAND.alt},${BRAND.dark}); border-radius:999px; }
  .chip { display:inline-block; background:${BRAND.lightGreen}; color:${BRAND.dark}; padding:4px 10px; border-radius:999px; font-size:12px; font-weight:600; margin-right:6px; }
  .muted { color:${BRAND.inkSoft}; }
  .divider { height:1px; background:rgba(7,94,84,0.12); margin:22px 0; }
  .footer-card { background:${BRAND.paperWarm}; border-radius:16px; padding:18px; border:1px solid rgba(7,94,84,0.08); }
  @media (max-width:520px) {
    .card { padding:22px !important; border-radius:16px !important; }
    h1 { font-size:24px !important; }
    .footer-card { padding:14px !important; }
    .footer-stack { display:block !important; width:100% !important; padding:0 !important; text-align:center !important; }
    .footer-stack-avatar { margin:0 auto 10px !important; }
  }
</style>
</head>
<body>
  <span class="pre">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.lightGray};padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

          <!-- Logo bar -->
          <tr>
            <td style="padding:8px 4px 18px;text-align:left;">
              <a href="${BRAND.homeUrl}" style="display:inline-block;">
                <img src="${BRAND.logoUrl}" alt="${BRAND.parentBrand}" height="32" style="display:block;height:32px;width:auto;"/>
              </a>
            </td>
          </tr>

          <!-- Body card -->
          <tr>
            <td class="card" style="background:${BRAND.paper};border-radius:20px;padding:28px;box-shadow:0 8px 28px -10px rgba(11,31,29,0.08);">
              <div class="accent-bar" style="height:6px;background:linear-gradient(90deg,${BRAND.primary},${BRAND.alt},${BRAND.dark});border-radius:999px;margin-bottom:22px;"></div>
              <h1 style="font-family:'Inter Tight','Inter',sans-serif;font-weight:800;font-size:26px;line-height:1.15;margin:0 0 10px;color:${BRAND.dark};letter-spacing:-0.01em;">${escapeHtml(title)}</h1>
              ${body}
              ${cta ? `
              <p style="margin:26px 0 4px;">
                <!--[if mso]>
                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${cta.href}" style="height:48px;v-text-anchor:middle;width:240px;" arcsize="29%" strokecolor="#075e54" fillcolor="#00c307">
                  <w:anchorlock/>
                  <center style="color:#ffffff;font-family:'Inter Tight','Inter',sans-serif;font-size:15px;font-weight:700;">${escapeHtml(cta.label)}</center>
                </v:roundrect>
                <![endif]-->
                <!--[if !mso]><!-- -->
                <a class="btn" href="${cta.href}" style="background:linear-gradient(135deg,${BRAND.primary} 0%,${BRAND.alt} 100%);color:#ffffff;padding:15px 28px;border-radius:14px;font-weight:700;font-size:15px;display:inline-block;font-family:'Inter Tight','Inter',sans-serif;text-decoration:none;letter-spacing:0.01em;box-shadow:0 12px 24px -10px rgba(0,195,7,0.55),0 2px 0 rgba(7,94,84,0.18),inset 0 1px 0 rgba(255,255,255,0.25);border:1px solid rgba(7,94,84,0.18);text-shadow:0 1px 0 rgba(0,0,0,0.08);">${escapeHtml(cta.label)} &nbsp;›</a>
                <!--<![endif]-->
              </p>` : ""}
              <div class="divider" style="height:1px;background:rgba(7,94,84,0.12);margin:24px 0;"></div>

              <!-- Footer signature block: avatar + contact details -->
              <div class="footer-card" style="background:${BRAND.paperWarm};border-radius:16px;padding:18px;border:1px solid rgba(7,94,84,0.08);">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td class="footer-stack footer-stack-avatar" valign="middle" style="width:84px;padding-right:16px;">
                      ${owner.photoUrl
                        ? `<img src="${owner.photoUrl}" alt="${escapeHtml(owner.name)}" width="68" height="68" style="display:block;width:68px;height:68px;border-radius:50%;border:3px solid #ffffff;box-shadow:0 0 0 2px ${BRAND.primary},0 8px 18px -8px rgba(7,94,84,0.4);object-fit:cover;background:${BRAND.lightGreen};"/>`
                        : `<div style="width:68px;height:68px;border-radius:50%;background:${BRAND.lightGreen};color:${BRAND.dark};font-weight:700;font-size:26px;line-height:68px;text-align:center;border:3px solid #ffffff;box-shadow:0 0 0 2px ${BRAND.primary},0 8px 18px -8px rgba(7,94,84,0.4);font-family:'Inter Tight','Inter',sans-serif;">${escapeHtml(owner.firstName.charAt(0))}</div>`}
                    </td>
                    <td class="footer-stack" valign="middle" style="font-family:'Inter','Inter Tight',sans-serif;">
                      <div style="font-family:'Inter Tight','Inter',sans-serif;font-weight:800;font-size:16px;color:${BRAND.dark};line-height:1.2;">${escapeHtml(owner.name)}</div>
                      <div style="font-size:13px;font-weight:500;color:${BRAND.inkSoft};margin-top:2px;">${escapeHtml(owner.title)} · <span style="color:${BRAND.dark};font-weight:600;">${escapeHtml(owner.company)}</span></div>
                      <div style="font-size:13px;color:${BRAND.inkSoft};margin-top:6px;line-height:1.5;">
                        ${owner.phoneE164 ? `<a href="tel:+${owner.phoneE164}" style="color:${BRAND.alt};font-weight:600;">+${formatPhone(owner.phoneE164)}</a>` : ""}
                        ${owner.phoneE164 && (owner.email || owner.website) ? `<span style="color:${BRAND.inkSoft};">&nbsp;·&nbsp;</span>` : ""}
                        ${owner.email ? `<a href="mailto:${owner.email}" style="color:${BRAND.alt};font-weight:600;">${owner.email}</a>` : ""}
                        ${owner.email && owner.website ? `<span style="color:${BRAND.inkSoft};">&nbsp;·&nbsp;</span>` : ""}
                        ${owner.website ? `<a href="${owner.website}" style="color:${BRAND.alt};font-weight:600;">${stripScheme(owner.website)}</a>` : ""}
                      </div>
                      ${owner.phoneE164 ? `<div style="margin-top:8px;">
                        <a href="https://wa.me/${owner.phoneE164}" style="display:inline-block;background:${BRAND.primary};color:#fff;font-size:12px;font-weight:700;padding:6px 12px;border-radius:999px;font-family:'Inter','Inter Tight',sans-serif;text-decoration:none;letter-spacing:0.01em;box-shadow:0 4px 10px -4px rgba(0,195,7,0.55);">WhatsApp ${escapeHtml(owner.firstName)}</a>
                      </div>` : ""}
                    </td>
                  </tr>
                </table>
                ${owner.signatureLine ? `<p style="margin:12px 0 0;font-size:12px;color:${BRAND.inkSoft};font-style:italic;border-top:1px solid rgba(7,94,84,0.1);padding-top:10px;font-family:'Inter','Inter Tight',sans-serif;">${escapeHtml(owner.signatureLine)}</p>` : ""}
              </div>
            </td>
          </tr>

          <!-- Outer footer -->
          <tr>
            <td style="padding:18px 4px;text-align:center;font-size:11px;color:${BRAND.inkSoft};font-family:'Inter','Inter Tight',sans-serif;">
              ${footerNote ? `${escapeHtml(footerNote)}<br/>` : ""}
              Sent via <a href="${BRAND.homeUrl}" style="color:${BRAND.alt};font-weight:600;">${BRAND.parentBrand}</a> &nbsp;·&nbsp; Communication Automation across WhatsApp, Instagram, RCS, Email, Voice Agents &amp; Custom AI Apps.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/* ------------------------------------------------------------------ */
/*  Templates                                                          */
/* ------------------------------------------------------------------ */

/** 1. Post-meeting thank-you. Sent immediately after a handshake meeting. */
export function thankYouAfterMeeting({
  owner, recipient, activity,
}: { owner: Owner; recipient: RecipientCtx; activity: ActivityCtx }): EmailRender {
  const first = recipient.firstName || recipient.fullName?.split(" ")[0] || "there";
  const company = recipient.company ? ` at ${escapeHtml(recipient.company)}` : "";
  const tagsHtml = (activity.tags && activity.tags.length)
    ? `<p style="margin:0 0 14px;">Worth exploring next: ${activity.tags.map(t => `<span class="chip" style="display:inline-block;background:${BRAND.lightGreen};color:${BRAND.dark};padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;margin-right:6px;">${escapeHtml(t)}</span>`).join("")}</p>`
    : "";
  const dateLine = activity.date
    ? `<p style="margin:0 0 14px;font-size:14px;color:${BRAND.inkSoft};">From our conversation on <strong style="color:${BRAND.dark};">${escapeHtml(prettyDate(activity.date))}</strong>${activity.slotLabel ? ` (${escapeHtml(activity.slotLabel)})` : ""}.</p>`
    : "";
  const body = `
    <p style="margin:0 0 14px;font-size:16px;">Hi ${escapeHtml(first)},</p>
    <p style="margin:0 0 14px;font-size:15px;">Thanks for the great chat${company}. I genuinely enjoyed learning how you run things and where you're headed next.</p>
    ${dateLine}
    ${tagsHtml}
    <p style="margin:0 0 14px;font-size:15px;">If anything we discussed sparks a thought, just reply to this email or ping me on WhatsApp${owner.phoneE164 ? ` (<a href="https://wa.me/${owner.phoneE164}">+${formatPhone(owner.phoneE164)}</a>)` : ""}. I'll keep an eye out for referrals that fit your ideal customer too.</p>
    <p style="margin:0 0 14px;font-size:15px;">Talk soon,<br/><strong style="color:${BRAND.dark};">${escapeHtml(owner.firstName)}</strong></p>
  `;
  return {
    subject: `Great meeting you, ${first}. Quick thank-you from ${owner.firstName}`,
    html: shell({
      preheader: `Thanks for the chat${company}. A few thoughts and next steps from ${owner.firstName}.`,
      title: `Thanks for the chat, ${first}.`,
      body,
      cta: owner.phoneE164 ? { label: "Continue on WhatsApp", href: `https://wa.me/${owner.phoneE164}` } : undefined,
      owner,
      recipient,
    }),
    text: textVersion([
      `Hi ${first},`,
      `Thanks for the chat${recipient.company ? ` at ${recipient.company}` : ""}.`,
      activity.date ? `From our conversation on ${prettyDate(activity.date)}${activity.slotLabel ? ` (${activity.slotLabel})` : ""}.` : "",
      activity.tags?.length ? `Worth exploring next: ${activity.tags.join(", ")}.` : "",
      `Reply anytime, or WhatsApp me${owner.phoneE164 ? ` +${formatPhone(owner.phoneE164)}` : ""}.`,
      `Cheers,`,
      `${owner.firstName}`,
    ]),
  };
}

/** 2. Meeting reminder. Sent N hours/days before a scheduled meeting. */
export function meetingReminder({
  owner, recipient, activity, hoursBefore,
}: { owner: Owner; recipient: RecipientCtx; activity: ActivityCtx; hoursBefore?: number }): EmailRender {
  const first = recipient.firstName || recipient.fullName?.split(" ")[0] || "there";
  const when = activity.date ? prettyDate(activity.date) : "soon";
  const slot = activity.slotLabel ? ` · ${escapeHtml(activity.slotLabel)}` : "";
  const lead = hoursBefore && hoursBefore < 24
    ? `Quick heads-up, we're meeting in about ${hoursBefore} hour${hoursBefore === 1 ? "" : "s"}.`
    : `Heads-up, we're scheduled to meet on ${escapeHtml(when)}${slot}.`;
  const body = `
    <p style="margin:0 0 14px;font-size:16px;">Hi ${escapeHtml(first)},</p>
    <p style="margin:0 0 14px;font-size:15px;">${lead}</p>
    <p style="margin:0 0 14px;font-size:15px;">If anything's changed on your side, just reply or WhatsApp me${owner.phoneE164 ? ` <a href="https://wa.me/${owner.phoneE164}">+${formatPhone(owner.phoneE164)}</a>` : ""}. Happy to reschedule.</p>
    <p style="margin:0 0 14px;font-size:15px;">Looking forward,<br/><strong style="color:${BRAND.dark};">${escapeHtml(owner.firstName)}</strong></p>
  `;
  return {
    subject: `Reminder: our meeting${activity.date ? ` on ${prettyDate(activity.date)}` : ""}${activity.slotLabel ? ` (${activity.slotLabel})` : ""}`,
    html: shell({
      preheader: `${lead}`,
      title: `See you ${activity.date ? `on ${prettyDate(activity.date)}` : "soon"}.`,
      body,
      cta: owner.phoneE164 ? { label: "Message on WhatsApp", href: `https://wa.me/${owner.phoneE164}` } : undefined,
      owner,
      recipient,
    }),
    text: textVersion([
      `Hi ${first},`,
      lead.replace(/<[^>]+>/g, ""),
      `Reply or WhatsApp${owner.phoneE164 ? ` +${formatPhone(owner.phoneE164)}` : ""} if you need to reschedule.`,
      `Looking forward,`,
      `${owner.firstName}`,
    ]),
  };
}

/** 3. Booking confirmation. Sent the moment a guest books a slot. */
export function bookingConfirmation({
  owner, recipient, activity,
}: { owner: Owner; recipient: RecipientCtx; activity: ActivityCtx }): EmailRender {
  const first = recipient.firstName || recipient.fullName?.split(" ")[0] || "there";
  // The booking route ships fancy strings (friendlyDate, slotText, location) via
  // activity.notes as JSON. Parse them out and prefer them; fall back to the
  // older prettyDate + slotLabel rendering when notes is plain text.
  let fancy: { friendlyDate?: string; slotText?: string; location?: string } = {};
  if (activity.notes) {
    try { fancy = JSON.parse(activity.notes); } catch { /* legacy plain-text notes */ }
  }
  const dateStr = fancy.friendlyDate || (activity.date ? prettyDate(activity.date) : "the agreed date");
  const timeStr = fancy.slotText || activity.slotLabel || "";
  const locationStr = fancy.location || "";
  const detailLine = `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-collapse:collapse;">
      <tr>
        <td style="padding:14px 16px;background:${BRAND.lightGreen};border-radius:14px;font-size:15px;color:${BRAND.dark};font-weight:600;line-height:1.5;">
          <span style="display:inline-block;margin-right:6px;">📅</span><strong>${escapeHtml(dateStr)}</strong>
          ${timeStr ? `<span style="color:${BRAND.inkSoft};font-weight:500;"> &nbsp;|&nbsp; </span><span style="display:inline-block;margin-right:6px;">⏰</span><strong>${escapeHtml(timeStr)}</strong>` : ""}
          ${locationStr ? `<br/><span style="display:inline-block;margin-right:6px;margin-top:4px;">📍</span><span style="color:${BRAND.inkSoft};font-weight:500;">${escapeHtml(locationStr)}</span>` : ""}
        </td>
      </tr>
    </table>
  `;
  const body = `
    <p style="margin:0 0 14px;font-size:16px;">Hi ${escapeHtml(first)},</p>
    <p style="margin:0 0 14px;font-size:15px;">🤝 Your meeting with <strong style="color:${BRAND.dark};">${escapeHtml(owner.name)}</strong> has been <strong style="color:${BRAND.dark};">successfully booked</strong>. 🚀 Looking forward to connecting and discussing automation, AI &amp; business growth opportunities.</p>
    ${detailLine}
    <p style="margin:0 0 14px;font-size:15px;">I'll send a reminder closer to the time. If anything changes, reply here or ping ${owner.firstName} directly${owner.phoneE164 ? ` on <a href="https://wa.me/${owner.phoneE164}">WhatsApp</a>` : ""}.</p>
    <p style="margin:0 0 14px;font-size:14px;color:${BRAND.inkSoft};">Until then, feel free to share a quick note on what you'd like to cover. The more context, the more useful our chat.</p>
  `;
  return {
    subject: `Booked: meeting with ${owner.firstName}${activity.date ? ` on ${prettyDate(activity.date)}` : ""}`,
    html: shell({
      preheader: `Your slot with ${owner.firstName} is locked in${activity.date ? ` for ${prettyDate(activity.date)}` : ""}.`,
      title: `You're booked with ${owner.firstName}.`,
      body,
      cta: owner.phoneE164 ? { label: "WhatsApp " + owner.firstName, href: `https://wa.me/${owner.phoneE164}` } : undefined,
      owner,
      recipient,
    }),
    text: textVersion([
      `Hi ${first},`,
      `Your meeting with ${owner.name} has been successfully booked.`,
      `${dateStr}${timeStr ? ` | ${timeStr}` : ""}${locationStr ? ` | ${locationStr}` : ""}`,
      `Reply here or WhatsApp${owner.phoneE164 ? ` +${formatPhone(owner.phoneE164)}` : ""} if anything changes.`,
      `Talk soon,`,
      `${owner.firstName}`,
    ]),
  };
}

/** 4. Follow-up nudge. Used when follow-up urgency is "This Week" or "Immediate" and N days have passed. */
export function followUpNudge({
  owner, recipient, activity,
}: { owner: Owner; recipient: RecipientCtx; activity: ActivityCtx }): EmailRender {
  const first = recipient.firstName || recipient.fullName?.split(" ")[0] || "there";
  const opp = activity.opportunity ? `, where you mentioned this was a <strong style="color:${BRAND.dark};">${escapeHtml(activity.opportunity)}</strong> priority` : "";
  const body = `
    <p style="margin:0 0 14px;font-size:16px;">Hi ${escapeHtml(first)},</p>
    <p style="margin:0 0 14px;font-size:15px;">Following up on our chat${activity.date ? ` from <strong style="color:${BRAND.dark};">${escapeHtml(prettyDate(activity.date))}</strong>` : ""}${opp}.</p>
    <p style="margin:0 0 14px;font-size:15px;">Want me to put together a short proposal or jump on a 15-min call to scope it out? Either works, just hit reply.</p>
    <p style="margin:0 0 14px;font-size:14px;color:${BRAND.inkSoft};">No pressure either way; just keeping the thread warm.</p>
    <p style="margin:0 0 14px;font-size:15px;">Best,<br/><strong style="color:${BRAND.dark};">${escapeHtml(owner.firstName)}</strong></p>
  `;
  return {
    subject: `Quick follow-up, ${first}`,
    html: shell({
      preheader: `Picking up from our conversation${activity.date ? ` on ${prettyDate(activity.date)}` : ""}.`,
      title: `Picking up where we left off.`,
      body,
      cta: owner.phoneE164 ? { label: "Reply on WhatsApp", href: `https://wa.me/${owner.phoneE164}` } : undefined,
      owner,
      recipient,
    }),
    text: textVersion([
      `Hi ${first},`,
      `Following up on our chat${activity.date ? ` from ${prettyDate(activity.date)}` : ""}.`,
      `Want a short proposal or a 15-min scoping call? Hit reply.`,
      `Best,`,
      `${owner.firstName}`,
    ]),
  };
}

/** 5. Referral intro. Used when you're connecting two people. */
export function referralIntro({
  owner, recipient, activity, introTo,
}: { owner: Owner; recipient: RecipientCtx; activity: ActivityCtx; introTo: { name: string; company?: string; reason?: string } }): EmailRender {
  const first = recipient.firstName || recipient.fullName?.split(" ")[0] || "there";
  const body = `
    <p style="margin:0 0 14px;font-size:16px;">Hi ${escapeHtml(first)},</p>
    <p style="margin:0 0 14px;font-size:15px;">Quick intro, meet <strong style="color:${BRAND.dark};">${escapeHtml(introTo.name)}</strong>${introTo.company ? ` (${escapeHtml(introTo.company)})` : ""}.</p>
    ${introTo.reason ? `<p style="margin:0 0 14px;font-size:15px;">${escapeHtml(introTo.reason)}</p>` : ""}
    <p style="margin:0 0 14px;font-size:15px;">I'll let you two take it from here. ${escapeHtml(introTo.name.split(" ")[0])}, over to you.</p>
    <p style="margin:0 0 14px;font-size:15px;">Best,<br/><strong style="color:${BRAND.dark};">${escapeHtml(owner.firstName)}</strong></p>
  `;
  return {
    subject: `Intro: ${first} ↔ ${introTo.name}`,
    html: shell({
      preheader: `Quick intro between ${first} and ${introTo.name}.`,
      title: `Introducing ${first} ↔ ${introTo.name}.`,
      body,
      owner,
      recipient,
    }),
    text: textVersion([
      `Hi ${first},`,
      `Quick intro, meet ${introTo.name}${introTo.company ? ` (${introTo.company})` : ""}.`,
      introTo.reason || "",
      `Over to you both.`,
      `${owner.firstName}`,
    ]),
  };
}

/* ------------------------------------------------------------------ */
/*  Owner registry. Only Rahul is enabled for actual outbound sends    */
/* ------------------------------------------------------------------ */

export const OWNER_REGISTRY: Record<string, Owner> = {
  u_rahul: {
    id: "u_rahul",
    name: "Rahul Mane",
    firstName: "Rahul",
    title: "Founder & CEO",
    company: "BotPe",
    email: "rahul@botpe.com",
    phoneE164: "919422594226",
    website: "https://botpe.com",
    photoUrl: "https://bni-india.in/web/open/appsCmsImageDownload?imageObjectId=65c5b9ab1a30cc00013e31f6",
    city: "Pune, India",
    signatureLine: "Communication Automation across WhatsApp · Instagram · RCS · Email · Voice Agents · Custom AI Apps.",
  },
  u_sachin: {
    id: "u_sachin",
    name: "Sachin Nalawade",
    firstName: "Sachin",
    title: "Furniture Making Machines Specialist",
    company: "Dreamworld",
    phoneE164: "919822332012",
    website: "http://www.dreamworld1.net",
    photoUrl: "https://bni-india.in/web/open/appsCmsImageDownload?imageObjectId=5c56c5fe2c766b6cd3712bca",
    city: "Pune, India",
    signatureLine: "CNC routers · Panel saws · Edge banders · Complete factory setup.",
  },
  u_vrushasen: {
    id: "u_vrushasen",
    name: "Vrushasen Naphade",
    firstName: "Vrushasen",
    title: "Corporate & Institutional Stationery Distributor",
    company: "Admint",
    phoneE164: "919763192224",
    website: "https://admint.in",
    photoUrl: "https://bni-india.in/web/open/appsCmsImageDownload?imageObjectId=66fff967e4b04d8d227b1c53",
    city: "Pune, India",
    signatureLine: "28+ years · Authorized for Kangaro & Pidilite · PAN-India + exports.",
  },
};

export function getOwner(userId: string): Owner | null {
  return OWNER_REGISTRY[userId] || null;
}

/* ------------------------------------------------------------------ */
/*  Utils                                                              */
/* ------------------------------------------------------------------ */

function escapeHtml(s: string): string {
  return (s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripScheme(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function formatPhone(e164: string): string {
  // 919422594226 -> 91 94225 94226
  const m = e164.replace(/\D/g, "");
  if (m.length === 12 && m.startsWith("91")) return `${m.slice(0, 2)} ${m.slice(2, 7)} ${m.slice(7)}`;
  return e164;
}

function prettyDate(iso: string): string {
  try {
    const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
    return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  } catch { return iso; }
}

function textVersion(lines: string[]): string {
  return lines.filter(Boolean).join("\n\n");
}
