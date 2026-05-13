// Persistent database via libSQL (Turso in prod, local file in dev).
//
// History: this app started on better-sqlite3 with the DB file on the Vercel
// /tmp filesystem. /tmp is per-instance + ephemeral, so every deploy and every
// cold start wiped user data. Migrated to libSQL/Turso for durability.
//
// API shape is unchanged. Every method on `db.namespace.foo(...)` now returns
// a Promise<T>. Callsites add `await` in front; behaviour is otherwise identical.
//
// Local dev: `file:./src/data/_store/inc-app.db` works without setting any env.
// Production: set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN on Vercel.

import { createClient, type Client, type InValue } from "@libsql/client";
import fs from "fs";
import path from "path";
import { ensureSeed } from "./seed";

type Args = InValue[];

const DEV_DB_PATH = path.join(process.cwd(), "src", "data", "_store", "inc-app.db");

let _client: Client | null = null;
let _initPromise: Promise<Client> | null = null;

function buildClient(): Client {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (url) {
    return createClient({ url, authToken });
  }
  // On Vercel without Turso env vars: fall back to /tmp so the app still boots,
  // but log loudly because this DB is per-instance + ephemeral (data loss).
  if (process.env.VERCEL) {
    console.warn(
      "[db] TURSO_DATABASE_URL not set on Vercel. Falling back to /tmp/inc-app.db. " +
      "This is ephemeral and per-instance. Run `vercel integration add tursocloud/database` to fix."
    );
    fs.mkdirSync("/tmp", { recursive: true });
    return createClient({ url: "file:/tmp/inc-app.db" });
  }
  // Local dev: persistent file under the repo.
  fs.mkdirSync(path.dirname(DEV_DB_PATH), { recursive: true });
  return createClient({ url: `file:${DEV_DB_PATH}` });
}

async function migrate(c: Client): Promise<void> {
  await c.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      about_business TEXT,
      pdf_filename TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS favorites (
      user_id TEXT NOT NULL,
      attendee_id TEXT NOT NULL,
      PRIMARY KEY (user_id, attendee_id)
    );
    CREATE TABLE IF NOT EXISTS importants (
      user_id TEXT NOT NULL,
      attendee_id TEXT NOT NULL,
      PRIMARY KEY (user_id, attendee_id)
    );
    CREATE TABLE IF NOT EXISTS shortlist (
      user_id TEXT NOT NULL,
      attendee_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, attendee_id)
    );
    CREATE TABLE IF NOT EXISTS saved_searches (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      query TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      attendee_id TEXT,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      notes TEXT,
      date TEXT NOT NULL,
      slot TEXT,
      done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shared_contacts (
      id TEXT PRIMARY KEY,
      from_user_id TEXT NOT NULL,
      to_user_id TEXT NOT NULL,
      attendee_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT,
      payload TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS threads (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      messages TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS scanned_cards (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      data TEXT NOT NULL,
      image TEXT,
      starred INTEGER NOT NULL DEFAULT 0,
      shortlisted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      kind TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      attendee_id TEXT,
      meta TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_events_user_kind ON events(user_id, kind);
    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      attendee_ids TEXT NOT NULL,
      scanned_card_id TEXT,
      kind TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      scores TEXT NOT NULL DEFAULT '{}',
      total_score INTEGER,
      outcome TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_meetings_user ON meetings(user_id);
    CREATE TABLE IF NOT EXISTS wa_templates (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'message',
      message TEXT NOT NULL,
      files TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS generated_images (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      data_url TEXT,
      url TEXT,
      attendee_id TEXT,
      caption TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS saved_filters (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      filters_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_saved_filters_user ON saved_filters(user_id);
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      guest_first_name TEXT NOT NULL,
      guest_last_name TEXT NOT NULL,
      guest_phone_e164 TEXT NOT NULL,
      guest_phone_country TEXT,
      meeting_url TEXT,
      date TEXT NOT NULL,
      slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bookings_owner_date ON bookings(owner_id, date);
    CREATE TABLE IF NOT EXISTS ai_suggestions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT,
      contact_id TEXT,
      title TEXT,
      body TEXT,
      action TEXT,
      status TEXT DEFAULT 'open',
      created_at TEXT NOT NULL,
      accepted_at TEXT,
      dismissed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_ai_sugg_user ON ai_suggestions(user_id, status);
    CREATE TABLE IF NOT EXISTS outbound_log (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      attendee_id TEXT,
      channel TEXT NOT NULL,
      template_id TEXT,
      recipient TEXT,
      subject TEXT,
      provider_id TEXT,
      status TEXT NOT NULL,
      error TEXT,
      payload TEXT,
      sent_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_outbound_user ON outbound_log(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_outbound_attendee ON outbound_log(attendee_id);
    CREATE TABLE IF NOT EXISTS link_visits (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      attendee_id TEXT NOT NULL,
      source TEXT NOT NULL,
      referer TEXT,
      user_agent TEXT,
      ip TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_link_visits_owner ON link_visits(owner_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_link_visits_attendee ON link_visits(owner_id, attendee_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_user_remind ON tasks(user_id, date);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
    CREATE INDEX IF NOT EXISTS idx_shared_to_user ON shared_contacts(to_user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_scanned_user ON scanned_cards(user_id, created_at DESC);
  `);

  // Idempotent ALTER TABLE ADD COLUMN migrations. libSQL/SQLite throws on
  // duplicate column adds, so we probe pragma_table_info first.
  async function ensureColumn(table: string, column: string, ddl: string) {
    const r = await c.execute(`PRAGMA table_info(${table})`);
    const cols = r.rows.map((row: any) => String(row.name));
    if (!cols.includes(column)) {
      await c.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    }
  }
  await ensureColumn("tasks", "remind_at", "remind_at TEXT");
  await ensureColumn("tasks", "reminded_at", "reminded_at TEXT");
  await ensureColumn("tasks", "reminder_status", "reminder_status TEXT");
  await ensureColumn("meetings", "thank_you_sent_at", "thank_you_sent_at TEXT");
  await ensureColumn("meetings", "last_followup_at", "last_followup_at TEXT");
  await ensureColumn("users", "email_bounced", "email_bounced INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("scanned_cards", "images_json", "images_json TEXT");
  await ensureColumn("scanned_cards", "ocr_count", "ocr_count INTEGER NOT NULL DEFAULT 1");

  await ensureSeed(c);
}

function getDb(): Promise<Client> {
  if (_client) return Promise.resolve(_client);
  if (_initPromise) return _initPromise;
  _initPromise = (async () => {
    const c = buildClient();
    await migrate(c);
    _client = c;
    return c;
  })();
  return _initPromise;
}

// -- thin query helpers --------------------------------------------------

async function getOne<T = any>(sql: string, args: Args = []): Promise<T | null> {
  const c = await getDb();
  const r = await c.execute({ sql, args });
  return (r.rows[0] as unknown as T) || null;
}

async function getAll<T = any>(sql: string, args: Args = []): Promise<T[]> {
  const c = await getDb();
  const r = await c.execute({ sql, args });
  return r.rows as unknown as T[];
}

async function run(sql: string, args: Args = []): Promise<{ rowsAffected: number; lastInsertRowid: bigint | null }> {
  const c = await getDb();
  const r = await c.execute({ sql, args });
  return { rowsAffected: Number(r.rowsAffected || 0), lastInsertRowid: r.lastInsertRowid ?? null };
}

// ----- types -----
export type User = {
  id: string;
  email: string;
  password_hash: string;
  first_name?: string;
  last_name?: string;
  about_business?: string;
  pdf_filename?: string;
  created_at: string;
};

export type Task = {
  id: string;
  user_id: string;
  attendee_id?: string | null;
  kind: "callback" | "meeting" | "todo" | "action" | "comm_pending" | string;
  title: string;
  notes?: string | null;
  date: string;
  slot?: string | null;
  done: boolean;
  created_at: string;
  remind_at?: string | null;
  reminded_at?: string | null;
  reminder_status?: "pending" | "sent" | "failed" | "skipped" | null;
};

export type SharedContact = {
  id: string;
  from_user_id: string;
  to_user_id: string;
  attendee_id: string;
  kind: "contact" | "client" | "explore";
  note?: string | null;
  created_at: string;
};

export type Notification = {
  id: string;
  user_id: string;
  kind: "shared" | "reminder" | "task";
  title: string;
  body?: string | null;
  payload?: any;
  read: boolean;
  created_at: string;
};

export type Booking = {
  id: string;
  owner_id: string;
  guest_first_name: string;
  guest_last_name: string;
  guest_phone_e164: string;
  guest_phone_country?: string | null;
  meeting_url?: string | null;
  date: string;
  slot: string;
  status?: string;
  created_at: string;
};

export type Thread = {
  id: string;
  user_id: string;
  title: string;
  messages: { role: "user" | "assistant" | "system"; content: string; ts: number }[];
  created_at: string;
};

// ----- exports -----
export const db = {
  users: {
    findByEmail: async (email: string): Promise<User | null> =>
      getOne<User>("SELECT * FROM users WHERE email=? COLLATE NOCASE", [email]),
    findById: async (id: string): Promise<User | null> =>
      getOne<User>("SELECT * FROM users WHERE id=?", [id]),
    all: async () =>
      getAll<{ id: string; email: string; first_name: string; last_name: string }>(
        "SELECT id, email, first_name, last_name FROM users",
      ),
    upsert: async (u: User): Promise<User> => {
      await run(
        `INSERT INTO users (id, email, password_hash, first_name, last_name, about_business, pdf_filename, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           email=excluded.email, password_hash=excluded.password_hash,
           first_name=excluded.first_name, last_name=excluded.last_name,
           about_business=excluded.about_business, pdf_filename=excluded.pdf_filename`,
        [u.id, u.email, u.password_hash, u.first_name ?? null, u.last_name ?? null,
         u.about_business ?? null, u.pdf_filename ?? null, u.created_at],
      );
      return u;
    },
  },

  shortlist: {
    list: async (user_id: string): Promise<string[]> => {
      const rows = await getAll<{ attendee_id: string }>(
        "SELECT attendee_id FROM shortlist WHERE user_id=? ORDER BY created_at DESC",
        [user_id],
      );
      return rows.map(r => r.attendee_id);
    },
    toggle: async (user_id: string, attendee_id: string): Promise<boolean> => {
      const has = await getOne<{ a: number }>(
        "SELECT 1 a FROM shortlist WHERE user_id=? AND attendee_id=?",
        [user_id, attendee_id],
      );
      if (has) {
        await run("DELETE FROM shortlist WHERE user_id=? AND attendee_id=?", [user_id, attendee_id]);
        return false;
      }
      await run("INSERT INTO shortlist (user_id, attendee_id, created_at) VALUES (?,?,?)",
        [user_id, attendee_id, new Date().toISOString()]);
      return true;
    },
    add: async (user_id: string, attendee_id: string): Promise<boolean> => {
      const has = await getOne<{ a: number }>(
        "SELECT 1 a FROM shortlist WHERE user_id=? AND attendee_id=?",
        [user_id, attendee_id],
      );
      if (has) return false;
      await run("INSERT INTO shortlist (user_id, attendee_id, created_at) VALUES (?,?,?)",
        [user_id, attendee_id, new Date().toISOString()]);
      return true;
    },
  },

  tasks: {
    all: async (user_id: string): Promise<Task[]> => {
      const rows = await getAll<any>("SELECT * FROM tasks WHERE user_id=? ORDER BY date ASC", [user_id]);
      return rows.map(t => ({ ...t, done: !!t.done }));
    },
    create: async (t: Task): Promise<Task> => {
      await run(
        `INSERT INTO tasks(id,user_id,attendee_id,kind,title,notes,date,slot,done,created_at,remind_at,reminder_status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [t.id, t.user_id, t.attendee_id ?? null, t.kind, t.title, t.notes ?? null,
         t.date, t.slot ?? null, t.done ? 1 : 0, t.created_at,
         t.remind_at ?? null,
         t.reminder_status ?? (t.remind_at ? "pending" : null)],
      );
      return t;
    },
    update: async (t: Task): Promise<Task> => {
      await run(
        `UPDATE tasks SET title=?, notes=?, date=?, slot=?, done=?, kind=?, remind_at=?, reminder_status=? WHERE id=? AND user_id=?`,
        [t.title, t.notes ?? null, t.date, t.slot ?? null, t.done ? 1 : 0, t.kind, t.remind_at ?? null, t.reminder_status ?? null, t.id, t.user_id],
      );
      return t;
    },
    findById: async (user_id: string, id: string): Promise<Task | null> => {
      const r = await getOne<any>("SELECT * FROM tasks WHERE id=? AND user_id=?", [id, user_id]);
      return r ? { ...r, done: !!r.done } : null;
    },
    remove: async (user_id: string, id: string) =>
      run("DELETE FROM tasks WHERE id=? AND user_id=?", [id, user_id]),
    dueReminders: async (nowIso: string, limit = 200): Promise<Task[]> => {
      const rows = await getAll<any>(
        `SELECT * FROM tasks
         WHERE remind_at IS NOT NULL
           AND reminded_at IS NULL
           AND (reminder_status IS NULL OR reminder_status = 'pending')
           AND remind_at <= ?
           AND done = 0
         ORDER BY remind_at ASC
         LIMIT ?`,
        [nowIso, limit],
      );
      return rows.map(t => ({ ...t, done: !!t.done }));
    },
    markReminded: async (id: string, status: "sent" | "failed" | "skipped" = "sent") =>
      run(`UPDATE tasks SET reminded_at=?, reminder_status=? WHERE id=?`,
        [new Date().toISOString(), status, id]),
  },

  outbound: {
    log: async (row: {
      id: string;
      user_id: string;
      attendee_id?: string | null;
      channel: "email" | "whatsapp";
      template_id?: string | null;
      recipient?: string | null;
      subject?: string | null;
      provider_id?: string | null;
      status: "queued" | "sent" | "delivered" | "bounced" | "failed" | "read";
      error?: string | null;
      payload?: any;
      sent_at?: string | null;
    }) => {
      await run(
        `INSERT INTO outbound_log(id,user_id,attendee_id,channel,template_id,recipient,subject,provider_id,status,error,payload,sent_at,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [row.id, row.user_id, row.attendee_id ?? null, row.channel,
         row.template_id ?? null, row.recipient ?? null, row.subject ?? null,
         row.provider_id ?? null, row.status, row.error ?? null,
         row.payload ? JSON.stringify(row.payload) : null,
         row.sent_at ?? null, new Date().toISOString()],
      );
      return row;
    },
    updateStatus: async (id: string, status: string, providerId?: string | null, error?: string | null) =>
      run(`UPDATE outbound_log SET status=?, provider_id=COALESCE(?, provider_id), error=? WHERE id=?`,
        [status, providerId ?? null, error ?? null, id]),
    forAttendee: async (attendee_id: string, limit = 20) =>
      getAll(`SELECT * FROM outbound_log WHERE attendee_id=? ORDER BY datetime(created_at) DESC LIMIT ?`,
        [attendee_id, limit]),
    findByProviderId: async (provider_id: string) =>
      getOne(`SELECT * FROM outbound_log WHERE provider_id=?`, [provider_id]),
  },

  shared: {
    inbox: async (user_id: string): Promise<SharedContact[]> =>
      getAll<SharedContact>("SELECT * FROM shared_contacts WHERE to_user_id=? ORDER BY datetime(created_at) DESC", [user_id]),
    sent: async (user_id: string): Promise<SharedContact[]> =>
      getAll<SharedContact>("SELECT * FROM shared_contacts WHERE from_user_id=? ORDER BY datetime(created_at) DESC", [user_id]),
    create: async (s: SharedContact): Promise<SharedContact> => {
      await run(
        `INSERT INTO shared_contacts(id,from_user_id,to_user_id,attendee_id,kind,note,created_at) VALUES (?,?,?,?,?,?,?)`,
        [s.id, s.from_user_id, s.to_user_id, s.attendee_id, s.kind, s.note ?? null, s.created_at],
      );
      return s;
    },
  },

  notifications: {
    list: async (user_id: string): Promise<Notification[]> => {
      const rows = await getAll<any>(
        "SELECT * FROM notifications WHERE user_id=? ORDER BY datetime(created_at) DESC",
        [user_id],
      );
      return rows.map(n => ({ ...n, read: !!n.read, payload: safeParse(n.payload) }));
    },
    unreadCount: async (user_id: string): Promise<number> => {
      const r = await getOne<{ c: number }>(
        "SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read=0", [user_id],
      );
      return Number(r?.c || 0);
    },
    create: async (n: Notification): Promise<Notification> => {
      await run(
        `INSERT INTO notifications(id,user_id,kind,title,body,payload,read,created_at) VALUES (?,?,?,?,?,?,?,?)`,
        [n.id, n.user_id, n.kind, n.title, n.body ?? null,
         JSON.stringify(n.payload ?? null), n.read ? 1 : 0, n.created_at],
      );
      return n;
    },
    markRead: async (user_id: string, id: string) =>
      run("UPDATE notifications SET read=1 WHERE user_id=? AND id=?", [user_id, id]),
    markAllRead: async (user_id: string) =>
      run("UPDATE notifications SET read=1 WHERE user_id=?", [user_id]),
  },

  scanned: {
    all: async (user_id: string) => {
      const rows = await getAll<any>(
        "SELECT * FROM scanned_cards WHERE user_id=? ORDER BY datetime(created_at) DESC",
        [user_id],
      );
      return rows.map(s => ({
        ...s,
        starred: !!s.starred,
        shortlisted: !!s.shortlisted,
        data: safeParse(s.data) ?? {},
        images: safeParse(s.images_json) ?? (s.image ? [s.image] : []),
      }));
    },
    others: async (user_id: string) => {
      const rows = await getAll<any>(`
        SELECT s.*, u.first_name, u.last_name FROM scanned_cards s
        LEFT JOIN users u ON u.id = s.user_id
        WHERE s.user_id != ?
        ORDER BY datetime(s.created_at) DESC
        LIMIT 200
      `, [user_id]);
      return rows.map(s => ({
        ...s,
        starred: !!s.starred,
        shortlisted: !!s.shortlisted,
        data: safeParse(s.data) ?? {},
        scanned_by: (s.first_name || "").trim() || "Someone",
      }));
    },
    findById: async (user_id: string, id: string) => {
      const r = await getOne<any>("SELECT * FROM scanned_cards WHERE id=? AND user_id=?", [id, user_id]);
      if (!r) return null;
      return {
        ...r,
        starred: !!r.starred,
        shortlisted: !!r.shortlisted,
        data: safeParse(r.data) ?? {},
        images: safeParse(r.images_json) ?? (r.image ? [r.image] : []),
      };
    },
    create: async (s: { id: string; user_id: string; data: any; image?: string | null; images?: string[] | null; ocr_count?: number; starred?: boolean; shortlisted?: boolean; created_at: string }) => {
      const imagesJson = s.images && s.images.length ? JSON.stringify(s.images) : null;
      const ocrCount = typeof s.ocr_count === "number" ? s.ocr_count : (s.images?.length || 1);
      await run(
        "INSERT INTO scanned_cards(id,user_id,data,image,images_json,ocr_count,starred,shortlisted,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        [s.id, s.user_id, JSON.stringify(s.data ?? {}), s.image ?? null, imagesJson, ocrCount,
         s.starred ? 1 : 0, s.shortlisted ? 1 : 0, s.created_at],
      );
    },
    update: async (user_id: string, id: string, patch: Partial<{ data: any; starred: boolean; shortlisted: boolean }>) => {
      const cur = await getOne<any>("SELECT * FROM scanned_cards WHERE id=? AND user_id=?", [id, user_id]);
      if (!cur) return null;
      const next = {
        data: patch.data !== undefined ? JSON.stringify(patch.data) : cur.data,
        starred: patch.starred !== undefined ? (patch.starred ? 1 : 0) : cur.starred,
        shortlisted: patch.shortlisted !== undefined ? (patch.shortlisted ? 1 : 0) : cur.shortlisted,
      };
      await run("UPDATE scanned_cards SET data=?, starred=?, shortlisted=? WHERE id=? AND user_id=?",
        [next.data, next.starred, next.shortlisted, id, user_id]);
      return getOne<any>("SELECT * FROM scanned_cards WHERE id=? AND user_id=?", [id, user_id]);
    },
    remove: async (user_id: string, id: string) =>
      run("DELETE FROM scanned_cards WHERE id=? AND user_id=?", [id, user_id]),
  },

  webhooks: {
    create: async (e: { id: string; user_id?: string | null; kind: string; payload: any; created_at: string }) =>
      run("INSERT INTO webhook_events(id,user_id,kind,payload,created_at) VALUES (?,?,?,?,?)",
        [e.id, e.user_id ?? null, e.kind, JSON.stringify(e.payload ?? {}), e.created_at]),
    recent: async (limit = 50) => {
      const rows = await getAll<any>(
        "SELECT * FROM webhook_events ORDER BY datetime(created_at) DESC LIMIT ?", [limit],
      );
      return rows.map(e => ({ ...e, payload: safeParse(e.payload) }));
    },
  },

  events: {
    log: async (e: { user_id: string; kind: string; attendee_id?: string | null; meta?: any }) =>
      run("INSERT INTO events(id,user_id,kind,attendee_id,meta,created_at) VALUES (?,?,?,?,?,?)",
        [crypto.randomUUID(), e.user_id, e.kind, e.attendee_id ?? null,
         JSON.stringify(e.meta ?? {}), new Date().toISOString()]),
    countsByKind: async (user_id: string): Promise<Record<string, number>> => {
      const rows = await getAll<{ kind: string; c: number }>(
        "SELECT kind, COUNT(*) c FROM events WHERE user_id=? GROUP BY kind", [user_id],
      );
      const out: Record<string, number> = {};
      for (const r of rows) out[r.kind] = Number(r.c);
      return out;
    },
    countsByUserAndKind: async () =>
      getAll<{ user_id: string; kind: string; c: number }>(
        "SELECT user_id, kind, COUNT(*) c FROM events GROUP BY user_id, kind",
      ),
    recent: async (user_id: string, kind: string, limit = 50) => {
      const rows = await getAll<any>(
        "SELECT id, kind, attendee_id, meta, created_at FROM events WHERE user_id=? AND kind=? ORDER BY datetime(created_at) DESC LIMIT ?",
        [user_id, kind, limit],
      );
      return rows.map(e => ({ ...e, meta: safeParse(e.meta) || {} }));
    },
  },

  meetings: {
    list: async (user_id: string) => {
      const rows = await getAll<any>(
        "SELECT * FROM meetings WHERE user_id=? ORDER BY datetime(created_at) DESC", [user_id],
      );
      return rows.map(m => ({ ...m, attendee_ids: safeParse(m.attendee_ids) || [], tags: safeParse(m.tags) || [], scores: safeParse(m.scores) || {} }));
    },
    get: async (user_id: string, id: string) => {
      const r = await getOne<any>("SELECT * FROM meetings WHERE user_id=? AND id=?", [user_id, id]);
      return r ? { ...r, attendee_ids: safeParse(r.attendee_ids) || [], tags: safeParse(r.tags) || [], scores: safeParse(r.scores) || {} } : null;
    },
    create: async (m: { id: string; user_id: string; attendee_ids: string[]; scanned_card_id?: string | null; kind: string; tags: string[]; scores: Record<string, number>; total_score?: number; outcome?: string; notes?: string }) =>
      run(
        "INSERT INTO meetings(id,user_id,attendee_ids,scanned_card_id,kind,tags,scores,total_score,outcome,notes,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?, 'open', ?)",
        [m.id, m.user_id, JSON.stringify(m.attendee_ids), m.scanned_card_id ?? null, m.kind,
         JSON.stringify(m.tags), JSON.stringify(m.scores), m.total_score ?? null,
         m.outcome ?? null, m.notes ?? null, new Date().toISOString()],
      ),
    update: async (user_id: string, id: string, patch: Partial<{ status: string; notes: string; tags: string[]; scores: Record<string, number>; total_score: number; outcome: string }>) => {
      const cur = await getOne<any>("SELECT * FROM meetings WHERE user_id=? AND id=?", [user_id, id]);
      if (!cur) return false;
      const next = {
        status: patch.status ?? cur.status,
        notes: patch.notes ?? cur.notes,
        tags: JSON.stringify(patch.tags ?? safeParse(cur.tags) ?? []),
        scores: JSON.stringify(patch.scores ?? safeParse(cur.scores) ?? {}),
        total_score: patch.total_score ?? cur.total_score,
        outcome: patch.outcome ?? cur.outcome,
      };
      await run("UPDATE meetings SET status=?, notes=?, tags=?, scores=?, total_score=?, outcome=? WHERE user_id=? AND id=?",
        [next.status, next.notes, next.tags, next.scores, next.total_score, next.outcome, user_id, id]);
      return true;
    },
    forAttendee: async (user_id: string, attendee_id: string) => {
      const rows = await getAll<any>(`
        SELECT m.* FROM meetings m
        WHERE m.user_id=? AND EXISTS (
          SELECT 1 FROM json_each(m.attendee_ids) WHERE value=?
        )
        ORDER BY datetime(m.created_at) DESC
      `, [user_id, attendee_id]);
      return rows.map(m => ({ ...m, attendee_ids: safeParse(m.attendee_ids) || [], tags: safeParse(m.tags) || [], scores: safeParse(m.scores) || {} }));
    },
  },

  waTemplates: {
    list: async (user_id: string) => {
      const rows = await getAll<any>(
        "SELECT * FROM wa_templates WHERE user_id=? ORDER BY datetime(created_at) DESC", [user_id],
      );
      return rows.map(t => ({ ...t, files: safeParse(t.files) || [] }));
    },
    get: async (user_id: string, id: string) => {
      const r = await getOne<any>("SELECT * FROM wa_templates WHERE user_id=? AND id=?", [user_id, id]);
      return r ? { ...r, files: safeParse(r.files) || [] } : null;
    },
    create: async (t: { id: string; user_id: string; name: string; kind?: string; message: string; files?: any[] }) =>
      run("INSERT INTO wa_templates(id,user_id,name,kind,message,files,created_at) VALUES (?,?,?,?,?,?,?)",
        [t.id, t.user_id, t.name, t.kind || "message", t.message,
         JSON.stringify(t.files || []), new Date().toISOString()]),
    update: async (user_id: string, id: string, patch: { name?: string; kind?: string; message?: string; files?: any[] }) => {
      const cur = await getOne<any>("SELECT * FROM wa_templates WHERE user_id=? AND id=?", [user_id, id]);
      if (!cur) return false;
      await run("UPDATE wa_templates SET name=?, kind=?, message=?, files=? WHERE user_id=? AND id=?",
        [patch.name ?? cur.name, patch.kind ?? cur.kind, patch.message ?? cur.message,
         JSON.stringify(patch.files ?? safeParse(cur.files) ?? []), user_id, id]);
      return true;
    },
    remove: async (user_id: string, id: string) =>
      run("DELETE FROM wa_templates WHERE user_id=? AND id=?", [user_id, id]),
  },

  images: {
    list: async (user_id: string) =>
      getAll<any>("SELECT * FROM generated_images WHERE user_id=? ORDER BY datetime(created_at) DESC", [user_id]),
    listAll: async () =>
      getAll<any>("SELECT * FROM generated_images ORDER BY datetime(created_at) DESC LIMIT 200"),
    create: async (g: { id: string; user_id: string; kind: string; data_url?: string | null; url?: string | null; attendee_id?: string | null; caption?: string | null; created_at: string }) =>
      run("INSERT INTO generated_images(id,user_id,kind,data_url,url,attendee_id,caption,created_at) VALUES (?,?,?,?,?,?,?,?)",
        [g.id, g.user_id, g.kind, g.data_url ?? null, g.url ?? null,
         g.attendee_id ?? null, g.caption ?? null, g.created_at]),
    remove: async (user_id: string, id: string) =>
      run("DELETE FROM generated_images WHERE user_id=? AND id=?", [user_id, id]),
  },

  aiSuggestions: {
    list: async (user_id: string, status: "open" | "accepted" | "dismissed" | "all" = "open") => {
      if (status === "all") {
        return getAll<any>("SELECT * FROM ai_suggestions WHERE user_id=? ORDER BY datetime(created_at) DESC LIMIT 50", [user_id]);
      }
      return getAll<any>("SELECT * FROM ai_suggestions WHERE user_id=? AND status=? ORDER BY datetime(created_at) DESC LIMIT 50", [user_id, status]);
    },
    get: async (user_id: string, id: string) =>
      getOne<any>("SELECT * FROM ai_suggestions WHERE user_id=? AND id=?", [user_id, id]),
    create: async (s: { id: string; user_id: string; kind?: string; contact_id?: string; title?: string; body?: string; action?: string; created_at: string }) =>
      run("INSERT INTO ai_suggestions(id,user_id,kind,contact_id,title,body,action,status,created_at) VALUES (?,?,?,?,?,?,?, 'open', ?)",
        [s.id, s.user_id, s.kind || null, s.contact_id || null, s.title || null,
         s.body || null, s.action || null, s.created_at]),
    markAccepted: async (user_id: string, id: string) =>
      run("UPDATE ai_suggestions SET status='accepted', accepted_at=? WHERE user_id=? AND id=?",
        [new Date().toISOString(), user_id, id]),
    markDismissed: async (user_id: string, id: string) =>
      run("UPDATE ai_suggestions SET status='dismissed', dismissed_at=? WHERE user_id=? AND id=?",
        [new Date().toISOString(), user_id, id]),
    clearOpen: async (user_id: string) =>
      run("UPDATE ai_suggestions SET status='dismissed', dismissed_at=? WHERE user_id=? AND status='open'",
        [new Date().toISOString(), user_id]),
  },

  savedFilters: {
    list: async (user_id: string) => {
      const rows = await getAll<any>(
        "SELECT * FROM saved_filters WHERE user_id=? ORDER BY datetime(created_at) DESC", [user_id],
      );
      return rows.map(r => ({ ...r, filters: safeParse(r.filters_json) ?? {} }));
    },
    create: async (s: { id: string; user_id: string; name: string; filters: any; created_at: string }) => {
      await run("INSERT INTO saved_filters(id,user_id,name,filters_json,created_at) VALUES (?,?,?,?,?)",
        [s.id, s.user_id, s.name, JSON.stringify(s.filters || {}), s.created_at]);
      return s;
    },
    remove: async (user_id: string, id: string) =>
      run("DELETE FROM saved_filters WHERE id=? AND user_id=?", [id, user_id]),
  },

  bookings: {
    list: async (owner_id: string, date?: string): Promise<Booking[]> => {
      if (date) {
        return getAll<Booking>("SELECT * FROM bookings WHERE owner_id=? AND date=? ORDER BY datetime(created_at) DESC",
          [owner_id, date]);
      }
      return getAll<Booking>("SELECT * FROM bookings WHERE owner_id=? ORDER BY datetime(created_at) DESC",
        [owner_id]);
    },
    create: async (b: Booking): Promise<Booking> => {
      await run(
        `INSERT INTO bookings (id, owner_id, guest_first_name, guest_last_name, guest_phone_e164, guest_phone_country, meeting_url, date, slot, status, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [b.id, b.owner_id, b.guest_first_name, b.guest_last_name, b.guest_phone_e164,
         b.guest_phone_country ?? null, b.meeting_url ?? null, b.date, b.slot,
         b.status ?? "confirmed", b.created_at],
      );
      return b;
    },
    isSlotTaken: async (owner_id: string, date: string, slot: string): Promise<boolean> => {
      const r = await getOne("SELECT 1 FROM bookings WHERE owner_id=? AND date=? AND slot=? AND status!='cancelled' LIMIT 1",
        [owner_id, date, slot]);
      return !!r;
    },
  },

  linkVisits: {
    record: async (v: { id: string; owner_id: string; attendee_id: string; source: string; referer?: string | null; user_agent?: string | null; ip?: string | null }) =>
      run(
        "INSERT INTO link_visits(id,owner_id,attendee_id,source,referer,user_agent,ip,created_at) VALUES (?,?,?,?,?,?,?,?)",
        [v.id, v.owner_id, v.attendee_id, v.source,
         v.referer ?? null, v.user_agent ?? null, v.ip ?? null,
         new Date().toISOString()],
      ),
    /** Aggregated per-attendee summary: visit count + first/last visit. */
    summary: async (owner_id: string) =>
      getAll<{ attendee_id: string; visits: number; first_seen: string; last_seen: string; sources: string }>(
        `SELECT attendee_id,
                COUNT(*) AS visits,
                MIN(created_at) AS first_seen,
                MAX(created_at) AS last_seen,
                GROUP_CONCAT(DISTINCT source) AS sources
         FROM link_visits
         WHERE owner_id = ?
         GROUP BY attendee_id
         ORDER BY MAX(created_at) DESC
         LIMIT 500`,
        [owner_id],
      ),
    /** Recent raw visits for the owner. */
    recent: async (owner_id: string, limit = 100) =>
      getAll<any>(
        "SELECT * FROM link_visits WHERE owner_id=? ORDER BY datetime(created_at) DESC LIMIT ?",
        [owner_id, limit],
      ),
  },

  threads: {
    all: async (user_id: string): Promise<Thread[]> => {
      const rows = await getAll<any>(
        "SELECT * FROM threads WHERE user_id=? ORDER BY datetime(created_at) DESC", [user_id],
      );
      return rows.map(t => ({ ...t, messages: safeParse(t.messages) ?? [] }));
    },
    get: async (user_id: string, id: string): Promise<Thread | null> => {
      const t = await getOne<any>("SELECT * FROM threads WHERE id=? AND user_id=?", [id, user_id]);
      return t ? { ...t, messages: safeParse(t.messages) ?? [] } : null;
    },
    upsert: async (t: Thread): Promise<Thread> => {
      await run(
        `INSERT INTO threads(id,user_id,title,messages,created_at) VALUES (?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET title=excluded.title, messages=excluded.messages`,
        [t.id, t.user_id, t.title, JSON.stringify(t.messages || []), t.created_at],
      );
      return t;
    },
    remove: async (user_id: string, id: string) =>
      run("DELETE FROM threads WHERE id=? AND user_id=?", [id, user_id]),
  },
};

function safeParse(s: any) {
  try { return s ? JSON.parse(String(s)) : null; } catch { return null; }
}
