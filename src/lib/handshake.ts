import {
  Handshake, TrendingUp, Share2, Crown, BellRing,
  CircleDashed, Minus, HeartHandshake, Sparkles,
  TrendingDown, Rocket, Target,
  UserX, Users, Network, Gem,
  User, UserCog, Briefcase, BadgeCheck,
  BellOff, Clock3, Calendar, AlarmClock,
  MessageCircle, Camera, ShoppingCart, Bot, Workflow, Megaphone,
  Archive, NotebookPen, ExternalLink, UserPlus, Bell,
  CalendarDays, FileText, Star,
  type LucideIcon,
} from "lucide-react";

export type ParamKey = "connection" | "opportunity" | "referral" | "authority" | "urgency";

export type ScoreOption = { value: number; label: string; icon: LucideIcon };
export type ScoreParam = { key: ParamKey; label: string; icon: LucideIcon; options: ScoreOption[] };

// Two-param model: business value × follow-up urgency. Max total = 10.
// Older meetings stored 5-param scores (connection/opportunity/referral/authority/urgency,
// max 25); outcomeFor() handles both ranges.
export const SCORE_PARAMS: ScoreParam[] = [
  {
    key: "opportunity",
    label: "Business Opportunity",
    icon: TrendingUp,
    options: [
      { value: 1, label: "None", icon: CircleDashed },
      { value: 2, label: "Low", icon: TrendingDown },
      { value: 3, label: "Medium", icon: TrendingUp },
      { value: 4, label: "High", icon: Rocket },
      { value: 5, label: "Immediate", icon: Target },
    ],
  },
  {
    key: "urgency",
    label: "Follow-Up Urgency",
    icon: BellRing,
    options: [
      { value: 1, label: "No Follow-Up", icon: BellOff },
      { value: 2, label: "Later", icon: Clock3 },
      { value: 3, label: "This Month", icon: Calendar },
      { value: 4, label: "This Week", icon: BellRing },
      { value: 5, label: "Immediate", icon: AlarmClock },
    ],
  },
];

export type TagKey = "whatsapp" | "instagram" | "ecommerce" | "ai" | "automation" | "marketing" | "partner";
export const OPPORTUNITY_TAGS: { key: TagKey; label: string; icon: LucideIcon }[] = [
  { key: "whatsapp",   label: "WhatsApp",   icon: MessageCircle },
  { key: "ai",         label: "AI",         icon: Bot },
  { key: "automation", label: "Automation", icon: Workflow },
  { key: "partner",    label: "Partner",    icon: HeartHandshake },
];

export type Outcome = "low" | "warm" | "strong" | "power";
export const OUTCOME_INFO: Record<Outcome, { label: string; icon: LucideIcon; color: string; range: string }> = {
  low:    { label: "Low Value Contact",  icon: CircleDashed, color: "#6b7280", range: "2–3 / 10" },
  warm:   { label: "Warm Contact",       icon: Handshake,    color: "#f59e0b", range: "4–6 / 10" },
  strong: { label: "Strong Opportunity", icon: Rocket,       color: "#10b981", range: "7–8 / 10" },
  power:  { label: "Power Connection",   icon: Crown,        color: "#7c3aed", range: "9–10 / 10" },
};

// Backwards-compatible. Old meetings (5 params, max 25) and new (2 params, max 10).
// We treat ratios so threshold is consistent across both.
export function outcomeFor(total: number, max = 10): Outcome {
  const pct = max > 0 ? total / max : 0;
  if (pct >= 0.85) return "power";
  if (pct >= 0.65) return "strong";
  if (pct >= 0.35) return "warm";
  return "low";
}

export type SmartAction = { id: string; label: string; icon: LucideIcon };

export const OUTCOME_ACTIONS: Record<Outcome, SmartAction[]> = {
  low: [
    { id: "archive",      label: "Archive Contact",   icon: Archive },
    { id: "notes",        label: "Add Notes",         icon: NotebookPen },
    { id: "later",        label: "Reconnect Later",   icon: Clock3 },
  ],
  warm: [
    { id: "wa-followup",  label: "WhatsApp Follow-Up", icon: MessageCircle },
    { id: "linkedin",     label: "Connect on LinkedIn", icon: ExternalLink },
    { id: "save",         label: "Save Contact",       icon: UserPlus },
    { id: "reminder",     label: "Add Reminder",       icon: Bell },
  ],
  strong: [
    { id: "schedule",     label: "Schedule 1-1",       icon: CalendarDays },
    { id: "company",      label: "Send Company Profile", icon: FileText },
    { id: "reminder",     label: "Follow-Up Reminder", icon: BellRing },
    { id: "opportunity",  label: "Create Opportunity", icon: Target },
  ],
  power: [
    { id: "proposal",     label: "Send Proposal",      icon: Briefcase },
    { id: "vip",          label: "Add to VIP",         icon: BadgeCheck },
    { id: "assign",       label: "Assign Team",        icon: Users },
    { id: "priority",     label: "Mark Priority",      icon: Star },
    { id: "pipeline",     label: "Create Deal",        icon: Workflow },
  ],
};

export const TAG_ACTIONS: Record<TagKey, SmartAction[]> = {
  whatsapp: [
    { id: "wa-demo",      label: "Send WA Demo",        icon: MessageCircle },
    { id: "wa-pricing",   label: "Share API Pricing",   icon: FileText },
    { id: "wa-automation",label: "Schedule Automation Demo", icon: Workflow },
  ],
  instagram: [
    { id: "ig-audit",     label: "Free IG Audit",       icon: Camera },
    { id: "ig-content",   label: "Send Content Plan",   icon: FileText },
  ],
  ecommerce: [
    { id: "ec-automation",label: "Ecommerce Automation",icon: ShoppingCart },
    { id: "ec-audit",     label: "Marketing Audit",     icon: TrendingDown },
    { id: "ec-cases",     label: "Growth Case Studies", icon: FileText },
  ],
  ai: [
    { id: "ai-cases",     label: "AI Use Cases",        icon: Bot },
    { id: "ai-consult",   label: "Book AI Consult",     icon: CalendarDays },
    { id: "ai-demo",      label: "Send AI Agent Demo",  icon: Sparkles },
  ],
  automation: [
    { id: "auto-flow",    label: "Send Workflow Pack",  icon: Workflow },
    { id: "auto-call",    label: "Discovery Call",      icon: CalendarDays },
  ],
  marketing: [
    { id: "mk-pkg",       label: "Send Marketing Pkg",  icon: Megaphone },
    { id: "mk-audit",     label: "Free Audit",          icon: FileText },
  ],
  partner: [
    { id: "pt-program",   label: "Share Partner Program", icon: HeartHandshake },
    { id: "pt-comm",      label: "Commission Structure",  icon: FileText },
    { id: "pt-pipeline",  label: "Add Reseller Pipeline", icon: Workflow },
  ],
};

export const KIND_OPTIONS: { key: "giver" | "client" | "explore"; label: string }[] = [
  { key: "giver",   label: "Giver" },
  { key: "client",  label: "Client" },
  { key: "explore", label: "Explore" },
];
