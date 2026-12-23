import { db } from "@/db";
import { routines, sessions, tasks } from "@/db/schema";
import type { Quality, StepKind } from "@/lib/types";
import { count, lt } from "drizzle-orm";

export const dynamic = "force-dynamic";

const SAMPLE_TASKS = [
  { name: "Rewrite the onboarding flow", category: "deep_work", color: "#e6a244", estimateMinutes: 480 },
  { name: "Thesis: chapter three draft", category: "learning", color: "#7f8ac4", estimateMinutes: 600 },
  { name: "Inbox + invoices sweep", category: "admin", color: "#9a9187", estimateMinutes: 90 },
  { name: "Support tickets backlog", category: "support", color: "#7d9b6a", estimateMinutes: 150 },
];

const WASTE = ["Doomscroll", "Random browsing", "News", "Long chat", "Context switching", "Video / streaming"];
const FOCUS_LABELS = ["Deep work", "Writing", "Reading", "Practice", "Build", "Review"];
const BREAK_LABELS = ["Stretch", "Walk", "Water", "Coffee", "Fresh air", "Phone call"];

function rnd(n: number) {
  return Math.floor(Math.random() * n);
}
function pick<T>(arr: T[]): T {
  return arr[rnd(arr.length)];
}

type Row = {
  kind: StepKind;
  label: string;
  taskId: number | null;
  routineId: number | null;
  startedAt: Date;
  endedAt: Date;
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
  quality: Quality;
  tag: string | null;
  distractions: number;
  note: string | null;
  source: string;
};

/** backfill a believable three weeks so the calendar, ledger and insights have a story */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { days?: number; replace?: boolean };
  const days = Math.min(60, Math.max(3, body.days ?? 21));

  if (body.replace) await db.delete(sessions);

  let taskRows = await db.select().from(tasks);
  if (taskRows.length === 0) {
    taskRows = await db
      .insert(tasks)
      .values(SAMPLE_TASKS.map((t) => ({ ...t, status: "active" as const })))
      .returning();
  }
  const existing = await db.select({ value: count() }).from(sessions);
  if (Number(existing[0]?.value ?? 0) > 400) {
    return Response.json({ ok: false, reason: "ledger already has plenty of entries" });
  }
  const routineIds = (await db.select({ id: routines.id }).from(routines)).map((r) => r.id);

  const now = new Date();
  const rows: Row[] = [];

  for (let d = 0; d < days; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d);
    const dow = day.getDay();
    if (dow === 0 && Math.random() < 0.75) continue;
    const workDay = dow >= 1 && dow <= 5;
    const blocks = workDay ? 5 + rnd(4) : 2 + rnd(2);
    const task = pick(taskRows);
    let hour = workDay ? 8 + rnd(2) : 10 + rnd(4);
    let minute = rnd(2) < 1 ? 15 : 40;

    for (let b = 0; b < blocks; b++) {
      const planned = pick([15, 25, 25, 30, 45, 52]);
      const dropped = Math.random() < 0.14;
      const actual = dropped ? Math.max(4, Math.round(planned * (0.25 + Math.random() * 0.4))) : planned;
      const start = new Date(day);
      start.setHours(hour, minute, rnd(50), 0);
      const end = new Date(start.getTime() + actual * 60000);
      if (end.getTime() > now.getTime()) break;
      rows.push({
        kind: "focus",
        label: pick(FOCUS_LABELS),
        taskId: task.id,
        routineId: routineIds.length ? pick(routineIds) : null,
        startedAt: start,
        endedAt: end,
        plannedSeconds: planned * 60,
        actualSeconds: actual * 60,
        completed: !dropped,
        quality: null,
        tag: null,
        distractions: rnd(3),
        note: dropped ? "lost the thread" : null,
        source: "timer",
      });

      const isLong = b === blocks - 1;
      const gapLen = isLong ? 18 + rnd(15) : 4 + rnd(4);
      const wasted = Math.random() < (isLong ? 0.3 : 0.45);
      const quality: Quality = wasted ? "wasted" : Math.random() < 0.55 ? "restored" : "neutral";
      const gStart = new Date(end.getTime() + (2 + rnd(3)) * 60000);
      const gEnd = new Date(gStart.getTime() + gapLen * 60000);
      if (gEnd.getTime() <= now.getTime()) {
        rows.push({
          kind: isLong ? "long" : "short",
          label: pick(BREAK_LABELS),
          taskId: null,
          routineId: routineIds.length ? pick(routineIds) : null,
          startedAt: gStart,
          endedAt: gEnd,
          plannedSeconds: gapLen * 60,
          actualSeconds: gapLen * 60,
          completed: true,
          quality,
          tag: wasted ? pick(WASTE) : null,
          distractions: 0,
          note: null,
          source: "timer",
        });
      }

      hour = gEnd.getHours();
      minute = gEnd.getMinutes() + 20;
      if (minute >= 60) {
        minute -= 60;
        hour += 1;
      }
      if (hour >= 19 && Math.random() < 0.65) break;
    }
  }

  if (rows.length) await db.insert(sessions).values(rows);
  const remaining = await db.select({ value: count() }).from(sessions).where(lt(sessions.startedAt, new Date()));

  return Response.json({ ok: true, inserted: rows.length, total: Number(remaining[0]?.value ?? 0) });
}
