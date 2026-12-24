import type { Routine, Session, Task } from "./types";
import { KIND_META } from "./types";
import { dateKey } from "./utils";

/* ------------------------------ low level call ----------------------------- */

export type SheetResponse = {
  ok: boolean;
  action?: string;
  at?: string;
  error?: string;
  spreadsheet?: string;
  tabs?: string[];
  sessions?: number | Row[];
  tasks?: number | Row[];
  routines?: number | Row[];
  settings?: number | Row[];
  wiped?: { sessions: number; tasks: number; routines: number; settings?: number };
  via?: string;
};

export type Row = Record<string, string | number | boolean>;

export function isSheetUrl(url: string) {
  const u = url.trim();
  if (!/^https?:\/\//i.test(u)) return false;
  return /script\.google\.com\/macros\/s\/.+\/exec/i.test(u) || /^https?:\/\//i.test(u);
}

const EXEC_RE = /^https:\/\/script\.google\.com\/(u\/\d+\/)?macros\/s\/[A-Za-z0-9_-]+\/(exec|dev)$/i;

export function sheetUrlProblem(url: string): string | null {
  const u = (url || "").trim();
  if (!u) return "Add the web app URL first — it ends in /exec.";
  if (!/^https:\/\//i.test(u)) return "The URL must start with https://";
  if (!/script\.google\.com/i.test(u)) return "That is not a Google Apps Script URL (script.google.com).";
  if (!/(exec|dev)$/i.test(u)) {
    return u.replace(/\/+$/, "").endsWith("/edit")
      ? "That is the editor link. Use Deploy → Manage deployments → copy the Web app URL (ends in /exec)."
      : "The URL must end in /exec — copy it from Deploy → Manage deployments.";
  }
  if (!EXEC_RE.test(u)) return "That /exec URL looks incomplete or has extra characters.";
  return null;
}

function friendlyHtml(text: string) {
  if (/accounts\.google\.com|Sign in - Google Accounts/i.test(text)) {
    return "Google asked for a sign-in, so the deployment is private. Re-deploy with “Who has access: Anyone”.";
  }
  if (/<html/i.test(text)) {
    return "The script answered with a web page instead of JSON. Check the URL ends in /exec and that the deployment is the latest version.";
  }
  return "The script answered with something that is not JSON.";
}

/**
 * Direct browser → Apps Script call, with an automatic server relay fallback.
 * `text/plain` is deliberate: Apps Script cannot answer a CORS pre-flight.
 */
async function call(url: string, secret: string, payload: Record<string, unknown>): Promise<SheetResponse> {
  const problem = sheetUrlProblem(url);
  if (problem) throw new Error(problem);
  const target = url.trim();
  const body = JSON.stringify({ secret, ...payload });

  const parse = async (res: Response): Promise<SheetResponse | null> => {
    const text = await res.text();
    try {
      return JSON.parse(text) as SheetResponse;
    } catch {
      throw new Error(friendlyHtml(text));
    }
  };

  try {
    const res = await fetch(target, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body,
      redirect: "follow",
    });
    const out = await parse(res);
    if (out) return out;
  } catch (err) {
    // only a transport failure falls through to the relay; script errors surface as messages
    const message = err instanceof Error ? err.message : "";
    if (message && !/failed to fetch|networkerror|load failed/i.test(message)) throw err;
  }

  try {
    const relay = await fetch("/api/sheets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: target, secret, ...payload }),
    });
    const out = (await relay.json()) as SheetResponse;
    if (out?.ok) return { ...out, via: "relay" };
    throw new Error(out?.error || "Neither the browser nor the server could reach your sheet.");
  } catch (e) {
    if (e instanceof Error && e.message && !/json|unexpected/i.test(e.message)) throw e;
    throw new Error(
      "Could not reach Google from this device or from the server. Check your connection, then press Test connection again.",
    );
  }
}

/* -------------------------------- mapping --------------------------------- */

export function sessionRow(
  s: Session | (Omit<Session, "id" | "createdAt"> & { id?: number }),
  taskNames: Map<number, string>,
  routineNames: Map<number, string>,
): Row {
  const st = new Date(s.startedAt);
  const en = s.endedAt ? new Date(s.endedAt) : null;
  return {
    syncId: s.remoteId || `cadence-${s.id ?? st.getTime()}-${st.toISOString().slice(0, 10)}`,
    date: dateKey(st),
    startTime: st.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    endTime: en ? en.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
    kind: s.kind,
    interval: KIND_META[s.kind].name,
    label: s.label,
    task: s.taskId ? taskNames.get(s.taskId) ?? "" : "",
    routine: s.routineId ? routineNames.get(s.routineId) ?? "" : "",
    minutes: +(s.actualSeconds / 60).toFixed(2),
    plannedMinutes: +(s.plannedSeconds / 60).toFixed(2),
    completed: s.completed ? "yes" : "no",
    verdict: s.quality ?? "unjudged",
    tag: s.tag ?? "",
    driftTaps: s.distractions ?? 0,
    note: s.note ?? "",
    source: s.source ?? "timer",
    pushedAt: new Date().toISOString(),
  };
}

export function taskRow(t: Task): Row {
  return {
    syncId: `task-${t.id}`,
    name: t.name,
    category: t.category,
    color: t.color,
    estimateMinutes: t.estimateMinutes,
    status: t.status,
    notes: t.notes ?? "",
    createdAt: t.createdAt,
  };
}

/** your whole profile as one JSON row, so settings survive a new device */
export function settingsRow(settings: Record<string, unknown>, owner: string): Row {
  return {
    syncId: `settings-${owner || "default"}`,
    owner: owner || "default",
    json: JSON.stringify(settings),
    updatedAt: new Date().toISOString(),
  };
}

export function parseSettingsRow(row: Row | undefined): Record<string, unknown> | null {
  if (!row) return null;
  try {
    const parsed = JSON.parse(String(row.json || "{}"));
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function routineRow(r: Routine): Row {
  return {
    syncId: `routine-${r.id}`,
    name: r.name,
    description: r.description ?? "",
    steps: JSON.stringify(r.steps ?? []),
    isSystem: r.isSystem ? "yes" : "no",
    createdAt: r.createdAt,
  };
}

function bool(v: unknown) {
  return !(v === false || v === "no" || v === "false" || v === "" || v == null);
}

/** sheet row -> the payload shape Cadence's bulk import endpoint expects */
export function rowToSession(
  row: Row,
  taskByName: Map<string, number>,
  routineByName: Map<string, number>,
) {
  const date = String(row.date || "").trim();
  const start = String(row.startTime || "00:00").trim();
  const minutes = Number(row.minutes || 0);
  const planned = Number(row.plannedMinutes || minutes);
  const startedAt = new Date(`${date || dateKey(new Date())}T${pad(start)}:00`);
  if (Number.isNaN(startedAt.getTime())) return null;
  const endedAt = new Date(startedAt.getTime() + Math.max(1, minutes) * 60000);
  const kind = (["focus", "short", "long", "free"] as const).includes(row.kind as never)
    ? (row.kind as Session["kind"])
    : String(row.interval || "").toLowerCase().includes("break")
      ? "short"
      : "focus";
  const qualityRaw = String(row.verdict || "").trim();
  const taskName = String(row.task || "").trim();
  const routineName = String(row.routine || "").trim();
  return {
    kind,
    label: String(row.label || row.interval || "Sheet entry"),
    taskId: taskName ? taskByName.get(taskName.toLowerCase()) ?? null : null,
    routineId: routineName ? routineByName.get(routineName.toLowerCase()) ?? null : null,
    startedAt: startedAt.toISOString(),
    endedAt: endedAt.toISOString(),
    plannedSeconds: Math.round((planned || minutes) * 60),
    actualSeconds: Math.round(minutes * 60),
    completed: bool(row.completed),
    quality:
      qualityRaw === "wasted" || qualityRaw === "restored" || qualityRaw === "neutral"
        ? (qualityRaw as Session["quality"])
        : null,
    tag: String(row.tag || "") || null,
    distractions: Number(row.driftTaps || 0),
    note: String(row.note || "") || null,
    source: "manual",
    remoteId: String(row.syncId || "") || null,
  };
}

function pad(hhmm: string) {
  const [h, m] = hhmm.split(":");
  return `${String(h).padStart(2, "0")}:${String(m ?? "0").padStart(2, "0")}`;
}

/* -------------------------------- public API ------------------------------- */

export const sheets = {
  ping: (url: string, secret: string) => call(url, secret, { action: "ping" }),
  push: (
    url: string,
    secret: string,
    data: { sessions: Row[]; tasks: Row[]; routines: Row[]; settings?: Row[] },
  ) => call(url, secret, { action: "push", ...data }),
  append: (url: string, secret: string, session: Row) =>
    call(url, secret, { action: "append", sessions: [session] }),
  pull: (url: string, secret: string) => call(url, secret, { action: "pull" }),
  wipe: (url: string, secret: string) => call(url, secret, { action: "wipe" }),
};

/* ------------------------- offline queue (localStorage) --------------------- */

const QUEUE_KEY = "cadence.sheet.queue.v1";

export function queued(): Row[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]") as Row[];
  } catch {
    return [];
  }
}

export function enqueue(row: Row) {
  const q = queued().filter((r) => r.syncId !== row.syncId);
  q.push(row);
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-400)));
  } catch {
    /* storage full */
  }
  return q.length;
}

export function clearQueue() {
  localStorage.removeItem(QUEUE_KEY);
}

export async function flushQueue(url: string, secret: string) {
  const rows = queued();
  if (!rows.length) return 0;
  const res = await call(url, secret, { action: "push", sessions: rows, tasks: [], routines: [] });
  if (!res.ok) throw new Error(res.error || "Flush failed");
  clearQueue();
  return rows.length;
}
