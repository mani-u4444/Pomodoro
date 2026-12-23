import { db } from "@/db";
import { sessions } from "@/db/schema";
import type { StepKind } from "@/lib/types";
import { and, desc, gte, lte, type SQL } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const conds: SQL[] = [];
  if (from) conds.push(gte(sessions.startedAt, new Date(from)));
  if (to) conds.push(lte(sessions.startedAt, new Date(to)));
  const rows = await db
    .select()
    .from(sessions)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(sessions.startedAt))
    .limit(4000);
  return Response.json(rows);
}

export async function DELETE() {
  const rows = await db.delete(sessions).returning({ id: sessions.id });
  return Response.json({ ok: true, removed: rows.length });
}

export async function POST(request: Request) {
  const body = await request.json();
  const started = new Date(body.startedAt);
  const ended = body.endedAt ? new Date(body.endedAt) : started;
  const actual = Number(body.actualSeconds || Math.max(0, (ended.getTime() - started.getTime()) / 1000));
  const [row] = await db
    .insert(sessions)
    .values({
      kind: (body.kind as StepKind) || "focus",
      label: String(body.label || "Session"),
      taskId: body.taskId ? Number(body.taskId) : null,
      routineId: body.routineId ? Number(body.routineId) : null,
      startedAt: started,
      endedAt: body.endedAt ? ended : null,
      plannedSeconds: Number(body.plannedSeconds || actual),
      actualSeconds: Math.round(actual),
      completed: body.completed !== false,
      quality: body.quality ?? null,
      tag: body.tag ? String(body.tag) : null,
      distractions: Number(body.distractions || 0),
      note: body.note ? String(body.note) : null,
      source: body.source || "timer",
      remoteId: body.remoteId ? String(body.remoteId) : null,
    })
    .returning();
  return Response.json(row, { status: 201 });
}
