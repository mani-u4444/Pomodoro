import { db } from "@/db";
import { routines } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const patch: Record<string, unknown> = {};
  if (body.name != null) patch.name = String(body.name);
  if (body.description != null) patch.description = String(body.description);
  if (body.steps != null) patch.steps = Array.isArray(body.steps) ? body.steps : [];
  const [row] = await db
    .update(routines)
    .set(patch)
    .where(eq(routines.id, Number(id)))
    .returning();
  if (!row) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(row);
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.delete(routines).where(eq(routines.id, Number(id)));
  return Response.json({ ok: true });
}
