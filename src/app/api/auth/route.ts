import { db, hasDb } from "@/db";
import { users } from "@/db/schema";
import {
  cookieOptions,
  createSessionToken,
  hashPassword,
  normalizeUsername,
  passwordIssues,
  readSessionToken,
  sessionCookie,
  verifyPassword,
  COOKIE,
} from "@/lib/auth";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** first run creates this so you can log in immediately, then add your own users */
export const DEMO = { username: "cadence", password: "cadence123", name: "Cadence Admin" };

/** accounts are optional: with no SQL cache configured the app still runs on your sheet */
async function ensureSeedUser() {
  if (!hasDb()) return false;
  try {
    const rows = await db.select({ id: users.id }).from(users).limit(1);
    if (rows.length) return true;
    const { salt, passHash } = await hashPassword(DEMO.password);
    await db.insert(users).values({
      username: DEMO.username,
      name: DEMO.name,
      salt,
      passHash,
      role: "admin",
      active: true,
    });
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  const authAvailable = await ensureSeedUser();
  const jar = await cookies();
  const user = readSessionToken(jar.get(COOKIE)?.value);
  return Response.json({ user, demo: DEMO, authAvailable });
}

export async function POST(request: Request) {
  const authAvailable = await ensureSeedUser();
  if (!authAvailable) {
    return Response.json(
      { error: "Accounts need the app's own data store. Pick a local profile instead — your hours still live in the sheet.", authAvailable: false },
      { status: 503 },
    );
  }
  const body = await request.json().catch(() => ({} as Record<string, string>));
  const action = String(body.action || "");
  const username = normalizeUsername(body.username || "");
  const jar = await cookies();
  const existing = readSessionToken(jar.get(COOKIE)?.value);

  if (action === "logout") {
    return Response.json({ ok: true }, { headers: { "set-cookie": `${COOKIE}=; Path=/; Max-Age=0` } });
  }

  if (action === "me") {
    return Response.json({ user: existing, demo: DEMO });
  }

  if (!username || !body.password) {
    return Response.json({ error: "Username and password are required." }, { status: 400 });
  }

  const [row] = await db.select().from(users).where(eq(users.username, username)).limit(1);

  if (action === "signup") {
    if (row) return Response.json({ error: "That username already exists." }, { status: 409 });
    const bad = passwordIssues(body.password);
    if (bad.length) return Response.json({ error: `Password needs ${bad.join(", ")}.` }, { status: 400 });
    const name = String(body.name || "").trim() || username;
    const { salt, passHash } = await hashPassword(body.password);
    const [created] = await db
      .insert(users)
      .values({ username, name, salt, passHash, role: "member", active: true })
      .returning();
    const token = createSessionToken({
      id: created.id,
      username: created.username,
      name: created.name,
      role: created.role as "admin" | "member",
    });
    return Response.json(
      { user: { id: created.id, username, name, role: created.role } },
      { headers: { "set-cookie": `${sessionCookie(token).name}=${token}; ${cookieOptions()}` } },
    );
  }

  if (action === "login") {
    if (!row || row.active !== true) {
      return Response.json({ error: "Unknown user or the account is disabled." }, { status: 401 });
    }
    const ok = await verifyPassword(body.password, row.salt, row.passHash);
    if (!ok) return Response.json({ error: "Wrong password." }, { status: 401 });
    const token = createSessionToken({
      id: row.id,
      username: row.username,
      name: row.name,
      role: row.role as "admin" | "member",
    });
    await db.update(users).set({ lastSeen: new Date() }).where(eq(users.id, row.id));
    return Response.json(
      {
        user: { id: row.id, username: row.username, name: row.name, role: row.role },
        demo: DEMO,
      },
      { headers: { "set-cookie": `${sessionCookie(token).name}=${token}; ${cookieOptions()}` } },
    );
  }

  return Response.json({ error: `Unknown action ${action}` }, { status: 400 });
}
