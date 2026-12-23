import { db } from "@/db";
import { tasks } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const patch: Record<string, unknown> = {};
  if (body.name != null) patch.name = String(body.name);
  if (body.category != null) patch.category = String(body.category);
  if (body.color != null) patch.color = String(body.color);
  if (body.estimateMinutes != null) patch.estimateMinutes = Number(body.estimateMinutes);
  if (body.status != null) patch.status = String(body.status);
  if (body.notes !== undefined) patch.notes = body.notes ? String(body.notes) : null;
  const [row] = await db.update(tasks).set(patch).where(eq(tasks.id, Number(id))).returning();
  if (!row) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(row);
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.delete(tasks).where(eq(tasks.id, Number(id)));
  return Response.json({ ok: true });
}
