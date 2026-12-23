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
  wiped?: { sessions: number; tasks: number; routines: number };
};

export type Row = Record<string, string | number | boolean>;

export function isSheetUrl(url: string) {
  const u = url.trim();
  if (!/^https?:\/\//i.test(u)) return false;
  return /script\.google\.com\/macros\/s\/.+\/exec/i.test(u) || /^https?:\/\//i.test(u);
}

async function call(url: string, secret: string, payload: Record<string, unknown>): Promise<SheetResponse> {
  const target = url.trim();
  if (!target) throw new Error("Add your Apps Script /exec URL first.");
  let res: Response;
  try {
    // text/plain keeps the request simple (no CORS preflight) — Apps Script cannot answer OPTIONS
    res = await fetch(target, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret, ...payload }),
      redirect: "follow",
    });
  } catch {
    throw new Error("Could not reach the Apps Script endpoint — check the URL and your connection.");
  }
  const text = await res.text();
  try {
    return JSON.parse(text) as SheetResponse;
  } catch {
    throw new Error(
      "Apps Script replied with HTML instead of JSON. Check the URL ends in /exec and the deployment allows access.",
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
    data: { sessions: Row[]; tasks: Row[]; routines: Row[] },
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
