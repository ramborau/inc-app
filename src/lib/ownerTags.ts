// Per-owner opportunity-tag picker (HandshakeDialog chips + UI labels).
//
// Each owner has their own 4-chip set so the meeting-tag picker speaks their
// business language. The id of each tag is a stable slug used for storage;
// `label` is the user-facing button text; `tone` hints UI colour.

export type OpportunityTag = {
  id: string;
  label: string;
  /** Lucide icon name to render (resolved in the dialog, no imports here). */
  icon: "MessageCircle" | "Bot" | "Workflow" | "HeartHandshake" | "Hammer" | "Cog" | "Boxes" | "Factory" | "Pencil" | "Droplets" | "Truck" | "FileCheck";
  /** Used in email/AI prompts to describe the opportunity in natural language. */
  description: string;
};

const RAHUL: OpportunityTag[] = [
  { id: "whatsapp",   label: "WhatsApp",   icon: "MessageCircle",   description: "WhatsApp Business API automation for the recipient's customer engagement / sales / support" },
  { id: "ai",         label: "AI",         icon: "Bot",             description: "Custom AI apps, chatbots, voice agents, or AI workflow tooling" },
  { id: "automation", label: "Automation", icon: "Workflow",        description: "Sales / ops / lead-gen workflow automation across channels" },
  { id: "partner",    label: "Partner",    icon: "HeartHandshake",  description: "Mutual referral / power-team partnership opportunity" },
];

const SACHIN: OpportunityTag[] = [
  { id: "modular_kitchens", label: "Modular",       icon: "Boxes",   description: "Modular kitchen / wardrobe / office furniture manufacturing setup" },
  { id: "cnc",              label: "CNC",           icon: "Cog",     description: "CNC routers, panel saws, drilling. Production-line machinery." },
  { id: "edge_bander",      label: "Edge Bander",   icon: "Hammer",  description: "Edge banding & finishing machines for furniture lines" },
  { id: "factory_setup",    label: "Factory Setup", icon: "Factory", description: "Complete furniture factory setup including installation + training + support" },
];

const VRUSHASEN: OpportunityTag[] = [
  { id: "stationery",    label: "Stationery",   icon: "Pencil",    description: "Corporate / institutional stationery supply: paper, files, writing, copier" },
  { id: "adhesives",     label: "Adhesives",    icon: "Droplets",  description: "Pidilite adhesives + cable ties + bonding consumables" },
  { id: "logistics",     label: "Logistics",    icon: "Truck",     description: "PAN-India logistics + 18-district Maharashtra distribution + export" },
  { id: "rate_contract", label: "Rate Contract",icon: "FileCheck", description: "Annual rate contracts / bulk procurement / institutional supply agreements" },
];

const OPPORTUNITY_TAGS_BY_OWNER: Record<string, OpportunityTag[]> = {
  u_rahul: RAHUL,
  u_sachin: SACHIN,
  u_vrushasen: VRUSHASEN,
};

/** Get the 4 chips for a given owner; falls back to Rahul's set if owner unknown. */
export function getOpportunityTags(userId: string | null | undefined): OpportunityTag[] {
  if (!userId) return RAHUL;
  return OPPORTUNITY_TAGS_BY_OWNER[userId] || RAHUL;
}

/** Look up a single tag by id within an owner's set (for label rendering after save). */
export function findTag(userId: string, tagId: string): OpportunityTag | undefined {
  return getOpportunityTags(userId).find(t => t.id === tagId);
}
