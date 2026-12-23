import { db } from "@/db";
import { tasks } from "@/db/schema";
import type { TaskCategory } from "@/lib/types";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

const COLORS = ["#e6a244", "#4fa39c", "#7f8ac4", "#c9758d", "#7d9b6a", "#b58a6a", "#9a9187"];

export async function GET() {
  const rows = await db.select().from(tasks).orderBy(desc(tasks.status), desc(tasks.id));
  return Response.json(rows);
}

export async function POST(request: Request) {
  const body = await request.json();
  const name = String(body.name || "Untitled task").trim();
  const category = (body.category as TaskCategory) || "deep_work";
  const [row] = await db
    .insert(tasks)
    .values({
      name,
      category,
      color: body.color || COLORS[Math.floor(Math.random() * COLORS.length)],
      estimateMinutes: Number(body.estimateMinutes || 0),
      status: body.status || "active",
      notes: body.notes ? String(body.notes) : null,
    })
    .returning();
  return Response.json(row, { status: 201 });
}
