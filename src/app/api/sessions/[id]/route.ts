import { db } from "@/db";
import { sessions } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const patch: Record<string, unknown> = {};
  if (body.kind != null) patch.kind = String(body.kind);
  if (body.label != null) patch.label = String(body.label);
  if (body.taskId !== undefined) patch.taskId = body.taskId ? Number(body.taskId) : null;
  if (body.quality !== undefined) patch.quality = body.quality;
  if (body.tag !== undefined) patch.tag = body.tag ? String(body.tag) : null;
  if (body.note !== undefined) patch.note = body.note ? String(body.note) : null;
  if (body.completed != null) patch.completed = Boolean(body.completed);
  if (body.distractions != null) patch.distractions = Number(body.distractions);
  if (body.actualSeconds != null) {
    patch.actualSeconds = Number(body.actualSeconds);
    patch.plannedSeconds = Number(body.plannedSeconds ?? body.actualSeconds);
  }
  if (body.remoteId !== undefined) patch.remoteId = body.remoteId ? String(body.remoteId) : null;
  if (body.startedAt != null) patch.startedAt = new Date(body.startedAt);
  if (body.endedAt != null) patch.endedAt = new Date(body.endedAt);
  const [row] = await db.update(sessions).set(patch).where(eq(sessions.id, Number(id))).returning();
  if (!row) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(row);
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.delete(sessions).where(eq(sessions.id, Number(id)));
  return Response.json({ ok: true });
}
