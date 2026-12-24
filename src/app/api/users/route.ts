import { db } from "@/db";
import { settings as settingsRows, users } from "@/db/schema";
import { hashPassword, normalizeUsername, passwordIssues, readSessionToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function admin() {
  const jar = await cookies();
  const me = readSessionToken(jar.get(COOKIE)?.value);
  return me && me.role === "admin" ? me : null;
}

const publicRow = (u: typeof users.$inferSelect) => ({
  id: u.id,
  username: u.username,
  name: u.name,
  role: u.role,
  active: u.active,
  createdAt: u.createdAt,
  lastSeen: u.lastSeen,
});

export async function GET() {
  if (!(await admin())) return Response.json({ error: "Admin access required." }, { status: 403 });
  try {
    const rows = await db.select().from(users).orderBy(asc(users.id));
    return Response.json(rows.map(publicRow));
  } catch {
    return Response.json({ error: "Accounts are not available on this deployment." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const me = await admin();
  if (!me) return Response.json({ error: "Admin access required." }, { status: 403 });
  const body = await request.json().catch(() => ({} as Record<string, string>));
  const action = String(body.action || "create");
  const username = normalizeUsername(body.username || "");

  if (action === "create") {
    if (!username) return Response.json({ error: "Pick a username." }, { status: 400 });
    const bad = passwordIssues(body.password || "");
    if (bad.length) return Response.json({ error: `Password needs ${bad.join(", ")}.` }, { status: 400 });
    const { salt, passHash } = await hashPassword(body.password);
    try {
      const [row] = await db
        .insert(users)
        .values({
          username,
          name: String(body.name || "").trim() || username,
          salt,
          passHash,
          role: body.role === "admin" ? "admin" : "member",
          active: true,
        })
        .returning();
      return Response.json(publicRow(row), { status: 201 });
    } catch {
      return Response.json({ error: "That username already exists." }, { status: 409 });
    }
  }

  if (action === "update") {
    const id = Number(body.id);
    const patch: Record<string, unknown> = {};
    if (body.name != null) patch.name = String(body.name);
    if (body.role != null) patch.role = body.role === "admin" ? "admin" : "member";
    if (body.active != null) patch.active = Boolean(body.active);
    if (body.password) {
      const bad = passwordIssues(body.password);
      if (bad.length) return Response.json({ error: `Password needs ${bad.join(", ")}.` }, { status: 400 });
      const { salt, passHash } = await hashPassword(body.password);
      patch.salt = salt;
      patch.passHash = passHash;
    }
    const [row] = await db.update(users).set(patch).where(eq(users.id, id)).returning();
    if (!row) return Response.json({ error: "No such user." }, { status: 404 });
    return Response.json(publicRow(row));
  }

  if (action === "remove") {
    const id = Number(body.id);
    if (id === me.id) return Response.json({ error: "You cannot delete the account you are using." }, { status: 400 });
    const [row] = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
    if (!row) return Response.json({ error: "No such user." }, { status: 404 });
    await db.delete(settingsRows).where(eq(settingsRows.key, `app:${id}`));
    return Response.json({ ok: true });
  }

  return Response.json({ error: `Unknown action ${action}` }, { status: 400 });
}
