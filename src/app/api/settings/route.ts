import { db } from "@/db";
import { settings as settingsRows, users } from "@/db/schema";
import type { Settings } from "@/lib/types";
import { COOKIE, readSessionToken } from "@/lib/auth";
import { cookies } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";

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
  syncSeconds: 2,
  sheetUrl: "",
  sheetSecret: "",
  sheetAutoPush: true,
  sheetAutoPull: true,
  sheetLastSync: null,
  sheetLastResult: null,
};

/** each signed-in user owns their own settings row; anonymous visitors get the shared row */
async function userId() {
  try {
    const jar = await cookies();
    const me = readSessionToken(jar.get(COOKIE)?.value);
    return me?.id ?? null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const id = await userId();
    const key = id ? `app:${id}` : "app";
    const [row] = await db.select().from(settingsRows).where(eq(settingsRows.key, key));
    void and;
    void isNull;
    void users;
    return Response.json({ ...DEFAULTS, ...((row?.value as Partial<Settings>) || {}) });
  } catch {
    // no server store configured: the browser copy is authoritative
    return Response.json(DEFAULTS);
  }
}

export async function PUT(request: Request) {
  const id = await userId();
  const key = id ? `app:${id}` : "app";
  const body = (await request.json()) as Settings;
  const value = { ...DEFAULTS, ...body };
  try {
    const [row] = await db
      .insert(settingsRows)
      .values({ key, value })
      .onConflictDoUpdate({ target: settingsRows.key, set: { value } })
      .returning();
    return Response.json({ ...DEFAULTS, ...((row?.value as Partial<Settings>) || {}) });
  } catch {
    return Response.json(value);
  }
}
