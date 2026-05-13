import fs from "node:fs";
import path from "node:path";

/** Slim per-profile entry shipped to the listing page. */
export type BniIndexEntry = {
  id: string;
  name: string;
  co: string;     // company
  pr: string;     // profession
  ch: string;     // chapter_name
  cs: string;     // chapter_slug
  ci: string;     // city
  rg: string;     // region
  img: string;    // profile_picture_url
  ph: boolean;    // has_phone
  dir: boolean;   // is_director
};

export type BniMeta = {
  generated_at: number;
  total: number;
  chapters: { name: string; slug: string; count: number }[];
  regions: { name: string; count: number }[];
  cities: { name: string; count: number }[];
};

const DATA_ROOT = path.join(process.cwd(), "data", "bni");
const INDEX_PATH = path.join(DATA_ROOT, "index.json");
const META_PATH = path.join(DATA_ROOT, "meta.json");
const SHARDS_DIR = path.join(DATA_ROOT, "shards");

let _index: BniIndexEntry[] | null = null;
let _meta: BniMeta | null = null;
const SHARD_CACHE_MAX = 64;
const _shardCache = new Map<string, any>();

export function loadIndex(): BniIndexEntry[] {
  if (_index) return _index;
  const raw = fs.readFileSync(INDEX_PATH, "utf-8");
  _index = JSON.parse(raw) as BniIndexEntry[];
  return _index;
}

export function loadMeta(): BniMeta {
  if (_meta) return _meta;
  const raw = fs.readFileSync(META_PATH, "utf-8");
  _meta = JSON.parse(raw) as BniMeta;
  return _meta;
}

export function loadChapter(slug: string): { chapter_name: string; count: number; members: any[] } | null {
  if (_shardCache.has(slug)) {
    const v = _shardCache.get(slug);
    _shardCache.delete(slug);
    _shardCache.set(slug, v);
    return v;
  }
  const safe = slug.replace(/[^a-z0-9-]/g, "");
  if (!safe || safe !== slug) return null;
  const file = path.join(SHARDS_DIR, `${safe}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf-8"));
    _shardCache.set(slug, data);
    if (_shardCache.size > SHARD_CACHE_MAX) {
      const oldestKey = _shardCache.keys().next().value;
      if (oldestKey !== undefined) _shardCache.delete(oldestKey);
    }
    return data;
  } catch (err) {
    console.error(`[bni] failed to parse shard ${safe}:`, err);
    return null;
  }
}

/** Find a single profile by id by scanning index, then loading the matching chapter shard. */
export function findById(id: string): any | null {
  const idx = loadIndex();
  const hit = idx.find(r => r.id === id);
  if (!hit) return null;
  const ch = loadChapter(hit.cs);
  if (!ch) return null;
  return ch.members.find((m: any) => m.id === id) || null;
}

/**
 * Lightweight slim lookup for one or many BNI ids — uses only the index,
 * no shard loads. Used by pages that need to render a name + avatar for a
 * shared/met BNI contact without paying the cost of loading the full
 * chapter shard. Returns a uniform shape that callers can merge with
 * ATTENDEES results.
 */
export type BniSlim = {
  id: string;
  name: string;
  company: string;
  profession: string;
  chapter_name: string;
  city: string;
  region: string;
  profile_picture_url: string;
  is_director: boolean;
  source: "bni";
};

export function findSlimByIds(ids: string[]): BniSlim[] {
  if (!ids.length) return [];
  const want = new Set(ids);
  const idx = loadIndex();
  const out: BniSlim[] = [];
  for (const r of idx) {
    if (!want.has(r.id)) continue;
    out.push({
      id: r.id,
      name: r.name,
      company: r.co,
      profession: r.pr,
      chapter_name: r.ch,
      city: r.ci,
      region: r.rg,
      profile_picture_url: r.img,
      is_director: r.dir,
      source: "bni",
    });
    if (out.length === want.size) break;
  }
  return out;
}
