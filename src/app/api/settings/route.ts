import { db } from "@/db";
import { settings } from "@/db/schema";
import type { Settings } from "@/lib/types";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export const DEFAULTS: Settings = {
  autoStartBreaks: true,
  autoStartFocus: false,
  sound: true,
  volume: 0.6,
  toneFocus: "classic-bell",
  toneBreak: "subway",
  toneCycle: "arcade",
  toneRandom: false,
  haptics: false,
  notify: false,
  defaultRoutineId: null,
  dailyFocusGoalMin: 240,
  theme: "ember",
  density: "cozy",
  keepAwake: false,
  sheetUrl: "",
  sheetSecret: "",
  sheetAutoPush: false,
  sheetAutoPull: false,
  sheetLastSync: null,
  sheetLastResult: null,
};

export async function GET() {
  const [row] = await db.select().from(settings).where(eq(settings.key, "app"));
  return Response.json({ ...DEFAULTS, ...((row?.value as Partial<Settings>) || {}) });
}

export async function PUT(request: Request) {
  const body = (await request.json()) as Settings;
  const value = { ...DEFAULTS, ...body };
  const [row] = await db
    .insert(settings)
    .values({ key: "app", value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .returning();
  return Response.json({ ...DEFAULTS, ...((row?.value as Partial<Settings>) || {}) });
}
