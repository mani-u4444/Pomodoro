import { db } from "@/db";
import { sessions } from "@/db/schema";
import type { NewSession, StepKind } from "@/lib/types";
import { inArray, isNotNull } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** bulk insert used by the Google Sheets importer — skips rows already on record */
export async function POST(request: Request) {
  const body = (await request.json()) as { rows?: NewSession[] };
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) return Response.json({ inserted: 0, skipped: 0 });

  const remoteIds = rows.map((r) => r.remoteId).filter(Boolean) as string[];
  const existing = remoteIds.length
    ? await db
        .select({ remoteId: sessions.remoteId })
        .from(sessions)
        .where(inArray(sessions.remoteId, remoteIds))
    : [];
  const seen = new Set(existing.map((e) => e.remoteId));
  const fresh = rows.filter((r) => {
    if (r.remoteId && seen.has(r.remoteId)) return false;
    return new Date(r.startedAt).getTime() > 0;
  });

  if (!fresh.length) return Response.json({ inserted: 0, skipped: rows.length });

  await db.insert(sessions).values(
    fresh.map((r) => ({
      kind: (r.kind as StepKind) || "focus",
      label: String(r.label || "Session"),
      taskId: r.taskId ? Number(r.taskId) : null,
      routineId: r.routineId ? Number(r.routineId) : null,
      startedAt: new Date(r.startedAt),
      endedAt: r.endedAt ? new Date(r.endedAt) : new Date(r.startedAt),
      plannedSeconds: Math.round(Number(r.plannedSeconds || 0)),
      actualSeconds: Math.round(Number(r.actualSeconds || 0)),
      completed: r.completed !== false,
      quality: r.quality ?? null,
      tag: r.tag ?? null,
      distractions: Number(r.distractions || 0),
      note: r.note ?? null,
      source: r.source || "manual",
      remoteId: r.remoteId ?? null,
    })),
  );

  const total = await db.select({ id: sessions.id }).from(sessions).where(isNotNull(sessions.startedAt));
  return Response.json({ inserted: fresh.length, skipped: rows.length - fresh.length, total: total.length });
}
