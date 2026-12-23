import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { expandRoutine } from "./utils";
import type { Routine, Segment, Settings } from "./types";

const LS_KEY = "cadence.timer.v1";

export type TimerSnapshot = {
  routineId: number | null;
  chain: Segment[];
  index: number;
  running: boolean;
  endsAt: number | null;
  remaining: number;
  segStartedAt: number | null;
  cycleStartedAt: number | null;
  taskId: number | null;
  distractions: number;
  finished: boolean;
};

export type SegmentEndPayload = {
  segment: Segment;
  startedAt: number;
  endedAt: number;
  actualSeconds: number;
  completed: boolean;
  taskId: number | null;
  routineId: number | null;
  distractions: number;
};

const EMPTY: TimerSnapshot = {
  routineId: null,
  chain: [],
  index: 0,
  running: false,
  endsAt: null,
  remaining: 0,
  segStartedAt: null,
  cycleStartedAt: null,
  taskId: null,
  distractions: 0,
  finished: false,
};

export function useTimer(
  settings: Settings,
  onSegmentEnd: (p: SegmentEndPayload) => void,
  onCycleEnd: (p: { routineId: number | null; totalMin: number }) => void,
) {
  const [state, setState] = useState<TimerSnapshot>(EMPTY);
  const [now, setNow] = useState(() => Date.now());
  const [flash, setFlash] = useState<"idle" | "done" | "skip">("idle");
  const stateRef = useRef(state);
  const settingsRef = useRef(settings);
  const onEndRef = useRef(onSegmentEnd);
  const onCycleRef = useRef(onCycleEnd);
  stateRef.current = state;
  settingsRef.current = settings;
  onEndRef.current = onSegmentEnd;
  onCycleRef.current = onCycleEnd;
  const loggedRef = useRef<Set<string>>(new Set());

  // restore
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as TimerSnapshot;
      if (parsed.chain?.length) {
        setState({
          ...parsed,
          remaining: parsed.running && parsed.endsAt ? Math.max(0, parsed.endsAt - Date.now()) : parsed.remaining,
          running: parsed.running && parsed.endsAt ? parsed.endsAt - Date.now() > 0 : false,
        });
      }
    } catch {
      /* ignore */
    }
  }, []);

  // persist
  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  // tick
  useEffect(() => {
    if (!state.running) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [state.running]);

  const current = state.chain[state.index];

  const remainingMs = useMemo(() => {
    if (!state.running) return state.remaining;
    return Math.max(0, (state.endsAt ?? 0) - now);
  }, [state.running, state.endsAt, state.remaining, now]);

  const logCurrent = useCallback(
    (completed: boolean) => {
      const s = stateRef.current;
      const seg = s.chain[s.index];
      if (!seg) return;
      const started = s.segStartedAt ?? Date.now();
      const ended = Date.now();
      const actualSeconds = Math.max(1, Math.round((ended - started) / 1000));
      const key = `${s.routineId}:${seg.index}:${started}`;
      if (loggedRef.current.has(key)) return;
      loggedRef.current.add(key);
      onEndRef.current({
        segment: seg,
        startedAt: started,
        endedAt: ended,
        actualSeconds: completed ? seg.minutes * 60 : actualSeconds,
        completed,
        taskId: s.taskId,
        routineId: s.routineId,
        distractions: seg.kind === "focus" ? s.distractions : 0,
      });
    },
    [],
  );

  // completion watcher
  useEffect(() => {
    if (!state.running || remainingMs > 0) return;
    const s = stateRef.current;
    const seg = s.chain[s.index];
    if (!seg) return;
    // ignore the transient render where our own clock state has not caught up yet
    if (!s.segStartedAt || Date.now() - s.segStartedAt < 1000) return;
    setNow(Date.now());
    logCurrent(true);
    setFlash("done");
    window.setTimeout(() => setFlash("idle"), 2400);
    const next = s.index + 1;
    if (next >= s.chain.length) {
      onCycleRef.current({
        routineId: s.routineId,
        totalMin: s.chain.reduce((a, x) => a + x.minutes, 0),
      });
      setState((prev) => ({ ...prev, running: false, endsAt: null, finished: true, distractions: 0 }));
      return;
    }
    const nextSeg = s.chain[next];
    const auto =
      nextSeg.kind === "focus" ? settingsRef.current.autoStartFocus : settingsRef.current.autoStartBreaks;
    setState((prev) => ({
      ...prev,
      index: next,
      running: auto,
      endsAt: auto ? Date.now() + nextSeg.minutes * 60000 : null,
      remaining: nextSeg.minutes * 60000,
      segStartedAt: auto ? Date.now() : null,
      finished: false,
    }));
    if (!auto) setState((prev) => ({ ...prev, segStartedAt: null }));
  }, [remainingMs, state.running, state.index, logCurrent]);

  const load = useCallback((routine: Routine, keepTask = true) => {
    const chain = expandRoutine(routine.steps);
    if (!chain.length) return;
    setState((prev) => ({
      routineId: routine.id,
      chain,
      index: 0,
      running: false,
      endsAt: null,
      remaining: chain[0].minutes * 60000,
      segStartedAt: null,
      cycleStartedAt: null,
      taskId: keepTask ? prev.taskId : null,
      distractions: 0,
      finished: false,
    }));
  }, []);

  /** one-off "just let me start now" chain: focus + recovery, auto-running */
  const loadAdhoc = useCallback((minutes: number, breakMinutes = 5) => {
    const chain: Segment[] = [
      { kind: "focus", label: "Quick focus", minutes, stepIndex: 0, index: 0 },
      { kind: "short", label: "Recover", minutes: breakMinutes, stepIndex: 1, index: 1 },
    ];
    setState((prev) => ({
      ...EMPTY,
      routineId: null,
      chain,
      index: 0,
      running: true,
      endsAt: Date.now() + minutes * 60000,
      remaining: minutes * 60000,
      segStartedAt: Date.now(),
      cycleStartedAt: Date.now(),
      taskId: prev.taskId,
      finished: false,
    }));
  }, []);

  const start = useCallback(() => {
    setState((prev) => {
      if (!prev.chain.length) return prev;
      const seg = prev.chain[prev.index];
      const rem = prev.remaining > 0 ? prev.remaining : seg.minutes * 60000;
      return {
        ...prev,
        running: true,
        finished: false,
        endsAt: Date.now() + rem,
        segStartedAt: prev.segStartedAt ?? Date.now(),
        cycleStartedAt: prev.cycleStartedAt ?? Date.now(),
      };
    });
  }, []);

  const pause = useCallback(() => {
    setState((prev) => {
      if (!prev.running) return prev;
      const rem = Math.max(0, (prev.endsAt ?? Date.now()) - Date.now());
      return { ...prev, running: false, remaining: rem, endsAt: null };
    });
  }, []);

  const toggle = useCallback(() => {
    if (stateRef.current.running) pause();
    else start();
  }, [pause, start]);

  const stopAndLog = useCallback(() => {
    const s = stateRef.current;
    const seg = s.chain[s.index];
    if (seg && s.segStartedAt) logCurrent(false);
    setState((prev) => ({
      ...prev,
      running: false,
      endsAt: null,
      remaining: prev.chain.length ? prev.chain[prev.index].minutes * 60000 : 0,
      segStartedAt: null,
      distractions: 0,
    }));
  }, [logCurrent]);

  const reset = useCallback(() => {
    const s = stateRef.current;
    if (s.chain.length) {
      setState((prev) => ({
        ...prev,
        index: 0,
        running: false,
        endsAt: null,
        remaining: prev.chain[0].minutes * 60000,
        segStartedAt: null,
        cycleStartedAt: null,
        distractions: 0,
        finished: false,
      }));
    }
  }, []);

  const skip = useCallback(() => {
    const s = stateRef.current;
    const seg = s.chain[s.index];
    if (seg && s.segStartedAt) logCurrent(false);
    setFlash("skip");
    window.setTimeout(() => setFlash("idle"), 900);
    const next = Math.min(s.index + 1, s.chain.length - 1);
    setState((prev) => ({
      ...prev,
      index: next,
      running: false,
      endsAt: null,
      remaining: (prev.chain[next]?.minutes ?? 1) * 60000,
      segStartedAt: null,
      finished: false,
    }));
  }, [logCurrent]);

  const setTask = useCallback((taskId: number | null) => {
    setState((prev) => ({ ...prev, taskId }));
  }, []);

  const bumpDistraction = useCallback(() => {
    setState((prev) => ({ ...prev, distractions: prev.distractions + 1 }));
  }, []);

  const jumpTo = useCallback((index: number) => {
    setState((prev) => {
      const seg = prev.chain[index];
      if (!seg) return prev;
      if (prev.chain[prev.index] && prev.segStartedAt) logCurrent(false);
      return {
        ...prev,
        index,
        running: false,
        endsAt: null,
        remaining: seg.minutes * 60000,
        segStartedAt: null,
        finished: false,
      };
    });
  }, [logCurrent]);

  const restartCycle = useCallback(() => {
    setState((prev) => ({
      ...prev,
      index: 0,
      running: true,
      endsAt: Date.now() + (prev.chain[0]?.minutes ?? 1) * 60000,
      remaining: (prev.chain[0]?.minutes ?? 1) * 60000,
      segStartedAt: Date.now(),
      cycleStartedAt: Date.now(),
      finished: false,
      distractions: 0,
    }));
  }, []);

  return {
    state,
    current,
    remainingMs,
    running: state.running,
    flash,
    load,
    loadAdhoc,
    start,
    pause,
    toggle,
    skip,
    reset,
    stopAndLog,
    setTask,
    bumpDistraction,
    jumpTo,
    restartCycle,
  };
}

/** count-up stopwatch for unstructured / "where did the hour go" time */
export function useStopwatch() {
  const [running, setRunning] = useState(false);
  const [accum, setAccum] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running]);
  const elapsedMs = accum + (running && startedAt ? now - startedAt : 0);
  const start = () => {
    setStartedAt(Date.now());
    setRunning(true);
  };
  const pause = () => {
    if (startedAt) setAccum((a) => a + (Date.now() - startedAt));
    setRunning(false);
    setStartedAt(null);
  };
  const stop = () => {
    const total = accum + (running && startedAt ? Date.now() - startedAt : 0);
    const st = startedAt ?? Date.now() - total;
    setRunning(false);
    setStartedAt(null);
    setAccum(0);
    return { ms: total, startedAt: st, endedAt: Date.now() };
  };
  return { running, elapsedMs, start, pause, stop };
}
