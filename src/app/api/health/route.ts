import { dbStatus, hasDb } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Health no longer depends on a SQL database: Cadence runs on your Google Sheet.
 * The db field is informational only (an optional cache).
 */
export async function GET() {
  const sql = hasDb() ? await dbStatus() : { ok: false, reason: "no-database" };
  return Response.json({
    ok: true,
    storage: "google-sheets",
    cache: sql.ok ? "database" : "browser-only",
    note: sql.ok ? "optional sql cache reachable" : "no sql database configured — sheet storage is used",
  });
}
