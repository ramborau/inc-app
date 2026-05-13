import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const tasks = await db.tasks.all(u.id);
    const today = new Date(); today.setHours(23, 59, 59, 999);

    const overdue = tasks.filter(t => !t.done && new Date(t.date) < today).length;
    const todayPending = tasks.filter(t => !t.done && sameDay(new Date(t.date), new Date())).length;
    const meetingsTotal = (await db.meetings.list(u.id)).length;
    const todosTotal = tasks.filter(t => t.kind === "todo" && !t.done).length;
    const callsTotal = (await db.events.countsByKind(u.id) || {})["call"] || 0;

    return NextResponse.json({
      badge: overdue + todayPending,
      overdue,
      today: todayPending,
      meetings: meetingsTotal,
      todos: todosTotal,
      calls: callsTotal,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
