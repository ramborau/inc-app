// Shared BNI filter pipeline for the AImax routes.
// Pulled out of the search route so the export route (and any future route)
// can reuse it without cross-route imports.
import type { BniIndexEntry } from "@/lib/bni";
import { cityToState } from "@/lib/aimax";

export type AimaxFilters = {
  states?: string[];
  cities?: string[];
  regions?: string[];
  chapters?: string[];
  professions?: string[];
  hasPhone?: boolean;
  hasPhoto?: boolean;
  director?: boolean;
  nameContains?: string;
  companyContains?: string;
  freeText?: string;
  minMembers?: number;
  maxMembers?: number;
  offset?: number;
  limit?: number;
};

export function applyAimaxFilters(idx: BniIndexEntry[], chapterCounts: Map<string, number>, f: AimaxFilters): BniIndexEntry[] {
  const states = new Set((f.states || []).map(s => s.toLowerCase()));
  const cities = new Set((f.cities || []).map(s => s.toLowerCase()));
  const regions = new Set((f.regions || []).map(s => s.toLowerCase()));
  const chapters = new Set((f.chapters || []).map(s => s.toLowerCase()));
  const professions = (f.professions || []).map(s => s.toLowerCase());
  const nameQ = (f.nameContains || "").toLowerCase().trim();
  const coQ = (f.companyContains || "").toLowerCase().trim();
  const freeQ = (f.freeText || "").toLowerCase().trim().split(/\s+/).filter(Boolean);

  return idx.filter(r => {
    if (cities.size && !cities.has((r.ci || "").toLowerCase())) return false;
    if (regions.size && !regions.has((r.rg || "").toLowerCase())) return false;
    if (chapters.size && !chapters.has((r.ch || "").toLowerCase())) return false;
    if (states.size) {
      const st = cityToState(r.ci || "").toLowerCase();
      if (!st || !states.has(st)) return false;
    }
    if (professions.length) {
      const pr = (r.pr || "").toLowerCase();
      let any = false;
      for (const p of professions) if (pr.includes(p)) { any = true; break; }
      if (!any) return false;
    }
    if (f.hasPhone && !r.ph) return false;
    if (f.hasPhoto && !r.img) return false;
    if (f.director && !r.dir) return false;
    if (nameQ && !(r.name || "").toLowerCase().includes(nameQ)) return false;
    if (coQ && !(r.co || "").toLowerCase().includes(coQ)) return false;
    if (freeQ.length) {
      const hay = `${r.name} ${r.co} ${r.pr} ${r.ch} ${r.ci} ${r.rg}`.toLowerCase();
      for (const t of freeQ) if (!hay.includes(t)) return false;
    }
    if (typeof f.minMembers === "number" || typeof f.maxMembers === "number") {
      const c = chapterCounts.get(r.ch) || 0;
      if (typeof f.minMembers === "number" && c < f.minMembers) return false;
      if (typeof f.maxMembers === "number" && c > f.maxMembers) return false;
    }
    return true;
  });
}
