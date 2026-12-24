import { createHmac, randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

const scryptAsync = promisify(scrypt) as (
  password: Buffer,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export const COOKIE = "cadence_session";
export const SESSION_HOURS = 24 * 30;

const SECRET = process.env.APP_SECRET || "cadence-dev-secret-change-me";

export type SessionUser = {
  id: number;
  username: string;
  name: string | null;
  role: "admin" | "member";
};

export type StoredUser = SessionUser & {
  salt: string;
  passHash: string;
  active: boolean;
  createdAt: string;
  lastSeen: string | null;
};

export async function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const derived = await scryptAsync(Buffer.from(password, "utf8"), Buffer.from(salt, "hex"), 64);
  return { salt, passHash: Buffer.from(derived).toString("hex") };
}

export async function verifyPassword(password: string, salt: string, passHash: string) {
  try {
    const { passHash: check } = await hashPassword(password, salt);
    const a = Buffer.from(check, "hex");
    const b = Buffer.from(passHash, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function sign(payload: string) {
  return createHmac("sha256", SECRET).update(payload).digest("base64url");
}

export function createSessionToken(user: SessionUser) {
  const body = Buffer.from(
    JSON.stringify({ ...user, exp: Date.now() + SESSION_HOURS * 3600_000 }),
    "utf8",
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readSessionToken(token?: string | null): SessionUser | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  if (sign(body) !== mac) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionUser & {
      exp: number;
    };
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return { id: parsed.id, username: parsed.username, name: parsed.name, role: parsed.role };
  } catch {
    return null;
  }
}

export function cookieOptions() {
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}${
    process.env.NODE_ENV === "production" ? "; Secure" : ""
  }`;
}

export const sessionCookie = (token: string) => ({
  name: COOKIE,
  value: token,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_HOURS * 3600,
});

export async function currentUserFromRequest(req: NextRequest | Request): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value || req.headers?.get?.("x-cadence-token") || null;
  return readSessionToken(token);
}

export function normalizeUsername(v: string) {
  return String(v || "").trim().toLowerCase();
}

export function passwordIssues(pw: string) {
  const out: string[] = [];
  if (pw.length < 8) out.push("at least 8 characters");
  if (!/[a-z]/.test(pw)) out.push("a lowercase letter");
  if (!/[A-Z0-9]/.test(pw)) out.push("an uppercase letter or a number");
  return out;
}
