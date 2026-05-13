// Centralized per-user profile registry. Single source of truth for how each
// of the three seeded users is presented across the app — AI system prompt,
// public booking page, prefetched prompt chips, AImax lead-gen UI.
//
// Add new fields here (don't sprinkle them across components) so each user
// gets the right tagline, role, and quick-prompt set everywhere.

export type UserProfile = {
  id: string;
  name: string;
  role: string;             // short title shown next to the name (e.g. "Founder at BotPe")
  business: string;         // brand / company shown as the user's business name
  tagline: string;          // one-liner shown under the name on cards
  promptChips: string[];    // prefetched prompts for the AI page (RotatingChips, AImax leads)
  // Richer fields used by the AI prompt builder and by future UI surfaces.
  target_customer?: string;    // who buys from this owner, in their own words
  services?: string[];         // 5 to 8 product/service lines
  usp?: string;                // single sentence: why pick this owner over competition
  pricing_range?: string;      // human pricing band (e.g. "Starter ₹15k/mo, factory setup ₹15L+")
  recent_wins?: string[];      // 3 short proof points
  case_studies?: { client: string; story: string }[];
  referral_recipe?: string;    // who to refer + how to phrase the intro
};

export const USER_PROFILES: Record<string, UserProfile> = {
  u_rahul: {
    id: "u_rahul",
    name: "Rahul Mane",
    role: "Founder at BotPe",
    business: "BotPe",
    tagline: "Communication Automation. WhatsApp · Instagram · RCS · Email · Voice Agents · Custom AI Apps",
    target_customer: "SMB and mid-market founders (ecommerce, clinics, real estate, education, travel, BFSI, retail) who already get inbound on WhatsApp or Instagram but are losing leads because replies are manual and slow.",
    usp: "One stack that ties WhatsApp Business API, Instagram DMs, RCS, Email and Voice Agents into one customer-engagement layer. AI agents + human handoff, with custom apps built on top when the standard product isn't enough.",
    pricing_range: "Starter chatbot from ₹15k/mo, AI agent + CRM bundle ₹50k to ₹2L/mo, custom SaaS/app builds ₹3L to ₹25L per project.",
    services: [
      "WhatsApp Business API setup, broadcast and AI replies",
      "Instagram DM automation with auto-triage and inbox handoff",
      "RCS rich messaging for verified businesses",
      "Email and Voice Agent flows tied into the same lead pipeline",
      "CRM, ERP and ecommerce integrations (Shopify, WooCommerce, Razorpay)",
      "Custom AI apps and dashboards on top of the BotPe stack",
    ],
    recent_wins: [
      "Tripled inbound conversions for a Pune ecommerce brand after WhatsApp API + cart-recovery agents went live.",
      "Cut a Delhi NCR realty firm's lead response time from 4 hours to under 60 seconds with an AI qualifier.",
      "Set up a 24x7 appointment bot for a Mumbai clinic chain handling 1200+ bookings a month.",
    ],
    referral_recipe: "Best referrals come from digital marketing agencies, web/app development firms, CA firms and event managers. Phrase the intro as 'they keep losing leads on WhatsApp, BotPe automates the reply, qualifies and books'.",
    promptChips: [
      "Ecommerce founders needing WhatsApp API & order automation",
      "Retail chains across Delhi NCR for chatbot rollout",
      "Manufacturing units needing CRM + sales automation",
      "Marketing agencies who could white-label our stack",
      "Real estate companies needing lead-gen automation",
      "Doctors, clinics & hospitals needing booking bots",
      "Travel companies needing WhatsApp Business API",
      "Coaching institutes & schools needing AI tutor / comms",
      "Restaurant chains & franchises for order automation",
      "CA & financial service providers for client comms",
      "Digital marketing & SEO agencies ready for AI bolt-ons",
      "SaaS founders who could resell BotPe",
      "Insurance advisors needing WhatsApp lead funnels",
      "Logistics companies needing order/status automation",
    ],
  },
  u_sachin: {
    id: "u_sachin",
    name: "Sachin Nalawade",
    role: "Founder, Dreamworld Furniture Making Machines",
    business: "Dreamworld",
    tagline: "CNC routers · panel saws · edge banders · complete factory setup",
    target_customer: "Carpenters, mid-size modular furniture brands and school / office furniture manufacturers across India who are upgrading from hand tools to machine-led production, or expanding an existing line.",
    usp: "14+ years setting up complete furniture factories end to end. We sell the right combination of machines, install on site, train the team, and stay on phone support so production never stops.",
    pricing_range: "Single machines ₹1.2L to ₹18L. Complete factory setup ₹15L to ₹1.5Cr depending on scale and finish quality.",
    services: [
      "CNC routers for cutting and engraving boards",
      "Vertical and horizontal panel saws for plywood cutting",
      "Edge banders for finishing modular furniture edges",
      "Sliding table saws and drilling lines",
      "Complete factory layout, installation and team training",
      "Phone-first after-sales support for breakdowns and operator queries",
    ],
    recent_wins: [
      "Commissioned a 5-machine modular kitchen factory in Aurangabad inside 6 weeks.",
      "Took a Nashik carpenter from 8 to 30 kitchens a month after adding CNC + edge bander.",
      "Set up a school furniture line in Goa with full operator training included.",
    ],
    referral_recipe: "Best referrals come from plywood dealers, interior designers and hardware suppliers. Phrase the intro as 'they want to scale furniture output and stop relying on hand tools, Sachin sets up the whole machine line'.",
    promptChips: [
      "Furniture manufacturers expanding production lines",
      "Modular kitchen manufacturers needing CNC routers",
      "Kitchen trolley makers looking to scale output",
      "Carpenter networks ready to upgrade to machinery",
      "Plywood dealers who refer furniture factory setups",
      "Office furniture manufacturers across Maharashtra",
      "School & educational furniture manufacturers",
      "Interior contractors building production-grade workshops",
      "Hardware & wood suppliers for cross-referrals",
      "Modular furniture startups raising capacity",
      "Architects & interior designers spec'ing custom lines",
      "Industrial equipment dealers for partnerships",
      "Furniture showrooms looking to start in-house production",
      "Construction & commercial contractors needing fit-out furniture",
    ],
  },
  u_vrushasen: {
    id: "u_vrushasen",
    name: "Vrushasen Naphade",
    role: "Founder, Admint Corporate & Institutional Stationery",
    business: "Admint",
    tagline: "Authorized distributor. Kangaro · Pidilite · PAN-India + exports",
    target_customer: "Corporate procurement heads, factory purchase managers, pharma and educational institutions placing recurring bulk orders for stationery, paper, adhesives and industrial consumables.",
    usp: "28+ years in institutional supply with our own logistics across 18 Maharashtra districts plus PAN-India and export capability. Authorized for Kangaro and Pidilite, so annual rate contracts and bulk procurement stay predictable on price and delivery.",
    pricing_range: "Annual rate contracts from ₹3L to ₹2Cr depending on volume. Bulk copier paper, staplers, cable ties, adhesives priced per pallet or per truck.",
    services: [
      "Annual rate contracts for corporates and institutions",
      "Bulk copier paper supply, domestic and export",
      "Kangaro staplers, paper punches and office hardware",
      "Pidilite adhesives, glue sticks and industrial bonding consumables",
      "Cable ties and industrial consumables in bulk",
      "PAN-India logistics with on-time delivery SLAs",
    ],
    recent_wins: [
      "Locked a 3-year rate contract with a Pune pharma manufacturer for monthly stationery + adhesive supply.",
      "Exported a full container of copier paper to a Middle East buyer with documentation included.",
      "Standardised stationery procurement for a 12-campus education group, saving ~22% on annual spend.",
    ],
    referral_recipe: "Best referrals come from corporate gifting companies, logistics partners and other state stationery suppliers. Phrase the intro as 'they need predictable bulk stationery and adhesive supply with PAN-India delivery, Vrushasen handles the rate contract and logistics'.",
    promptChips: [
      "Corporate procurement heads needing annual rate contracts",
      "Industrial purchase managers for cable ties & adhesives",
      "Pharmaceutical companies for bulk stationery supply",
      "Manufacturing companies needing industrial consumables",
      "Educational institutes for institutional supplies",
      "Large corporate offices needing PAN-India supply",
      "Importers & exporters for copier paper export",
      "Corporate gifting companies for collaboration",
      "Corporate event companies needing bulk supplies",
      "Packaging companies for cross-distribution",
      "Logistics partners across the 18 Maharashtra districts",
      "Office infrastructure providers for tenders",
      "Stationery suppliers in other states for collaboration",
      "Thermal paper & copier paper bulk buyers",
    ],
  },
};

const DEFAULT_PROFILE: UserProfile = {
  id: "",
  name: "",
  role: "INC member",
  business: "",
  tagline: "",
  promptChips: [
    "Top 5 power-team partners for me",
    "Best people to connect with for my business",
    "Find me BNI directors near me",
    "Who could become my customer at INC?",
    "Top givers I should know",
    "People to refer to me",
  ],
};

export function getUserProfile(userId: string | null | undefined): UserProfile {
  if (!userId) return DEFAULT_PROFILE;
  return USER_PROFILES[userId] || { ...DEFAULT_PROFILE, id: userId };
}
