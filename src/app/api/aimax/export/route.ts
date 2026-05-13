import { readSession } from "@/lib/auth";
import { loadIndex, loadMeta } from "@/lib/bni";
import { applyAimaxFilters, type AimaxFilters } from "@/lib/aimaxFilter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(v: any): string {
  const s = v == null ? "" : String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: Request) {
  const u = await readSession();
  if (!u) return new Response("Unauthorized", { status: 401 });

  const { searchParams } = new URL(req.url);
  const get = (k: string) => searchParams.get(k) || "";
  const list = (k: string) => searchParams.getAll(k).flatMap(v => v.split(",")).filter(Boolean);
  const filters: AimaxFilters = {
    states: list("states"),
    cities: list("cities"),
    regions: list("regions"),
    chapters: list("chapters"),
    professions: list("professions"),
    hasPhone: get("hasPhone") === "1",
    hasPhoto: get("hasPhoto") === "1",
    director: get("director") === "1",
    nameContains: get("nameContains"),
    companyContains: get("companyContains"),
    freeText: get("freeText"),
    minMembers: get("minMembers") ? Number(get("minMembers")) : undefined,
    maxMembers: get("maxMembers") ? Number(get("maxMembers")) : undefined,
    limit: 50000,
  };
  const idx = loadIndex();
  const meta = loadMeta();
  const chapterCounts = new Map<string, number>(meta.chapters.map(c => [c.name, c.count]));
  const rows = applyAimaxFilters(idx, chapterCounts, filters).slice(0, 50000);
  const header = ["id", "name", "company", "profession", "chapter", "city", "region", "is_director", "has_phone", "image"].join(",");
  const lines: string[] = [header];
  for (const r of rows) {
    lines.push([
      csvCell(r.id), csvCell(r.name), csvCell(r.co), csvCell(r.pr), csvCell(r.ch),
      csvCell(r.ci), csvCell(r.rg), csvCell(r.dir ? "yes" : ""), csvCell(r.ph ? "yes" : ""), csvCell(r.img),
    ].join(","));
  }
  const body = lines.join("\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bni-export-${Date.now()}.csv"`,
    },
  });
}
