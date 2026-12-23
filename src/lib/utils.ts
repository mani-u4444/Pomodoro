import { KIND_META, type Routine, type RoutineStep, type Segment, type Session, type StepKind } from "./types";

export function expandRoutine(steps: RoutineStep[]): Segment[] {
  const out: Segment[] = [];
  steps.forEach((s, stepIndex) => {
    const rep = Math.max(1, Math.min(24, Math.round(s.repeat || 1)));
    for (let i = 0; i < rep; i++) {
      out.push({
        kind: s.kind,
        label: s.label || KIND_META[s.kind].name,
        minutes: Math.max(1, Math.round(s.minutes || 1)),
        stepIndex,
        index: out.length,
      });
    }
  });
  return out;
}

export function routineTotals(steps: RoutineStep[]) {
  const segs = expandRoutine(steps);
  const focusMin = segs.filter((s) => s.kind === "focus").reduce((a, s) => a + s.minutes, 0);
  const breakMin = segs.filter((s) => s.kind !== "focus").reduce((a, s) => a + s.minutes, 0);
  const totalMin = focusMin + breakMin;
  return {
    segs,
    focusMin,
    breakMin,
    totalMin,
    focusCount: segs.filter((s) => s.kind === "focus").length,
    breakCount: segs.filter((s) => s.kind !== "focus").length,
    ratio: totalMin ? focusMin / totalMin : 0,
  };
}

export function clockFromMs(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function fmtMin(min: number, compact = false) {
  const m = Math.round(min);
  if (m === 0) return compact ? "0m" : "0 min";
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  if (r === 0) return `${h}h`;
  return `${h}h ${r}m`;
}

export function fmtHours(min: number) {
  return (min / 60).toFixed(min / 60 >= 10 ? 1 : 2);
}

export function dateKey(input: Date | string) {
  const d = typeof input === "string" ? new Date(input) : input;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export function keyToDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function humanDay(key: string) {
  const d = keyToDate(key);
  const today = dateKey(new Date());
  const yest = dateKey(new Date(Date.now() - 86400000));
  if (key === today) return "Today";
  if (key === yest) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

export function startOfDay(d: Date) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

export function addDays(d: Date, n: number) {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

/** 6x7 grid of date keys for a month, week starts Monday */
export function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = addDays(startOfDay(first), -offset);
  const cells: { key: string; inMonth: boolean; date: Date }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    cells.push({ key: dateKey(d), inMonth: d.getMonth() === month, date: d });
  }
  return cells;
}

export type DayAgg = {
  focus: number;
  brk: number;
  waste: number;
  free: number;
  leak: number;
  sessions: number;
  completed: number;
  distractions: number;
  firstStart: number | null;
  lastEnd: number | null;
  entries: Session[];
};

export function emptyAgg(): DayAgg {
  return {
    focus: 0,
    brk: 0,
    waste: 0,
    free: 0,
    leak: 0,
    sessions: 0,
    completed: 0,
    distractions: 0,
    firstStart: null,
    lastEnd: null,
    entries: [],
  };
}

export function sessionMinutes(s: Session) {
  return s.actualSeconds / 60;
}

export function isWaste(s: Session) {
  return s.kind !== "focus" && s.quality === "wasted";
}

export function accumulate(list: Session[], into: DayAgg) {
  for (const s of list) {
    const min = sessionMinutes(s);
    into.sessions += 1;
    if (s.completed) into.completed += 1;
    into.distractions += s.distractions || 0;
    if (s.kind === "focus") {
      into.focus += min;
      if (!s.completed) into.leak += Math.max(0, (s.plannedSeconds - s.actualSeconds) / 60);
    } else if (isWaste(s)) {
      into.waste += min;
      into.brk += min;
    } else {
      into.brk += min;
      if (s.kind === "free") into.free += min;
    }
    const st = new Date(s.startedAt).getTime();
    const en = s.endedAt ? new Date(s.endedAt).getTime() : st;
    if (into.firstStart === null || st < into.firstStart) into.firstStart = st;
    if (into.lastEnd === null || en > into.lastEnd) into.lastEnd = en;
  }
  into.entries = list;
  return into;
}

export function groupByDay(list: Session[]) {
  const map = new Map<string, Session[]>();
  for (const s of list) {
    const k = dateKey(s.startedAt);
    const arr = map.get(k);
    if (arr) arr.push(s);
    else map.set(k, [s]);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());
  }
  return map;
}

export function dayAggregates(list: Session[]) {
  const grouped = groupByDay(list);
  const out = new Map<string, DayAgg>();
  for (const [k, arr] of grouped) out.set(k, accumulate(arr, emptyAgg()));
  return out;
}

export function streaks(agg: Map<string, DayAgg>, minFocusMin = 25) {
  const good = [...agg.entries()]
    .filter(([, v]) => v.focus >= minFocusMin)
    .map(([k]) => k)
    .sort();
  if (!good.length) return { current: 0, best: 0 };
  const set = new Set(good);
  let best = 1;
  let run = 1;
  for (let i = 1; i < good.length; i++) {
    const prev = keyToDate(good[i - 1]);
    const cur = keyToDate(good[i]);
    const diff = Math.round((cur.getTime() - prev.getTime()) / 86400000);
    run = diff === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  let current = 0;
  let cursor = new Date();
  if (!set.has(dateKey(cursor))) cursor = addDays(cursor, -1);
  while (set.has(dateKey(cursor))) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return { current, best };
}

export function uid() {
  return Math.random().toString(36).slice(2, 9);
}

export function stepsFromRoutine(r: Routine | undefined): RoutineStep[] {
  return r && Array.isArray(r.steps) ? r.steps : [];
}

export function kindLabel(kind: StepKind, label?: string) {
  return label && label.trim() ? label : KIND_META[kind].name;
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function toCsv(rows: Session[], taskNames: Map<number, string>) {
  const head = [
    "date",
    "start",
    "end",
    "kind",
    "label",
    "task",
    "minutes",
    "planned_minutes",
    "completed",
    "quality",
    "tag",
    "distractions",
    "note",
  ];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((s) => {
    const st = new Date(s.startedAt);
    const en = s.endedAt ? new Date(s.endedAt) : null;
    return [
      dateKey(st),
      st.toLocaleTimeString(),
      en ? en.toLocaleTimeString() : "",
      s.kind,
      s.label,
      s.taskId ? taskNames.get(s.taskId) ?? "" : "",
      (s.actualSeconds / 60).toFixed(1),
      (s.plannedSeconds / 60).toFixed(1),
      s.completed ? "yes" : "no",
      s.quality ?? "",
      s.tag ?? "",
      s.distractions,
      s.note ?? "",
    ]
      .map(esc)
      .join(",");
  });
  return [head.join(","), ...lines].join("\n");
}
