import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * Cadence treats your Google Sheet as the data store. A SQL database is only an
 * optional cache: when DATABASE_URL is absent nothing here throws, and the app
 * simply keeps working straight against the sheet.
 */
const databaseUrl = process.env.DATABASE_URL;

const globalForDb = globalThis as typeof globalThis & { __arenaDbPool?: Pool };

export const pool = databaseUrl
  ? globalForDb.__arenaDbPool ?? new Pool({ connectionString: databaseUrl })
  : null;

if (pool && process.env.NODE_ENV !== "production") globalForDb.__arenaDbPool = pool;

export const hasDb = () => !!pool;

export const db = drizzle(
  // a throw-away pool keeps the drizzle type signature stable when no database is configured
  pool ?? new Pool({ connectionString: "postgresql://localhost:5432/none", max: 0, allowExitOnIdle: true }),
);

export async function dbStatus() {
  if (!pool) return { ok: false, reason: "no-database" };
  try {
    await pool.query("select 1");
    return { ok: true, reason: "ready" };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "unreachable" };
  }
}
