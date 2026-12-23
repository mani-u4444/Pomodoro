"use client";

import { useEffect, useRef, useState } from "react";
import {
  IconBolt,
  IconCheck,
  IconChevron,
  IconClock,
  IconFlame,
  IconGhost,
  IconLayers,
  IconLeaf,
  IconPause,
  IconPlay,
  IconPlus,
  IconReset,
  IconSkip,
  IconStop,
  IconWave,
} from "./icons";
import { Btn, Chip, Field, Info, Kbd, Meter, Panel, SrOnly, Tag, cx } from "./ui";
import {
  KIND_META,
  type Quality,
  type Routine,
  type Segment,
  type Session,
  type Settings,
  type Task,
} from "@/lib/types";
import { clockFromMs, expandRoutine, fmtMin, type DayAgg } from "@/lib/utils";
import { playAlert } from "@/lib/sfx";
import { toneById } from "@/lib/tones";

const SLOTS_AUDITION: ("focus" | "break" | "cycle")[] = ["focus", "break", "cycle"];
import type { useStopwatch, useTimer } from "@/lib/useTimer";

type Props = {
  routines: Routine[];
  tasks: Task[];
  settings: Settings;
  timer: ReturnType<typeof useTimer>;
  stopwatch: ReturnType<typeof useStopwatch>;
  activeRoutine: Routine | undefined;
  onPickRoutine: (r: Routine) => void;
  onQuickTask: (name: string) => void;
  today: DayAgg;
  goalMin: number;
  verdictSession: Session | null;
  onVerdict: (id: number, quality: Quality, tag?: string | null) => void;
  onDismissVerdict: () => void;
  onLogFreeRun: (p: { startedAt: number; endedAt: number; seconds: number; quality: Quality; tag: string | null }) => void;
  onGoto: (tab: string) => void;
  onHelp: () => void;
  onStartHere: () => void;
  onOpenSounds: () => void;
};

type Verdict = Exclude<Quality, null>;

const WORD: Record<Verdict, string> = {
  restored: "recharged — real recovery",
  neutral: "neutral",
  wasted: "wasted",
};

function wordsFromMs(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m} minute${m === 1 ? "" : "s"} and ${s} second${s === 1 ? "" : "s"}`;
}

function Dial({
  remainingMs,
  totalMs,
  kind,
  running,
  finished,
  stepLabel,
  index,
  count,
}: {
  remainingMs: number;
  totalMs: number;
  kind: Segment["kind"];
  running: boolean;
  finished: boolean;
  stepLabel: string;
  index: number;
  count: number;
}) {
  const meta = KIND_META[kind];
  const pct = totalMs > 0 ? 1 - Math.min(1, remainingMs / totalMs) : 0;
  const R = 118;
  const C = 2 * Math.PI * R;
  const ticks = Array.from({ length: 60 });
  return (
    <div className="dial-wrap relative flex items-center justify-center">
      <div
        aria-hidden
        className="absolute inset-0 rounded-full blur-3xl transition-all duration-700"
        style={{ background: `${meta.color}${running ? "30" : "18"}` }}
      />
      <svg
        viewBox="0 0 260 260"
        role="img"
        aria-label={`${meta.name} interval ${index + 1} of ${count}: ${stepLabel}. ${
          finished ? "Complete." : `${Math.round(pct * 100)} percent elapsed, ${wordsFromMs(remainingMs)} left.`
        }`}
        className="relative h-full w-full -rotate-90"
      >
        <circle cx="130" cy="130" r={R} fill="none" stroke="rgba(244,236,224,0.07)" strokeWidth="10" />
        <circle
          cx="130"
          cy="130"
          r={R}
          fill="none"
          stroke={meta.color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - pct)}
          style={{ transition: running ? "stroke-dashoffset 0.25s linear" : "stroke-dashoffset 0.5s ease" }}
        />
        {ticks.map((_, i) => {
          const a = (i / 60) * Math.PI * 2;
          const on = i / 60 <= pct;
          const r1 = 98;
          const r2 = i % 5 === 0 ? 88 : 92;
          return (
            <line
              key={i}
              aria-hidden
              x1={130 + Math.cos(a) * r1}
              y1={130 + Math.sin(a) * r1}
              x2={130 + Math.cos(a) * r2}
              y2={130 + Math.sin(a) * r2}
              stroke={on ? meta.color : "rgba(244,236,224,0.16)"}
              strokeWidth={i % 5 === 0 ? 2 : 1}
              opacity={on ? 0.9 : 0.5}
            />
          );
        })}
      </svg>
      <div className="absolute flex flex-col items-center text-center">
        <Tag color={meta.color}>{meta.name}</Tag>
        <div
          aria-hidden
          className="mono mt-2 text-[clamp(2.4rem,11vw,3.5rem)] font-bold leading-none tracking-tight text-cream tick-shadow"
        >
          {finished ? "00:00" : clockFromMs(remainingMs)}
        </div>
        <SrOnly>{finished ? "Interval complete" : `${wordsFromMs(remainingMs)} remaining`}</SrOnly>
        <div className="mt-2 max-w-[190px] truncate text-[13px] text-cream-dim">{stepLabel}</div>
        <div className="mono mt-0.5 text-[11.5px] uppercase tracking-[0.16em] text-cream-mute">
          step {index + 1} of {count}
        </div>
      </div>
    </div>
  );
}

function ChainMap({
  chain,
  index,
  progress,
  onJump,
  running,
}: {
  chain: Segment[];
  index: number;
  progress: number;
  onJump: (i: number) => void;
  running: boolean;
}) {
  const total = chain.reduce((a, s) => a + s.minutes, 0) || 1;
  return (
    <div>
      <div className="flex h-[44px] w-full gap-[3px] sm:h-[52px]">
        {chain.map((seg, i) => {
          const meta = KIND_META[seg.kind];
          const done = i < index;
          const active = i === index;
          const w = (seg.minutes / total) * 100;
          return (
            <button
              key={i}
              onClick={() => onJump(i)}
              aria-current={active ? "step" : undefined}
              aria-label={`Interval ${i + 1} of ${chain.length}: ${meta.name}, ${seg.label}, ${seg.minutes} minutes. ${
                active ? "Currently running." : done ? "Already logged." : "Upcoming."
              } Press to jump here.`}
              style={{
                width: `${Math.max(2.5, w)}%`,
                background: done ? `${meta.color}44` : active ? `${meta.color}22` : "rgba(244,236,224,0.05)",
                borderColor: active ? meta.color : done ? `${meta.color}55` : "rgba(244,236,224,0.09)",
              }}
              className={cx(
                "group relative h-full overflow-hidden rounded-md border text-left transition-all duration-200",
                active ? "scale-[1.03]" : "hover:scale-[1.03] hover:border-cream/35",
                active && running && "anim-sweep",
              )}
            >
              {active && (
                <span aria-hidden className="absolute inset-y-0 left-0" style={{ width: `${progress * 100}%`, background: `${meta.color}66` }} />
              )}
              <span
                aria-hidden
                className="mono absolute inset-0 flex items-center justify-center text-[11px] font-bold"
                style={{ color: done || active ? "#f7f1e7" : "rgba(244,236,224,0.55)" }}
              >
                {seg.minutes}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mono mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-cream-mute">
        {(Object.keys(KIND_META) as Segment["kind"][]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: KIND_META[k].color }} />
            {KIND_META[k].name} ×{chain.filter((s) => s.kind === k).length}
          </span>
        ))}
        <span className="ml-auto">click a block to jump to it</span>
      </div>
    </div>
  );
}

export default function Console(p: Props) {
  const { timer, tasks, routines, activeRoutine } = p;
  const chain = timer.state.chain;
  const seg = chain[timer.state.index];
  const totalMs = (seg?.minutes ?? 0) * 60000;
  const progress = totalMs ? 1 - timer.remainingMs / totalMs : 0;
  const [quickTask, setQuickTask] = useState("");
  const [taskError, setTaskError] = useState<string | null>(null);
  const [freeTag, setFreeTag] = useState("Doomscroll");
  const [freeQuality, setFreeQuality] = useState<Verdict>("wasted");
  const [logFlash, setLogFlash] = useState<string | null>(null);

  const active = tasks.filter((t) => t.status === "active");
  const boundTask = active.find((t) => t.id === timer.state.taskId);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const interactive =
        !!el && (["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(el.tagName) || el.closest("[role='tablist']") !== null);
      if (interactive) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        timer.toggle();
      } else if (e.key.toLowerCase() === "n") timer.skip();
      else if (e.key.toLowerCase() === "r") timer.reset();
      else if (e.key.toLowerCase() === "t") playAlert(seg?.kind === "focus" ? "focus" : "break", p.settings);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [timer, p.settings, seg]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title =
      timer.running && seg
        ? `${clockFromMs(timer.remainingMs)} · ${KIND_META[seg.kind].name} · Cadence`
        : "Cadence — interval lab & time ledger";
  }, [timer.remainingMs, timer.running, seg]);

  const upcoming = chain.slice(timer.state.index + 1, timer.state.index + 5);
  const cycleFocus = chain.filter((s) => s.kind === "focus").reduce((a, s) => a + s.minutes, 0);
  const cycleBreak = chain.filter((s) => s.kind !== "focus").reduce((a, s) => a + s.minutes, 0);
  const focusPct = p.goalMin ? Math.min(1, p.today.focus / p.goalMin) : 0;
  const restGood = Math.max(0, p.today.brk - p.today.waste);
  const span = p.today.focus + p.today.brk + p.today.leak;

  const submitQuickTask = () => {
    if (!quickTask.trim()) {
      setTaskError("Type a task name first.");
      return;
    }
    p.onQuickTask(quickTask.trim());
    setQuickTask("");
    setTaskError(null);
  };

  const freeRunStop = () => {
    const r = p.stopwatch.stop();
    if (r.ms < 1000) {
      setLogFlash("Nothing to log yet — run the counter for at least a few seconds.");
      window.setTimeout(() => setLogFlash(null), 2600);
      return;
    }
    p.onLogFreeRun({
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      seconds: Math.round(r.ms / 1000),
      quality: freeQuality,
      tag: freeQuality === "wasted" ? freeTag : null,
    });
    setLogFlash(`Logged ${fmtMin(r.ms / 60)} as ${WORD[freeQuality]}.`);
    window.setTimeout(() => setLogFlash(null), 3200);
  };

  return (
    <div className="grid gap-r xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:gap-4">
      <Panel
        eyebrow="interval engine"
        title={activeRoutine ? activeRoutine.name : chain.length ? "Quick focus" : "No combination loaded"}
        right={
          <>
            <Btn size="sm" variant="ghost" onClick={p.onStartHere}>
              Show steps
            </Btn>
            <Btn size="sm" variant="outline" icon={<IconLayers className="h-3.5 w-3.5" />} onClick={() => p.onGoto("routines")}>
              Edit chain
            </Btn>
          </>
        }
        bodyClass="p-5 pt-4"
      >
        <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Choose a combination to load">
          {routines.map((r) => {
            const segs = expandRoutine(r.steps);
            const f = segs.filter((s) => s.kind === "focus").reduce((a, s) => a + s.minutes, 0);
            return (
              <Chip
                key={r.id}
                active={activeRoutine?.id === r.id && timer.state.routineId === r.id}
                onClick={() => p.onPickRoutine(r)}
                title={`${segs.length} intervals · ${fmtMin(f)} of work`}
              >
                {r.name}
                <span className="mono ml-1.5 text-[11px] text-cream-mute">{fmtMin(f)}</span>
              </Chip>
            );
          })}
          <Btn size="sm" variant="ghost" onClick={() => p.onGoto("routines")} icon={<IconPlus className="h-3.5 w-3.5" />}>
            New combination
          </Btn>
        </div>

        {chain.length > 0 ? (
          <ChainMap chain={chain} index={timer.state.index} progress={progress} running={timer.running} onJump={timer.jumpTo} />
        ) : (
          <p className="rounded-lg border border-dashed hairline px-4 py-6 text-center text-[13px] text-cream-mute">
            Load a combination above to build the chain.
          </p>
        )}

        <div className="mt-5 flex flex-col items-center gap-6 md:flex-row md:items-stretch md:gap-8">
          <div className={cx("relative", timer.flash === "done" && "anim-flash rounded-full")}>
            <Dial
              remainingMs={timer.remainingMs}
              totalMs={totalMs}
              kind={seg?.kind ?? "focus"}
              running={timer.running}
              finished={timer.state.finished}
              stepLabel={seg ? seg.label : "—"}
              index={timer.state.index}
              count={chain.length}
            />
          </div>

          <div className="flex w-full flex-col justify-between gap-4">
            <ul className="grid grid-cols-2 gap-2.5" aria-label="Current block summary">
              <MiniFact label="Task" value={boundTask?.name ?? "Unbound — general work"} color="#e6a244" />
              <MiniFact label="Cycle mix" value={`${fmtMin(cycleFocus)} work · ${fmtMin(cycleBreak)} free`} color="#4fa39c" />
              <MiniFact label="Drift taps" value={`${timer.state.distractions} this block`} color="#cf6238" />
              <MiniFact
                label="Chain state"
                value={timer.state.finished ? "complete" : timer.running ? "running" : "armed, not started"}
                color={timer.state.finished ? "#85a468" : "#7f8ac4"}
              />
            </ul>

            <div className="flex flex-wrap items-center gap-2">
              <Btn
                size="lg"
                variant="primary"
                onClick={timer.toggle}
                aria-keyshortcuts="Space"
                aria-label={timer.running ? "Pause the current interval" : "Start the current interval"}
                icon={timer.running ? <IconPause className="h-5 w-5" /> : <IconPlay className="h-5 w-5" />}
                className="min-w-[52%] flex-1 md:min-w-[168px] md:flex-none"
              >
                {timer.running ? "Pause" : timer.state.finished ? "Start over" : "Start"}
              </Btn>
              <Btn variant="soft" onClick={timer.skip} aria-keyshortcuts="N" icon={<IconSkip className="h-4 w-4" />}>
                Next interval
              </Btn>
              <Btn variant="outline" onClick={timer.stopAndLog} icon={<IconStop className="h-4 w-4" />}>
                Stop &amp; log
              </Btn>
              <Btn variant="outline" onClick={timer.reset} aria-keyshortcuts="R" icon={<IconReset className="h-4 w-4" />}>
                Reset chain
              </Btn>
              {seg?.kind === "focus" && (
                <Btn
                  variant="danger"
                  onClick={timer.bumpDistraction}
                  icon={<IconGhost className="h-4 w-4" />}
                  aria-label="Record that you got pulled away from this focus block"
                >
                  Got pulled away
                </Btn>
              )}
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <Field
                label="Working on"
                className="min-w-[200px] flex-1"
                hint={boundTask ? "Blocks you finish will be credited to this task." : "Unbound time still counts as work — you just lose the per-task column."}
              >
                <select
                  className="field"
                  value={timer.state.taskId ?? ""}
                  onChange={(e) => timer.setTask(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">— no task (general) —</option>
                  {active.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="New task" className="min-w-[180px] flex-1" error={taskError ?? undefined}>
                <div className="flex gap-2">
                  <input
                    className="field"
                    placeholder="Task name, then Enter"
                    aria-invalid={!!taskError}
                    value={quickTask}
                    onChange={(e) => {
                      setQuickTask(e.target.value);
                      setTaskError(null);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && submitQuickTask()}
                  />
                  <Btn variant="soft" onClick={submitQuickTask} icon={<IconPlus className="h-4 w-4" />} aria-label="Create and bind this task" />
                </div>
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border hairline bg-ink-900/45 px-3 py-2.5">
              <span className="eyebrow">skip the setup?</span>
              {[5, 15, 25, 50].map((m) => (
                <Chip key={m} onClick={() => timer.loadAdhoc(m, Math.max(2, Math.round(m / 5)))} title={`Run a single ${m} minute focus block, then a ${Math.max(2, Math.round(m / 5))} minute break`}>
                  focus {m}m
                </Chip>
              ))}
              <Info text="Quick focus builds a one-block chain (focus then a short break) without touching your saved combinations." />
            </div>
          </div>
        </div>

        {timer.state.finished && (
          <div className="anim-pop mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-moss/45 bg-moss/10 px-4 py-3">
            <p className="flex items-center gap-2.5 text-[13.5px] text-cream">
              <IconCheck className="h-5 w-5 shrink-0 text-moss" />
              <span>
                Chain complete — <b>{fmtMin(cycleFocus)}</b> of work and <b>{fmtMin(cycleBreak)}</b> of recovery are logged.
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" variant="primary" onClick={timer.restartCycle} icon={<IconFlame className="h-4 w-4" />}>
                Run it again
              </Btn>
              <Btn size="sm" variant="outline" onClick={() => p.onGoto("ledger")}>
                Open ledger
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => p.onGoto("calendar")}>
                See the calendar
              </Btn>
            </div>
          </div>
        )}

        {p.verdictSession && (
          <fieldset className="anim-pop mt-4 rounded-xl border hairline bg-ink-850/70 p-4">
            <legend className="px-1 text-[12.5px] font-semibold text-cream-dim">
              Judge the break you just took ({fmtMin(p.verdictSession.actualSeconds / 60)} · {p.verdictSession.label})
            </legend>
            <p className="text-[12.5px] text-cream-mute">
              Only “wasted” moves hours into your waste column — be honest, this is the whole point of the ledger.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <VerdictBtn color="#85a468" icon={<IconLeaf className="h-4 w-4" />} label="Recharged" onClick={() => p.onVerdict(p.verdictSession!.id, "restored", null)} />
              <VerdictBtn color="#9a9187" icon={<IconWave className="h-4 w-4" />} label="Neutral" onClick={() => p.onVerdict(p.verdictSession!.id, "neutral", null)} />
              <VerdictBtn color="#cf6238" icon={<IconGhost className="h-4 w-4" />} label="Wasted it" onClick={() => p.onVerdict(p.verdictSession!.id, "wasted", freeTag)} />
              <Btn size="sm" variant="ghost" onClick={p.onDismissVerdict}>
                Decide later
              </Btn>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="eyebrow">if wasted, tag the reason:</span>
              {["Doomscroll", "Random browsing", "News", "Long chat", "Context switching"].map((t) => (
                <Chip key={t} active={freeTag === t} color="#cf6238" onClick={() => setFreeTag(t)}>
                  {t}
                </Chip>
              ))}
            </div>
          </fieldset>
        )}
      </Panel>

      <div className="flex flex-col gap-4">
        <Panel
          eyebrow="today so far"
          title="Time split"
          right={
            <Btn size="sm" variant="ghost" onClick={p.onHelp}>
              what do these mean?
            </Btn>
          }
        >
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="mono text-[clamp(2.1rem,10vw,2.6rem)] font-bold leading-none text-amber tick-shadow">{fmtMin(p.today.focus)}</div>
              <p className="mt-1 text-[12.5px] text-cream-mute">
                of {fmtMin(p.goalMin)} goal · {Math.round(focusPct * 100)}% there
              </p>
            </div>
            <div className="text-right">
              <div className="mono text-[clamp(1.15rem,5vw,1.375rem)] font-bold text-rust">{fmtMin(p.today.waste)}</div>
              <p className="text-[12px] text-cream-mute">wasted</p>
            </div>
          </div>

          <div
            role="img"
            aria-label={`Today: ${fmtMin(p.today.focus)} work, ${fmtMin(restGood)} recovery, ${fmtMin(p.today.waste)} wasted, ${fmtMin(p.today.leak)} leaked from dropped blocks.`}
            className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-cream/10"
          >
            {span > 0 ? (
              <>
                <span aria-hidden style={{ width: `${(p.today.focus / span) * 100}%`, background: "#e6a244" }} />
                <span aria-hidden style={{ width: `${(restGood / span) * 100}%`, background: "#4fa39c" }} />
                <span aria-hidden style={{ width: `${(p.today.waste / span) * 100}%`, background: "#cf6238" }} />
                <span aria-hidden style={{ width: `${(p.today.leak / span) * 100}%`, background: "#7f8ac4" }} />
              </>
            ) : (
              <span aria-hidden className="m-auto px-2 text-[11.5px] text-cream-mute">nothing logged yet today</span>
            )}
          </div>

          <ul className="mt-3 grid grid-cols-3 gap-2 text-center" aria-label="Today breakdown">
            <Legend color="#e6a244" label="work" value={fmtMin(p.today.focus)} />
            <Legend color="#4fa39c" label="recovery" value={fmtMin(restGood)} />
            <Legend color="#cf6238" label="wasted" value={fmtMin(p.today.waste)} />
          </ul>

          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[12px] text-cream-mute">
              <span className="eyebrow">daily goal progress</span>
              <span className="mono">
                {p.today.completed} finished · {p.today.distractions} drift taps ·{" "}
                <Info text="Leaked minutes are focus blocks you started but abandoned before the timer ended." />
                {fmtMin(p.today.leak)} leaked
              </span>
            </div>
            <Meter value={focusPct} color={focusPct >= 1 ? "#85a468" : "#e6a244"} height={9} label="Daily work goal progress" text={`${Math.round(focusPct * 100)} percent of ${fmtMin(p.goalMin)}`} />
          </div>
        </Panel>

        <Panel eyebrow="the rest of the chain" title="Up next">
          {upcoming.length === 0 ? (
            <p className="text-[13px] text-cream-mute">
              Nothing queued — you are at the last interval of this combination. Press “Run it again” or load another chain.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {upcoming.map((s, i) => {
                const meta = KIND_META[s.kind];
                return (
                  <li key={s.index} className="lift flex items-center justify-between gap-3 rounded-lg border hairline px-3 py-2.5 hover:border-cream/25">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="mono text-[11.5px] text-cream-mute">+{i + 1}</span>
                      <span aria-hidden className="h-3 w-3 shrink-0 rounded-sm" style={{ background: meta.color }} />
                      <span className="truncate text-[13.5px] text-cream-dim">{s.label}</span>
                      <Tag color={meta.color}>{meta.short}</Tag>
                    </span>
                    <span className="mono shrink-0 text-[12.5px]" style={{ color: meta.color }}>
                      {s.minutes}m
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          eyebrow="stopwatch"
          title="Free-run capture"
          right={<Tag color={freeQuality === "wasted" ? "#cf6238" : freeQuality === "restored" ? "#85a468" : "#9a9187"}>{WORD[freeQuality]}</Tag>}
        >
          <p className="text-[12.5px] text-cream-mute">
            Unplanned chunk of the day? Start the counter now, stop it when you are back, and it lands in the ledger with
            your verdict — no timer chain needed.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span aria-live="off" className="mono text-[30px] font-bold leading-none text-clay">
              {clockFromMs(p.stopwatch.elapsedMs)}
            </span>
            <div className="ml-auto flex gap-2">
              {!p.stopwatch.running ? (
                <Btn variant="primary" size="sm" onClick={p.stopwatch.start} icon={<IconPlay className="h-4 w-4" />}>
                  Count
                </Btn>
              ) : (
                <Btn variant="soft" size="sm" onClick={p.stopwatch.pause} icon={<IconPause className="h-4 w-4" />}>
                  Hold
                </Btn>
              )}
              <Btn variant="outline" size="sm" onClick={freeRunStop} icon={<IconCheck className="h-4 w-4" />}>
                Log it
              </Btn>
            </div>
          </div>
          <Field as="group" label="Was it rest or waste?" className="mt-3">
            <div className="flex flex-wrap gap-1.5">
              {(["wasted", "neutral", "restored"] as Verdict[]).map((q) => (
                <Chip key={String(q)} active={freeQuality === q} color={q === "wasted" ? "#cf6238" : q === "restored" ? "#85a468" : "#9a9187"} onClick={() => setFreeQuality(q)}>
                  {WORD[q]}
                </Chip>
              ))}
            </div>
          </Field>
          {freeQuality === "wasted" && (
            <Field as="group" label="Reason tag" className="mt-2">
              <div className="flex flex-wrap gap-1.5">
                {["Doomscroll", "Random browsing", "Video / streaming", "Gaming", "News"].map((t) => (
                  <Chip key={t} active={freeTag === t} color="#cf6238" onClick={() => setFreeTag(t)}>
                    {t}
                  </Chip>
                ))}
              </div>
            </Field>
          )}
          {logFlash && (
            <p role="status" className="anim-pop mono mt-3 flex items-center gap-2 rounded-lg border border-moss/45 bg-moss/10 px-3 py-2 text-[12.5px] text-cream">
              <IconBolt className="h-4 w-4 shrink-0 text-moss" /> {logFlash}
            </p>
          )}
        </Panel>

        <Panel
          eyebrow="when time lapses"
          title="Alert tones"
          right={
            <Btn size="sm" variant="ghost" onClick={p.onOpenSounds}>
              Change
            </Btn>
          }
        >
          <ul className="flex flex-col gap-2">
            {(
              [
                { label: "Work block ends", id: p.settings.toneFocus, color: "#e6a244", role: "focus" as const },
                { label: "Break ends", id: p.settings.toneBreak, color: "#4fa39c", role: "break" as const },
                { label: "Chain complete", id: p.settings.toneCycle, color: "#7f8ac4", role: "cycle" as const },
              ]
            ).map((row) => (
              <li key={row.role} className="flex items-center justify-between gap-3 rounded-lg border hairline bg-ink-900/45 px-3 py-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: row.color }} />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] text-cream-dim">{row.label}</span>
                    <span className="mono block truncate text-[12px]" style={{ color: row.color }}>
                      {toneById(row.id).name}
                    </span>
                  </span>
                </span>
                <Btn
                  size="sm"
                  variant="outline"
                  onClick={() => playAlert(row.role, p.settings)}
                  aria-label={`Preview the ${toneById(row.id).name} tone`}
                >
                  ♪
                </Btn>
              </li>
            ))}
          </ul>
          <div className="mono mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-cream-mute">
            <span>{p.settings.sound ? "sound on" : "muted — visual only"}</span>
            <span>volume {Math.round(p.settings.volume * 100)}%</span>
            {p.settings.toneRandom && <span className="text-amber">random each time</span>}
            {p.settings.haptics && <span>· vibrate on</span>}
          </div>
          <Btn size="sm" variant="soft" className="mt-3 w-full" onClick={() => SLOTS_AUDITION.forEach((r, i) => window.setTimeout(() => playAlert(r, p.settings), i * 900))}>
            Audition my set
          </Btn>
        </Panel>

        <Panel eyebrow="reading the console" title="Shortcuts">
          <p className="mono text-[12.5px] leading-relaxed text-cream-mute">
            <Kbd>space</Kbd> start / pause · <Kbd>n</Kbd> next interval · <Kbd>r</Kbd> reset chain · <Kbd>t</Kbd> preview
            alert tone · <Kbd>1</Kbd>–<Kbd>6</Kbd> switch sections · <Kbd>?</Kbd> guide
          </p>
          <p className="mt-2 text-[12.5px] text-cream-mute">
            Skipped and stopped blocks are still logged as partial, so the ledger matches what really happened.
          </p>
          <Btn size="sm" variant="ghost" className="mt-3" onClick={p.onHelp}>
            Open the full guide
          </Btn>
        </Panel>
      </div>
    </div>
  );
}

function MiniFact({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <li className="rounded-lg border hairline bg-ink-900/50 px-3 py-2.5">
      <span className="eyebrow">{label}</span>
      <span className="mt-0.5 block truncate text-[13px] font-semibold" style={{ color }}>
        {value}
      </span>
    </li>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <li className="rounded-lg border hairline px-2 py-2">
      <span className="flex items-center justify-center gap-1.5">
        <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
        <span className="eyebrow">{label}</span>
      </span>
      <span className="mono mt-0.5 block text-[13px] font-semibold text-cream-dim">{value}</span>
    </li>
  );
}

function VerdictBtn({ color, label, icon, onClick }: { color: string; label: string; icon: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{ borderColor: `${color}66`, color, background: `${color}1a` }}
      className="lift inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-[13.5px] font-semibold hover:brightness-125"
    >
      {icon}
      {label}
    </button>
  );
}
