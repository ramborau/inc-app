// Public booking-page owner config. Hard-coded for the BotPe team.
// Used by /bookings, /s/bookings, /v/bookings (public — no auth).

export type Owner = {
  id: string;
  name: string;
  photo: string;
  company: string;
  intro: string;
  phone?: string;        // E.164 without "+" — used by the call button on the booking page
  website?: string;      // External URL for the globe / website button
};

export const OWNERS = {
  rahul: {
    id: "u_rahul",
    name: "Rahul Mane",
    photo: "https://bni-india.in/web/open/appsCmsImageDownload?imageObjectId=65c5b9ab1a30cc00013e31f6",
    company: "BotPe",
    intro:
      "**Founder at BotPe.** End-to-end **Communication Automation** for businesses: WhatsApp Business API, Instagram DMs, RCS, Email, Voice Agents and custom AI apps on one stack. CRM + sales automation, lead-gen, custom SaaS, mobile apps & ecommerce integrations (Shopify, WooCommerce, Razorpay). Book a slot and let's see how BotPe can plug into your stack.",
    phone: "919422594226",
    website: "https://botpe.com",
  },
  sachin: {
    id: "u_sachin",
    name: "Sachin Nalawade",
    photo: "https://bni-india.in/web/open/appsCmsImageDownload?imageObjectId=5c56c5fe2c766b6cd3712bca",
    company: "Furniture Making Machines",
    intro:
      "**Furniture Making Machines Specialist.** Complete factory setup for modular, kitchen, office, school & custom furniture. CNC routers, panel saws, edge banders, sliding table saws, drilling & plywood cutting machines. Installation, training & phone support included. Book a slot to plan your production line.",
    phone: "919822332012",
    website: "http://www.dreamworld1.net",
  },
  vrushasen: {
    id: "u_vrushasen",
    name: "Vrushasen Naphade",
    photo: "https://bni-india.in/web/open/appsCmsImageDownload?imageObjectId=66fff967e4b04d8d227b1c53",
    company: "Corporate & Institutional Stationery",
    intro:
      "**Corporate & Institutional Stationery Distributor.** 28+ years, authorized for **Kangaro & Pidilite**. Logistics network across 18 Maharashtra districts + PAN-India & exports. Annual rate contracts, bulk procurement, copier paper, staplers, cable ties, adhesives. Book a slot to streamline your supply chain.",
    phone: "919763192224",
    website: "https://admint.in/",
  },
} as const satisfies Record<string, Owner>;

export type OwnerKey = keyof typeof OWNERS;

export const SLOTS = [
  { id: "9-12", label: "9:00 AM – 12:00 PM", short: "9–12" },
  { id: "12-3", label: "12:00 PM – 3:00 PM", short: "12–3" },
  { id: "3-7", label: "3:00 PM – 7:00 PM", short: "3–7" },
  { id: "7-9", label: "7:00 PM – 9:00 PM", short: "7–9" },
] as const;

export type SlotId = typeof SLOTS[number]["id"];
