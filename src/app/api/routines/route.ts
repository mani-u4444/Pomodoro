import { db } from "@/db";
import { routines } from "@/db/schema";
import { PRESETS } from "@/lib/presets";
import { asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  let rows = await db.select().from(routines).orderBy(asc(routines.id));
  if (rows.length === 0) {
    for (const p of PRESETS) {
      await db.insert(routines).values({ name: p.name, description: p.description, steps: p.steps, isSystem: true });
    }
    rows = await db.select().from(routines).orderBy(asc(routines.id));
  }
  return Response.json(rows.map((r) => ({ ...r, steps: Array.isArray(r.steps) ? r.steps : [] })));
}

export async function POST(request: Request) {
  const body = await request.json();
  const steps = Array.isArray(body.steps) ? body.steps : [];
  const [row] = await db
    .insert(routines)
    .values({
      name: String(body.name || "Untitled routine"),
      description: body.description ? String(body.description) : null,
      steps,
      isSystem: false,
    })
    .returning();
  return Response.json(row, { status: 201 });
}


