"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Console from "./Console";
import RoutineLab from "./RoutineLab";
import TasksBoard from "./TasksBoard";
import Ledger from "./Ledger";
import CalendarMap from "./CalendarMap";
import Insights from "./Insights";
import HelpGuide, { GLOSSARY } from "./HelpGuide";
import SheetsPanel from "./SheetsPanel";
import ToneStudio from "./ToneStudio";
import AppearancePanel from "./AppearancePanel";
import { AuthGate, SyncPill, UsersPanel, useSheetSync, type Me } from "./Account";
import { enqueue, isSheetUrl, rowToSession, sessionRow, sheets, type Row } from "@/lib/gsync";
import { cacheData, loadPrefs, readCachedData, savePrefs } from "@/lib/prefs";
import { Btn, Chip, Field, Kbd, Modal, Panel, Reveal, Skeleton, SrOnly, Toggle, cx } from "./ui";
import {
  IconCalendar,
  IconChart,
  IconLayers,
  IconLedger,
  IconMark,
  IconPause,
  IconPlay,
  IconSettings,
  IconSkip,
  IconTask,
  IconWave,
} from "./icons";
import { api } from "@/lib/api";
import { askNotifyPermission, notify, playAlert } from "@/lib/sfx";
import { toneById } from "@/lib/tones";
import { THEMES, applyTheme, themeById } from "@/lib/themes";
import { mobileAlert, requestWakeLock, releaseWakeLock } from "@/lib/mobile";
import { useStopwatch, useTimer, type SegmentEndPayload } from "@/lib/useTimer";
import {
  KIND_META,
  type NewSession,
  type Quality,
  type Routine,
  type RoutineStep,
  type Session,
  type Settings,
  type Task,
} from "@/lib/types";
import { clockFromMs, dateKey, dayAggregates, emptyAgg, fmtMin, type DayAgg } from "@/lib/utils";

const TABS = [
  { id: "console", label: "Console", short: "Run", icon: IconWave, blurb: "run the chain" },
  { id: "routines", label: "Combinations", short: "Chains", icon: IconLayers, blurb: "shape work & breaks" },
  { id: "tasks", label: "Tasks", short: "Tasks", icon: IconTask, blurb: "what the hours are for" },
  { id: "ledger", label: "Ledger", short: "Ledger", icon: IconLedger, blurb: "log by date" },
  { id: "calendar", label: "Calendar", short: "Days", icon: IconCalendar, blurb: "calendar tracking" },
  { id: "insights", label: "Insights", short: "Stats", icon: IconChart, blurb: "work vs waste" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const DEFAULT_SETTINGS: Settings = {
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
  syncSeconds: 2,
  sheetLastSync: null,
  sheetLastResult: null,
};

const GOAL_PRESETS = [120, 180, 240, 360, 480];

function readHash(): TabId | null {
  if (typeof window === "undefined") return null;
  const h = window.location.hash.replace("#", "") as TabId;
  return TABS.some((t) => t.id === h) ? h : null;
}

export default function App() {
  const [tab, setTabState] = useState<TabId>("console");
  const [routineList, setRoutines] = useState<Routine[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [dayKey, setDayKey] = useState(() => dateKey(new Date()));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsView, setSettingsView] = useState<
    "timer" | "appearance" | "sounds" | "sheets" | "people"
  >("timer");
  const [showGuide, setShowGuide] = useState(false);
  const [showStart, setShowStart] = useState(true);
  const [verdictId, setVerdictId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; action?: { label: string; run: () => void } } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const loadedRef = useRef(false);
  const wokeRef = useRef(false);
  const markDirtyRef = useRef<((id: number) => void) | null>(null);
  const tabBtns = useRef<(HTMLButtonElement | null)[]>([]);

  const say = useCallback((msg: string, action?: { label: string; run: () => void }) => {
    setToast({ msg, action });
    window.setTimeout(() => setToast((t) => (t?.msg === msg ? null : t)), 5000);
  }, []);

  const tasksRef = useRef<Task[]>([]);
  const routinesRef = useRef<Routine[]>([]);
  tasksRef.current = tasks;
  routinesRef.current = routineList;

  /** fire-and-forget mirror of one interval into Google Sheets */
  const pushSession = useCallback((s: Session) => {
    const cfg = settingsRef.current;
    if (!cfg.sheetAutoPush || !isSheetUrl(cfg.sheetUrl) || !cfg.sheetUrl) return;
    const row = sessionRow(
      s,
      new Map(tasksRef.current.map((t) => [t.id, t.name])),
      new Map(routinesRef.current.map((r) => [r.id, r.name])),
    );
    void sheets
      .append(cfg.sheetUrl, cfg.sheetSecret, row)
      .then((res) => {
        if (!res.ok) enqueue(row);
      })
      .catch(() => enqueue(row));
  }, []);

  const openSheetsSettings = useCallback(() => {
    setSettingsView("sheets");
    setShowSettings(true);
  }, []);



  /* ---------------- navigation ---------------- */
  const setTab = useCallback((next: string) => {
    const id = (TABS.some((t) => t.id === next) ? next : "console") as TabId;
    setTabState(id);
    try {
      window.history.replaceState(null, "", `#${id}`);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const initial = readHash() ?? (localStorage.getItem("cadence.tab") as TabId | null);
    if (initial && TABS.some((t) => t.id === initial)) setTabState(initial);
    if (localStorage.getItem("cadence.start") === "off") setShowStart(false);
    const onHash = () => {
      const h = readHash();
      if (h) setTabState(h);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    localStorage.setItem("cadence.tab", tab);
  }, [tab]);

  // theme + density are applied pre-paint by an inline script; this keeps them in sync after load
  useEffect(() => {
    applyTheme(settings.theme || "ember", settings.density || "cozy");
  }, [settings.theme, settings.density]);

  // service worker = installable app + lock-screen interval alerts on Android
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const reg = () =>
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    if (document.readyState === "complete") void reg();
    else {
      window.addEventListener("load", reg, { once: true });
      return () => window.removeEventListener("load", reg);
    }
  }, []);



  // 1..6 jump between sections, ? opens the guide — ignored while typing
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "?") {
        e.preventDefault();
        setShowGuide(true);
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= TABS.length) {
        e.preventDefault();
        setTab(TABS[n - 1].id);
        tabBtns.current[n - 1]?.focus();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [setTab]);

  /* ---------------- data ---------------- */
  const pullFromSheet = useCallback(
    async (cfg: Settings) => {
      if (!isSheetUrl(cfg.sheetUrl)) return null;
      const res = await sheets.pull(cfg.sheetUrl, cfg.sheetSecret);
      if (!res.ok) throw new Error(res.error || "the sheet refused the request");
      const taskRows = (res.tasks || []) as Row[];
      const routineRows = (res.routines || []) as Row[];
      const tNames = new Map(taskRows.map((r, i) => [String(r.name || "").toLowerCase(), -(i + 1)]));
      const rNames = new Map(routineRows.map((r, i) => [String(r.name || "").toLowerCase(), -(i + 1)]));
      const tasksLocal: Task[] = taskRows.map((r, i) => ({
        id: -(i + 1),
        name: String(r.name || "task"),
        category: (String(r.category || "deep_work") as Task["category"]) || "deep_work",
        color: String(r.color || "#e6a244"),
        estimateMinutes: Number(r.estimateMinutes || 0),
        status: (String(r.status || "active") as Task["status"]) || "active",
        notes: String(r.notes || "") || null,
        createdAt: String(r.createdAt || new Date().toISOString()),
      }));
      const routineLocal: Routine[] = routineRows.map((r, i) => {
        let steps: Routine["steps"] = [];
        try {
          steps = JSON.parse(String(r.steps || "[]"));
        } catch {
          steps = [];
        }
        return {
          id: -(i + 1),
          name: String(r.name || "combination"),
          description: String(r.description || "") || null,
          steps: Array.isArray(steps) ? steps : [],
          isSystem: String(r.isSystem) === "yes",
          createdAt: String(r.createdAt || new Date().toISOString()),
        };
      });
      const list = ((res.sessions || []) as Row[])
        .map((row, i) => {
          const mapped = rowToSession(row, tNames, rNames);
          if (!mapped) return null;
          return { ...(mapped as unknown as Session), id: -(i + 1) } as Session;
        })
        .filter(Boolean)
        .sort((a, b) => new Date(b!.startedAt).getTime() - new Date(a!.startedAt).getTime()) as Session[];
      setTasks(tasksLocal);
      setRoutines(routineLocal);
      setSessions(list);
      cacheData({ at: Date.now(), data: { tasksLocal, routineLocal, list } });
      return routineLocal;
    },
    [],
  );

  const loadAll = useCallback(async () => {
    const cfgGuess: Settings = { ...DEFAULT_SETTINGS, ...(loadPrefs() ?? {}) };
    try {
      const from = new Date();
      from.setDate(from.getDate() - 180);
      const [r, t, s, cfg] = await Promise.all([
        api.routines.list(),
        api.tasks.list(),
        api.sessions.list(from.toISOString(), new Date(Date.now() + 864e5).toISOString()),
        api.settings.get(),
      ]);
      setRoutines(r);
      setTasks(t);
      setSessions(s);
      setSettings((prev) => ({ ...prev, ...cfg, defaultRoutineId: cfg.defaultRoutineId ?? prev.defaultRoutineId }));
      setError(null);
      void pullFromSheet({ ...cfgGuess, ...cfg });
      return r;
    } catch {
      // no server cache configured: the Google Sheet becomes the whole backend
      try {
        const rows = await pullFromSheet(cfgGuess);
        setError(null);
        return rows ?? [];
      } catch (e) {
        const cached = readCachedData<{ tasksLocal: Task[]; routineLocal: Routine[]; list: Session[] }>();
        if (cached?.data) {
          setTasks(cached.data.tasksLocal);
          setRoutines(cached.data.routineLocal);
          setSessions(cached.data.list);
          setError(null);
          return cached.data.routineLocal;
        }
        setError(e instanceof Error ? e.message : "Could not load your data.");
        return [];
      }
    }
  }, [pullFromSheet]);

  // restore this browser's profile immediately, before any network call
  useEffect(() => {
    const saved = loadPrefs();
    if (saved) setSettings((prev) => ({ ...prev, ...saved }));
  }, []);

  useEffect(() => {
    loadAll()
      .then((r) => {
        if (r.length) setSettings((prev) => ({ ...prev, defaultRoutineId: prev.defaultRoutineId ?? r[0].id }));
      })
      .catch((e: unknown) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [loadAll]);

  /* ---------------- timer ---------------- */
  const onSegmentEnd = useCallback(
    async (p: SegmentEndPayload) => {
      const cfg = settingsRef.current;
      const nextSeg = p.segment;
      try {
        const created = await api.sessions.create({
          kind: nextSeg.kind,
          label: nextSeg.label,
          taskId: p.taskId,
          routineId: p.routineId,
          startedAt: new Date(p.startedAt).toISOString(),
          endedAt: new Date(p.endedAt).toISOString(),
          plannedSeconds: nextSeg.minutes * 60,
          actualSeconds: p.actualSeconds,
          completed: p.completed,
          distractions: p.distractions,
          source: "timer",
        });
        setSessions((prev) => [created, ...prev]);
        pushSession(created);
        if (nextSeg.kind !== "focus" && p.completed) setVerdictId(created.id);
        playAlert(nextSeg.kind === "focus" ? "focus" : "break", cfg);
        const summary = `${KIND_META[nextSeg.kind].name} “${nextSeg.label}” finished — ${fmtMin(p.actualSeconds / 60)} logged.`;
        void mobileAlert(nextSeg.kind === "focus" ? "Focus block done" : "Break over", summary, {
          enabled: cfg.notify,
          haptic: nextSeg.kind === "focus" ? "focusEnd" : "breakEnd",
        });
        say(summary);
      } catch {
        // no server cache reachable: keep the block locally, queue it for the sheet, carry on
        const id = -Date.now();
        const local: Session = {
          id,
          kind: nextSeg.kind,
          label: nextSeg.label,
          taskId: p.taskId,
          routineId: p.routineId,
          startedAt: new Date(p.startedAt).toISOString(),
          endedAt: new Date(p.endedAt).toISOString(),
          plannedSeconds: nextSeg.minutes * 60,
          actualSeconds: p.actualSeconds,
          completed: p.completed,
          quality: null,
          tag: null,
          distractions: p.distractions,
          note: null,
          source: "timer",
          remoteId: `cadence-local-${id}`,
          createdAt: new Date().toISOString(),
        };
        setSessions((prev) => [local, ...prev]);
        if (nextSeg.kind !== "focus" && p.completed) setVerdictId(id);
        markDirtyRef.current?.(id);
        enqueue(
          sessionRow(
            local,
            new Map(tasksRef.current.map((t) => [t.id, t.name])),
            new Map(routinesRef.current.map((r) => [r.id, r.name])),
          ),
        );
        say("Saved on this device — it will reach your sheet on the next sync tick.");
      }
    },
    [say, pushSession],
  );

  const onCycleEnd = useCallback(
    (p: { routineId: number | null; totalMin: number }) => {
      playAlert("cycle", settingsRef.current);
      void mobileAlert("Chain complete", `${fmtMin(p.totalMin)} of intervals finished — see the ledger.`, {
        enabled: settingsRef.current.notify,
        haptic: "cycleEnd",
      });
      void notify;
      say(`Chain complete — ${fmtMin(p.totalMin)} of intervals are in your ledger.`);
    },
    [say],
  );

  const timer = useTimer(settings, onSegmentEnd, onCycleEnd);
  const stopwatch = useStopwatch();

  // keep the screen on while a chain runs, if the user asked for it
  useEffect(() => {
    if (!timer.running) {
      if (wokeRef.current) {
        void releaseWakeLock();
        wokeRef.current = false;
      }
      return;
    }
    if (settingsRef.current.keepAwake && !wokeRef.current) {
      wokeRef.current = true;
      void requestWakeLock().then((ok) => {
        if (!ok) wokeRef.current = false;
      });
    }
  }, [timer.running]);

  const activeRoutine = useMemo(
    () =>
      routineList.find((r) => r.id === timer.state.routineId) ??
      routineList.find((r) => r.id === settings.defaultRoutineId),
    [routineList, timer.state.routineId, settings.defaultRoutineId],
  );

  useEffect(() => {
    if (loadedRef.current) return;
    if (!routineList.length || timer.state.chain.length) return;
    const pick = routineList.find((r) => r.id === settings.defaultRoutineId) ?? routineList[0];
    if (pick) {
      timer.load(pick);
      loadedRef.current = true;
    }
  }, [routineList, timer, settings.defaultRoutineId]);

  const pickRoutine = useCallback(
    (r: Routine) => {
      timer.load(r);
      setSettings((prev) => {
        const next = { ...prev, defaultRoutineId: r.id };
        void api.settings.save(next);
        return next;
      });
      say(`Loaded “${r.name}” into the console.`);
    },
    [timer, say],
  );

  /* ---------------- derived ---------------- */
  const aggs = useMemo(() => dayAggregates(sessions), [sessions]);
  const today: DayAgg = useMemo(() => aggs.get(dateKey(new Date())) ?? emptyAgg(), [aggs]);
  const verdictSession = useMemo(() => sessions.find((s) => s.id === verdictId) ?? null, [sessions, verdictId]);
  const currentSeg = timer.state.chain[timer.state.index];

  /* ---------------- mutations ---------------- */
  const addTask = useCallback(
    async (input: string | Partial<Task>) => {
      const body = typeof input === "string" ? { name: input } : input;
      try {
        const t = await api.tasks.create(body);
        setTasks((prev) => [t, ...prev]);
        if (typeof input === "string") timer.setTask(t.id);
        say(`Task “${t.name}” created and bound to the console.`);
        return t;
      } catch {
        say("Could not create that task.");
      }
    },
    [timer, say],
  );

  const patchTask = useCallback(async (id: number, patch: Partial<Task>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    await api.tasks.update(id, patch).catch(() => undefined);
  }, []);

  const delTask = useCallback(
    async (id: number) => {
      const gone = tasks.find((t) => t.id === id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      await api.tasks.remove(id).catch(() => undefined);
      say(gone ? `Task “${gone.name}” removed — its logged hours stay.` : "Task removed.", {
        label: "Undo",
        run: async () => {
          if (!gone) return;
          const back = await api.tasks.create(gone).catch(() => null);
          if (back) setTasks((prev) => [back, ...prev.filter((t) => t.id !== back.id)]);
        },
      });
    },
    [tasks, say],
  );

  const createRoutine = useCallback(
    async (r: { name: string; description: string; steps: RoutineStep[] }) => {
      const row = await api.routines.create(r);
      setRoutines((prev) => [...prev, row]);
      say(`Saved combination “${row.name}”. Press “Load in console” to run it.`);
    },
    [say],
  );

  const updateRoutine = useCallback(
    async (id: number, r: { name: string; description: string; steps: RoutineStep[] }) => {
      const existing = routineList.find((x) => x.id === id);
      if (existing?.isSystem) {
        const row = await api.routines.create({ ...r, name: `${r.name} (copy)` });
        setRoutines((prev) => [...prev, row]);
        say("Saved as your own copy — the preset stays untouched.");
        return;
      }
      const row = await api.routines.update(id, r);
      setRoutines((prev) => prev.map((x) => (x.id === id ? row : x)));
      if (timer.state.routineId === id) timer.load(row);
      say("Combination updated.");
    },
    [routineList, timer, say],
  );

  const deleteRoutine = useCallback(
    async (id: number) => {
      const gone = routineList.find((r) => r.id === id);
      setRoutines((prev) => prev.filter((r) => r.id !== id));
      await api.routines.remove(id).catch(() => undefined);
      say(gone ? `Combination “${gone.name}” deleted.` : "Combination deleted.", {
        label: "Undo",
        run: async () => {
          if (!gone) return;
          const back = await api.routines.create(gone).catch(() => null);
          if (back) setRoutines((prev) => [...prev, back]);
        },
      });
    },
    [routineList, say],
  );

  const setVerdict = useCallback(
    async (id: number, quality: Quality, tag?: string | null) => {
      let updated: Session | undefined;
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          updated = { ...s, quality, tag: tag ?? s.tag };
          return updated;
        }),
      );
      setVerdictId(null);
      await api.sessions.update(id, { quality, tag: tag ?? null }).catch(() => undefined);
      if (updated) pushSession(updated);
    },
    [pushSession],
  );

  const patchSession = useCallback(
    async (id: number, patch: Partial<Session>) => {
      let updated: Session | undefined;
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          updated = { ...s, ...patch };
          return updated;
        }),
      );
      await api.sessions.update(id, patch).catch(() => undefined);
      if (updated) pushSession(updated);
    },
    [pushSession],
  );

  const deleteSession = useCallback(
    async (id: number) => {
      const gone = sessions.find((s) => s.id === id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      await api.sessions.remove(id).catch(() => undefined);
      if (!gone) return;
      const { id: _id, createdAt: _c, ...rest } = gone;
      void _id;
      void _c;
      say(`Deleted ${fmtMin(gone.actualSeconds / 60)} of ${gone.label}.`, {
        label: "Undo",
        run: async () => {
          const back = await api.sessions.create(rest as NewSession).catch(() => null);
          if (back) setSessions((prev) => [back, ...prev]);
        },
      });
    },
    [sessions, say],
  );

  const addSession = useCallback(
    async (payload: unknown) => {
      const created = await api.sessions.create(payload as NewSession).catch(() => null);
      if (created) {
        setSessions((prev) => [created, ...prev]);
        setDayKey(dateKey(created.startedAt));
        pushSession(created);
        say(`Logged ${fmtMin(created.actualSeconds / 60)} on ${created.label}.`);
      } else {
        say("Could not write that entry.");
      }
    },
    [say, pushSession],
  );

  const saveSettings = useCallback((next: Settings) => {
    setSettings(next);
    savePrefs(next); // instant, works with or without a server-side cache
    void api.settings.save(next).catch(() => undefined);
  }, []);

  /* ------------------------------ accounts + sync ----------------------------- */
  const [me, setMe] = useState<Me | null>(null);
  const [booting, setBooting] = useState(true);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((d) => setMe(d?.user ?? null))
      .catch(() => setMe(null))
      .finally(() => setBooting(false));
  }, []);

  const mergeRemote = useCallback(
    async (payload: { sessions: Row[]; tasks: Row[]; routines: Row[] }) => {
      const known = new Set(sessions.map((s) => s.remoteId).filter(Boolean));
      const tNames = new Map(tasks.map((t) => [t.name.toLowerCase(), t.id]));
      const rNames = new Map(routineList.map((r) => [r.name.toLowerCase(), r.id]));
      const rows = payload.sessions
        .filter((r) => r.syncId && !known.has(String(r.syncId)))
        .map((r) => rowToSession(r, tNames, rNames))
        .filter(Boolean);
      if (!rows.length) return;
      const out = await fetch("/api/sessions/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rows }),
      })
        .then((x) => x.json())
        .catch(() => ({ inserted: 0 }));
      if (out?.inserted) {
        setSyncNote(`${out.inserted} row(s) arrived from the sheet`);
        window.setTimeout(() => setSyncNote(null), 5000);
        void loadAll();
      }
    },
    [sessions, tasks, routineList, loadAll],
  );

  const { state: sync, markDirty } = useSheetSync({
    settings,
    sessions,
    tasks,
    routines: routineList,
    owner: me?.username || "default",
    onRemote: mergeRemote as never,
    onRemoteSettings: (row) => {
      // never let a stale sheet secret/URL overwrite what is typed in right now
      const { sheetSecret: _s, ...safe } = row as Settings;
      void _s;
      setSettings((prev) => ({ ...prev, ...safe, sheetUrl: prev.sheetUrl || safe.sheetUrl }));
    },
  });

  markDirtyRef.current = markDirty;

  /** one-tap theme cycler — handy with a thumb on a phone */
  const cycleTheme = useCallback(() => {
    const i = THEMES.findIndex((t) => t.id === settings.theme);
    const next = THEMES[(i + 1) % THEMES.length];
    saveSettings({ ...settings, theme: next.id });
    applyTheme(next.id, settings.density);
    say(`${next.name} — ${next.blurb}`);
  }, [settings, saveSettings, say]);

  const seedDemo = useCallback(async () => {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ days: 21 }),
      }).then((r) => r.json());
      if (res?.ok) {
        await loadAll();
        say(`Wrote ${res.inserted} sample entries into the ledger.`);
      } else {
        say(res?.reason ?? "Nothing to seed.");
      }
    } catch {
      say("Could not write the sample entries — check your connection.");
    } finally {
      setSeeding(false);
    }
  }, [loadAll, say]);

  const clearLedger = useCallback(async () => {
    if (!window.confirm("Delete every logged interval? Tasks and combinations stay.")) return;
    const r = await fetch("/api/sessions", { method: "DELETE" }).then((x) => x.json()).catch(() => ({}));
    setSessions([]);
    setVerdictId(null);
    say(`Cleared ${r.removed ?? 0} entries — now record your own hours.`);
  }, [say]);

  /* ---------------- render ---------------- */
  const idxOf = TABS.findIndex((t) => t.id === tab);

  const onTabKey = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = {
      ArrowRight: idxOf + 1,
      ArrowLeft: idxOf - 1,
      Home: 0,
      End: TABS.length - 1,
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    const next = (map[e.key] + TABS.length) % TABS.length;
    setTab(TABS[next].id);
    tabBtns.current[next]?.focus();
  };

  if (booting) {
    return (
      <div className="app-bg flex min-h-dvh items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <IconMark className="h-11 w-11 animate-spin text-amber" style={{ animationDuration: "6s" }} />
          <p className="mono text-[11.5px] uppercase tracking-[0.24em] text-cream-mute">checking your session…</p>
        </div>
      </div>
    );
  }

  if (!me) {
    return (
      <AuthGate
        onSignedIn={(user) => {
          setMe(user);
          void loadAll();
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="app-bg min-h-screen">
        <a href="#main" className="sr-only sr-only-focusable">
          Skip to the timer
        </a>
        <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6" aria-busy="true" aria-live="polite">
          <div className="flex items-center gap-3">
            <IconMark className="h-9 w-9 animate-spin text-amber" style={{ animationDuration: "6s" }} />
            <SrOnly>Loading your interval lab</SrOnly>
          </div>
          <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Skeleton className="h-[420px]" />
            <div className="flex flex-col gap-4">
              <Skeleton className="h-40" />
              <Skeleton className="h-32" />
              <Skeleton className="h-32" />
            </div>
          </div>
          <p className="mono mt-6 text-[12px] uppercase tracking-[0.22em] text-cream-mute">winding the mechanism…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-bg min-h-screen pb-16">
      <div className="noise" aria-hidden />
      <a href="#main" className="sr-only sr-only-focusable">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b hairline bg-ink-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <IconMark className="h-9 w-9 text-amber" aria-hidden />
            <div>
              <span className="block text-[19px] font-extrabold leading-none tracking-[-0.03em] text-cream">
                Cadence
              </span>
              <span className="mono mt-1 block text-[11px] uppercase tracking-[0.18em] text-cream-mute">
                interval lab · time ledger
              </span>
            </div>
          </div>

          <p className="mono hidden items-center gap-3 rounded-full border hairline px-3.5 py-1.5 text-[12px] lg:flex">
            <span className="text-cream-mute">today</span>
            <span className="text-amber">{fmtMin(today.focus)} work</span>
            <span className="text-teal">{fmtMin(Math.max(0, today.brk - today.waste))} rest</span>
            <span className="text-rust">{fmtMin(today.waste)} waste</span>
          </p>

          <div className="ml-auto flex items-center gap-2">
            {timer.running && currentSeg && (
              <span
                className="mono flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-semibold"
                style={{
                  borderColor: `${KIND_META[currentSeg.kind].color}66`,
                  color: KIND_META[currentSeg.kind].color,
                  background: `${KIND_META[currentSeg.kind].color}1a`,
                }}
              >
                <span className="anim-breathe h-2 w-2 rounded-full" style={{ background: KIND_META[currentSeg.kind].color }} />
                {KIND_META[currentSeg.kind].short} {clockFromMs(timer.remainingMs)} left
              </span>
            )}
            <SyncPill state={sync} />
            <Btn
              size="sm"
              variant="outline"
              onClick={cycleTheme}
              aria-label={`Change theme — currently ${themeById(settings.theme).name}`}
              title={`Theme: ${themeById(settings.theme).name} · tap to switch`}
              icon={
                <span aria-hidden className="flex h-4 w-4 overflow-hidden rounded-full border hairline">
                  {themeById(settings.theme).swatch.map((c) => (
                    <span key={c} className="flex-1" style={{ background: c }} />
                  ))}
                </span>
              }
            >
              <span className="hidden sm:inline">{themeById(settings.theme).name}</span>
            </Btn>
            <Btn size="sm" variant="outline" onClick={() => setShowGuide(true)}>
              <span className="hidden sm:inline">Guide</span>
              <span aria-hidden className="sm:hidden">?</span>
              <SrOnly>Open the guide</SrOnly>
            </Btn>
            <Btn size="sm" variant="outline" icon={<IconSettings className="h-4 w-4" />} onClick={() => setShowSettings(true)}>
              Settings
            </Btn>
          </div>

          <nav aria-label="Sections of Cadence" className="hidden w-full md:block">
            <div role="tablist" aria-label="Sections" aria-orientation="horizontal" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
              {TABS.map((t, i) => {
                const Icon = t.icon;
                const selected = tab === t.id;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabBtns.current[i] = el;
                    }}
                    role="tab"
                    id={`tab-${t.id}`}
                    aria-selected={selected}
                    aria-controls={`panel-${t.id}`}
                    tabIndex={selected ? 0 : -1}
                    title={t.blurb}
                    onClick={() => setTab(t.id)}
                    onKeyDown={onTabKey}
                    className={cx(
                      "lift relative flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition",
                      selected ? "bg-cream/10 text-cream" : "text-cream-mute hover:bg-cream/6 hover:text-cream-dim",
                    )}
                  >
                    <span aria-hidden className="mono hidden text-[10.5px] text-cream-mute sm:block">
                      {i + 1}
                    </span>
                    <Icon className={cx("h-4 w-4", selected && "text-amber")} aria-hidden />
                    {t.label}
                    {selected && <span aria-hidden className="absolute inset-x-3 -bottom-[3px] h-[2px] rounded-full bg-amber" />}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </header>

      <main
        id="main"
        className="mx-auto flex max-w-[1240px] flex-col gap-r px-3 pb-[196px] pt-4 sm:px-6 md:pb-10 lg:gap-4"
      >
        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rust/50 bg-rust/10 px-4 py-3 text-[13px] text-cream">
            <span>Could not reach your data: {error}</span>
            <Btn size="sm" variant="primary" onClick={() => void loadAll().then(() => say("Re-synced."))}>
              Try again
            </Btn>
          </div>
        )}

        {showStart && !timer.running && (
          <div className="anim-pop panel flex flex-wrap items-center gap-4 border-amber/30 bg-amber/8 p-5">
            <div className="min-w-[260px] flex-1">
              <h2 className="text-[17px] font-bold text-cream">Three steps, start to finish</h2>
              <ol className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-cream-dim">
                <li>
                  <b className="mono text-amber">1.</b> Pick a combination (or make one) — it sets your work &amp; free
                  intervals.
                </li>
                <li>
                  <b className="mono text-amber">2.</b> Bind a task and press Start. Every finished interval is written to
                  the ledger.
                </li>
                <li>
                  <b className="mono text-amber">3.</b> After each break, mark it recharged or wasted — that is where the
                  waste hours come from.
                </li>
              </ol>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={() => { setTab("routines"); setShowStart(false); localStorage.setItem("cadence.start", "off"); }}>
                Shape my intervals
              </Btn>
              <Btn variant="outline" onClick={() => { setShowStart(false); localStorage.setItem("cadence.start", "off"); say("Guide stays available in the header."); }}>
                Hide this
              </Btn>
              <Btn variant="ghost" onClick={() => setShowGuide(true)}>
                Read the guide
              </Btn>
            </div>
          </div>
        )}

        {!sessions.length && (
          <div className="anim-pop panel flex flex-wrap items-center gap-4 p-5">
            <div className="min-w-[240px] flex-1">
              <h2 className="text-[16px] font-bold text-cream">Nothing on the record yet.</h2>
              <p className="mt-1 text-[13px] text-cream-mute">
                Start the timer, backfill a day by hand, or drop in three weeks of sample history to see the calendar and
                drift report working with data.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {settings.sheetUrl && isSheetUrl(settings.sheetUrl) && (
                <Btn variant="primary" onClick={openSheetsSettings}>
                  Restore from my Google Sheet
                </Btn>
              )}
              <Btn variant={settings.sheetUrl && isSheetUrl(settings.sheetUrl) ? "outline" : "primary"} onClick={seedDemo} disabled={seeding}>
                {seeding ? "Seeding…" : "Load sample history"}
              </Btn>
              <Btn variant="outline" onClick={() => setTab("ledger")}>
                Log time by hand
              </Btn>
            </div>
          </div>
        )}

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={-1} className="focus:outline-none">
          <Reveal key={tab}>
            {tab === "console" && (
              <Console
                routines={routineList}
                tasks={tasks}
                settings={settings}
                timer={timer}
                stopwatch={stopwatch}
                activeRoutine={activeRoutine}
                onPickRoutine={pickRoutine}
                onQuickTask={(name) => void addTask(name)}
                today={today}
                goalMin={settings.dailyFocusGoalMin}
                verdictSession={verdictSession}
                onVerdict={setVerdict}
                onDismissVerdict={() => setVerdictId(null)}
                onLogFreeRun={async (p) => {
                  await addSession({
                    kind: "free",
                    label: p.quality === "wasted" ? "Unplanned drift" : "Free time",
                    startedAt: new Date(p.startedAt).toISOString(),
                    endedAt: new Date(p.endedAt).toISOString(),
                    plannedSeconds: p.seconds,
                    actualSeconds: p.seconds,
                    completed: true,
                    quality: p.quality,
                    tag: p.tag,
                    source: "timer",
                  });
                }}
                onGoto={setTab}
                onHelp={() => setShowGuide(true)}
                onStartHere={() => setShowStart(true)}
                onOpenSounds={() => {
                  setSettingsView("sounds");
                  setShowSettings(true);
                }}
              />
            )}

            {tab === "routines" && (
              <RoutineLab
                routines={routineList}
                activeId={timer.state.routineId ?? settings.defaultRoutineId ?? null}
                onCreate={createRoutine}
                onUpdate={updateRoutine}
                onDelete={deleteRoutine}
                onUse={(r) => {
                  pickRoutine(r);
                  setTab("console");
                }}
              />
            )}

            {tab === "tasks" && (
              <TasksBoard
                tasks={tasks}
                sessions={sessions}
                onCreate={(t) => void addTask(t)}
                onUpdate={(id, patch) => void patchTask(id, patch)}
                onDelete={(id) => void delTask(id)}
                onWork={(t) => {
                  timer.setTask(t.id);
                  setTab("console");
                  say(`Console bound to “${t.name}”. Press space to start.`);
                }}
              />
            )}

            {tab === "ledger" && (
              <Ledger
                dayKey={dayKey}
                onDayKey={setDayKey}
                sessions={sessions}
                tasks={tasks}
                onCreate={(s) => void addSession(s)}
                onUpdate={(id, patch) => void patchSession(id, patch)}
                onDelete={(id) => void deleteSession(id)}
              />
            )}

            {tab === "calendar" && (
              <CalendarMap sessions={sessions} dayKey={dayKey} onSelectDay={setDayKey} goalMin={settings.dailyFocusGoalMin} />
            )}

            {tab === "insights" && (
              <Insights sessions={sessions} tasks={tasks} routines={routineList} goalMin={settings.dailyFocusGoalMin} />
            )}
          </Reveal>
        </div>

        <footer className="mono mt-6 flex flex-wrap items-center justify-between gap-3 border-t hairline pt-5 text-[11.5px] uppercase tracking-[0.14em] text-cream-mute">
          <span>every interval is a row — nothing is averaged away</span>
          <span className="flex flex-wrap items-center gap-3">
            <span>{sessions.length} entries on record</span>
            <button className="underline decoration-dotted underline-offset-4 transition hover:text-amber" onClick={() => setShowGuide(true)}>
              how to read this
            </button>
            <button className="underline decoration-dotted underline-offset-4 transition hover:text-amber" onClick={openSheetsSettings}>
              {settings.sheetUrl && isSheetUrl(settings.sheetUrl) ? "sheets backend: linked" : "sheets backend: not set"}
            </button>
            {sessions.length > 0 && (
              <button className="underline decoration-dotted underline-offset-4 transition hover:text-rust" onClick={clearLedger}>
                clear all entries
              </button>
            )}
          </span>
        </footer>
      </main>

      {/* mobile chrome: one-row transport controls above a thumb-reachable tab bar */}
      <nav aria-label="Sections and timer controls" className="bottom-nav safe-b md:hidden">
        {tab === "console" && currentSeg && (
          <div className="flex items-center gap-2 border-b hairline px-3 py-2">
            <span
              className="mono text-[19px] font-bold leading-none"
              style={{ color: KIND_META[currentSeg.kind].color }}
            >
              {timer.state.finished ? "00:00" : clockFromMs(timer.remainingMs)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="mono block truncate text-[11px] uppercase tracking-[0.12em] text-cream-mute">
                {KIND_META[currentSeg.kind].short} · step {timer.state.index + 1}/{timer.state.chain.length}
              </span>
              <span className="block truncate text-[12px] text-cream-dim">{currentSeg.label}</span>
            </span>
            <Btn
              variant="primary"
              size="sm"
              className="min-w-[92px]"
              onClick={timer.toggle}
              icon={timer.running ? <IconPause className="h-4 w-4" /> : <IconPlay className="h-4 w-4" />}
              aria-label={timer.running ? "Pause interval" : "Start interval"}
            />
            <Btn
              variant="soft"
              size="sm"
              onClick={timer.skip}
              aria-label="Next interval"
              icon={<IconSkip className="h-4 w-4" />}
            />
          </div>
        )}
        <ul className="flex">
          {TABS.map((t) => {
            const Icon = t.icon;
            const selected = tab === t.id;
            return (
              <li key={t.id} className="flex-1">
                <button
                  onClick={() => setTab(t.id)}
                  aria-current={selected ? "page" : undefined}
                  className={cx(
                    "flex w-full flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition",
                    selected ? "text-amber" : "text-cream-mute",
                  )}
                >
                  <Icon className={cx("h-5 w-5", selected && "scale-110")} aria-hidden />
                  {t.short}
                  <span
                    aria-hidden
                    className={cx("h-[3px] w-6 rounded-full transition-all", selected ? "bg-amber" : "bg-transparent")}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div role="status" aria-live="polite" className="sr-only">{toast?.msg ?? ""}</div>
      {toast && (
        <div className="anim-pop fixed bottom-5 left-1/2 z-40 flex w-[min(92vw,560px)] -translate-x-1/2 items-center gap-3 rounded-full border hairline bg-ink-850/97 px-4 py-2.5 text-[13px] text-cream shadow-[0_20px_40px_-20px_rgba(0,0,0,0.9)]">
          <span className="min-w-0 flex-1">{toast.msg}</span>
          {toast.action && (
            <button
              className="mono shrink-0 rounded-full bg-amber px-3 py-1 text-[12px] font-bold text-on-accent transition hover:bg-amber-soft"
              onClick={() => {
                toast.action?.run();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <Btn size="sm" variant="ghost" onClick={() => setToast(null)} aria-label="Dismiss message">
            ×
          </Btn>
        </div>
      )}

      <HelpGuide open={showGuide} onClose={() => setShowGuide(false)} />

      <Modal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        title="Settings"
        describe="Timer behaviour and your Google Sheets backend. Changes save as soon as you make them."
        wide
      >
        <div role="group" aria-label="Settings section" className="mb-4 flex flex-wrap gap-1.5">
          {(
            [
              { id: "timer", label: "Timer & data" },
              { id: "appearance", label: "Appearance" },
              { id: "sounds", label: "Alert tones" },
              { id: "sheets", label: "Google Sheets backend" },
              { id: "people", label: `People${me.role === "admin" ? "" : " (view)"}` },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              onClick={() => setSettingsView(v.id)}
              aria-pressed={settingsView === v.id}
              className={cx(
                "lift rounded-lg px-3.5 py-2 text-[13px] font-medium transition",
                settingsView === v.id ? "bg-amber/16 text-amber shadow-[inset_0_-2px_0_var(--color-amber)]" : "text-cream-mute hover:bg-cream/8 hover:text-cream-dim",
              )}
            >
              {v.label}
            </button>
          ))}
        </div>

        {settingsView === "sheets" && (
          <div className="max-h-[68vh] overflow-y-auto pr-1">
            <SheetsPanel
              settings={settings}
              onSave={saveSettings}
              sessions={sessions}
              tasks={tasks}
              routines={routineList}
              owner={me?.username || "default"}
              onImported={() => void loadAll()}
              onSettings={(row) => {
                const { sheetSecret: _s, ...safe } = row as Settings;
                void _s;
                setSettings((prev) => ({ ...prev, ...safe, sheetUrl: prev.sheetUrl || safe.sheetUrl }));
                say("Profile restored from your sheet.");
              }}
              say={say}
            />
          </div>
        )}

        {settingsView === "people" && (
          <div className="max-h-[80vh] overflow-y-auto pr-1">
            <UsersPanel me={me} />
            <div className="panel mt-4 p-4">
              <p className="eyebrow">signed in</p>
              <p className="mono mt-1 text-[13px] text-cream">
                {me.username} · {me.role}
              </p>
              <Btn
                size="sm"
                variant="danger"
                className="mt-3"
                onClick={async () => {
                  await fetch("/api/auth", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ action: "logout" }),
                  }).catch(() => undefined);
                  setMe(null);
                  setSessions([]);
                  say("Signed out.");
                }}
              >
                Sign out
              </Btn>
            </div>
          </div>
        )}

        {settingsView === "appearance" && (
          <div className="max-h-[80vh] overflow-y-auto pr-1 sm:max-h-[68vh]">
            <AppearancePanel settings={settings} onSave={saveSettings} say={say} />
          </div>
        )}

        {settingsView === "sounds" && (
          <div className="max-h-[80vh] overflow-y-auto pr-1 sm:max-h-[68vh]">
            <ToneStudio settings={settings} onSave={saveSettings} say={say} />
          </div>
        )}

        <div className={cx("grid gap-3 sm:grid-cols-2", settingsView !== "timer" && "hidden")}>
          <Toggle
            checked={settings.autoStartBreaks}
            onChange={(v) => saveSettings({ ...settings, autoStartBreaks: v })}
            label="Auto-start breaks"
            hint="the recovery interval begins on its own"
          />
          <Toggle
            checked={settings.autoStartFocus}
            onChange={(v) => saveSettings({ ...settings, autoStartFocus: v })}
            label="Auto-start next focus"
            hint="runs the whole chain hands-free"
          />
          <button
            onClick={() => setSettingsView("sounds")}
            className="lift flex items-center justify-between gap-4 rounded-xl border hairline px-3.5 py-3 text-left hover:border-amber/60"
          >
            <span>
              <span className="block text-[13.5px] font-medium text-cream">Alert tones</span>
              <span className="mt-0.5 block text-[12px] text-cream-mute">
                {settings.sound ? "on · " : "muted · "}
                {toneById(settings.toneFocus).name} / {toneById(settings.toneBreak).name} /{" "}
                {toneById(settings.toneCycle).name}
              </span>
            </span>
            <span className="mono shrink-0 text-[12px] text-amber">choose →</span>
          </button>
          <Toggle
            checked={settings.notify}
            onChange={async (v) => {
              if (v) {
                const res = await askNotifyPermission();
                if (res !== "granted") {
                  say("Your browser blocked notifications for this site.");
                  return;
                }
              }
              saveSettings({ ...settings, notify: v });
            }}
            label="Desktop notification"
            hint="fires when an interval finishes"
          />

          <Field label="Daily work goal (minutes)" hint="drives the progress bar in the console">
            <input
              type="number"
              min={15}
              step={15}
              className="field mono"
              value={settings.dailyFocusGoalMin}
              onChange={(e) => saveSettings({ ...settings, dailyFocusGoalMin: Math.max(15, Number(e.target.value) || 15) })}
            />
          </Field>

          <Field as="group" label="Daily work goal" hint="used for the progress ring in the console">
            <div className="flex flex-wrap items-center gap-1.5">
              {GOAL_PRESETS.map((g) => (
                <Chip key={g} active={settings.dailyFocusGoalMin === g} onClick={() => saveSettings({ ...settings, dailyFocusGoalMin: g })}>
                  {fmtMin(g)}
                </Chip>
              ))}
              <input
                type="number"
                min={15}
                step={15}
                className="field mono w-[104px]"
                value={settings.dailyFocusGoalMin}
                aria-label="Daily work goal in minutes"
                onChange={(e) => saveSettings({ ...settings, dailyFocusGoalMin: Math.max(15, Number(e.target.value) || 15) })}
              />
            </div>
          </Field>

          <Field label="Default combination" hint="loaded when you open the console again">
            <select
              className="field"
              value={settings.defaultRoutineId ?? ""}
              onChange={(e) => {
                const id = Number(e.target.value) || null;
                saveSettings({ ...settings, defaultRoutineId: id });
                const r = routineList.find((x) => x.id === id);
                if (r) timer.load(r);
              }}
            >
              {routineList.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>

          <Field as="group" label="Keyboard shortcuts">
            <ul className="mono flex flex-col gap-1.5 text-[12.5px] text-cream-dim">
              <li><Kbd>space</Kbd> start / pause the running interval</li>
              <li><Kbd>n</Kbd> next interval (what you did is still logged)</li>
              <li><Kbd>r</Kbd> reset the chain back to interval one</li>
              <li><Kbd>t</Kbd> preview the alert tone for the running interval</li>
              <li><Kbd>1</Kbd>–<Kbd>6</Kbd> jump between sections · <Kbd>?</Kbd> open the guide</li>
            </ul>
          </Field>
        </div>

        <div className={cx("mt-5 grid gap-3 sm:grid-cols-2", settingsView !== "timer" && "hidden")}>
          <Panel eyebrow="words used in this app" title="Glossary" bodyClass="p-4">
            <ul className="flex flex-col gap-2">
              {GLOSSARY.slice(0, 5).map((g) => (
                <li key={g.term} className="text-[12.5px] text-cream-mute">
                  <b className="text-cream-dim">{g.term}</b> — {g.def}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel eyebrow="data" title="Ledger storage" bodyClass="p-4">
            <p className="text-[12.5px] text-cream-mute">
              Intervals, tasks, combinations and your profile live in your Google Sheet. The running timer is mirrored
              to this browser too, so refreshing never loses the clock.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn size="sm" variant="outline" onClick={() => void loadAll().then(() => say("Re-synced from your sheet and cache."))}>
                Re-sync
              </Btn>
              <Btn size="sm" variant="soft" onClick={seedDemo} disabled={seeding}>
                {seeding ? "Writing…" : "Seed 21 days"}
              </Btn>
              <Btn size="sm" variant="danger" onClick={clearLedger}>
                Reset ledger
              </Btn>
            </div>
          </Panel>
        </div>
      </Modal>
    </div>
  );
}
