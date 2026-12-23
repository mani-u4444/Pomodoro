"use client";

import { useMemo, useState } from "react";
import { IconBolt, IconChart, IconFlame, IconGhost, IconLeaf } from "./icons";
import { BigStat, Info, Panel, Segmented, SrOnly, Tag, cx } from "./ui";
import { CATEGORY_META, type Session, type Task, type TaskCategory } from "@/lib/types";
import { addDays, dateKey, dayAggregates, fmtMin, humanDay, keyToDate, startOfDay, streaks } from "@/lib/utils";

const RANGES = [
  { value: 7, label: "7 days" },
  { value: 14, label: "14 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

export default function Insights({
  sessions,
  tasks,
  routines,
  goalMin,
}: {
  sessions: Session[];
  tasks: Task[];
  routines: { id: number; name: string }[];
  goalMin: number;
}) {
  const [days, setDays] = useState(14);

  const range = useMemo(() => {
    const from = startOfDay(addDays(new Date(), -(days - 1))).getTime();
    return sessions.filter((s) => new Date(s.startedAt).getTime() >= from);
  }, [sessions, days]);

  const aggs = useMemo(() => dayAggregates(range), [range]);
  const st = useMemo(() => streaks(aggs), [aggs]);

  const series = useMemo(() => {
    const out: { key: string; focus: number; brk: number; waste: number; leak: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const k = dateKey(addDays(startOfDay(new Date()), -i));
      const a = aggs.get(k);
      out.push({
        key: k,
        focus: a?.focus ?? 0,
        brk: Math.max(0, (a?.brk ?? 0) - (a?.waste ?? 0)),
        waste: a?.waste ?? 0,
        leak: a?.leak ?? 0,
      });
    }
    return out;
  }, [aggs, days]);
  const seriesMax = Math.max(60, ...series.map((s) => s.focus + s.brk + s.waste + s.leak));

  const totals = range.reduce(
    (acc, s) => {
      const m = s.actualSeconds / 60;
      if (s.kind === "focus") {
        acc.focus += m;
        acc.blocks += 1;
        acc.distract += s.distractions || 0;
        if (m > acc.longest) acc.longest = m;
        if (!s.completed) acc.dropped += 1;
      } else {
        acc.brk += m;
        if (s.quality === "wasted") acc.waste += m;
      }
      return acc;
    },
    { focus: 0, brk: 0, waste: 0, blocks: 0, dropped: 0, distract: 0, longest: 0 },
  );

  const activeDayCount = series.filter((s) => s.focus >= 15).length;
  const perDay = activeDayCount ? totals.focus / activeDayCount : 0;
  const wasteShare = totals.focus + totals.brk ? totals.waste / (totals.focus + totals.brk) : 0;
  const completion = totals.blocks ? (totals.blocks - totals.dropped) / totals.blocks : 0;
  const goalHit = series.filter((s) => s.focus >= goalMin).length;

  const byCategory = useMemo(() => {
    const taskCat = new Map(tasks.map((t) => [t.id, t.category as TaskCategory]));
    const m = new Map<string, { min: number; waste: number }>();
    for (const s of range) {
      const key = s.taskId ? CATEGORY_META[taskCat.get(s.taskId) ?? "other"].name : "Unbound";
      const cur = m.get(key) ?? { min: 0, waste: 0 };
      if (s.kind === "focus") cur.min += s.actualSeconds / 60;
      else if (s.quality === "wasted") cur.waste += s.actualSeconds / 60;
      m.set(key, cur);
    }
    return [...m.entries()].sort((a, b) => b[1].min - a[1].min);
  }, [range, tasks]);
  const catMax = Math.max(30, ...byCategory.map(([, v]) => v.min));

  const byTask = useMemo(() => {
    const f = new Map<number, number>();
    const w = new Map<number, number>();
    for (const s of range) {
      if (!s.taskId) continue;
      if (s.kind === "focus") f.set(s.taskId, (f.get(s.taskId) ?? 0) + s.actualSeconds / 60);
      else if (s.quality === "wasted") w.set(s.taskId, (w.get(s.taskId) ?? 0) + s.actualSeconds / 60);
    }
    return [...f.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, min]) => ({ id, min, waste: w.get(id) ?? 0 }));
  }, [range]);
  const taskMax = Math.max(30, ...byTask.map((t) => t.min));

  const wasteTags = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of range) {
      if (s.kind === "focus" || s.quality !== "wasted") continue;
      const key = s.tag || "Untagged drift";
      m.set(key, (m.get(key) ?? 0) + s.actualSeconds / 60);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
  }, [range]);
  const tagMax = Math.max(10, ...wasteTags.map(([, v]) => v));
  const wasteTagTotal = wasteTags.reduce((a, [, v]) => a + v, 0);

  const routineUse = useMemo(() => {
    const m = new Map<number, { runs: number; min: number }>();
    for (const s of range) {
      if (!s.routineId) continue;
      const cur = m.get(s.routineId) ?? { runs: 0, min: 0 };
      cur.runs += 1;
      if (s.kind === "focus") cur.min += s.actualSeconds / 60;
      m.set(s.routineId, cur);
    }
    return [...m.entries()].sort((a, b) => b[1].runs - a[1].runs).slice(0, 4);
  }, [range]);

  const bestDay = useMemo(() => series.reduce((best, s) => (!best || s.focus > best.focus ? s : best), series[0]), [series]);
  const chartSummary = series
    .map((s) => `${humanDay(s.key)}: ${fmtMin(s.focus)} work, ${fmtMin(s.waste)} wasted`)
    .join("; ");

  return (
    <div className="flex flex-col gap-4">
      <Panel
        eyebrow="insights"
        title="The honest numbers"
        right={<Segmented label="Time window" options={RANGES} value={days} onChange={setDays} className="flex-wrap" />}
      >
        <p className="mb-4 text-[13px] text-cream-mute">
          Everything below covers the last {days} days and reads straight from your ledger — {range.length} entries.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <BigStat
            label="work logged"
            value={fmtMin(totals.focus)}
            sub={`${fmtMin(perDay)} per working day · goal ${fmtMin(goalMin)}`}
            icon={<IconBolt className="h-4 w-4" />}
          />
          <BigStat
            label="recovery logged"
            value={fmtMin(totals.brk)}
            sub={`${Math.round(((totals.brk - totals.waste) / Math.max(1, totals.brk)) * 100)}% of it was deliberate rest`}
            color="#4fa39c"
            icon={<IconLeaf className="h-4 w-4" />}
          />
          <BigStat
            label="wasted / drifting"
            value={fmtMin(totals.waste)}
            sub={`${Math.round(wasteShare * 100)}% of non-work time · ${fmtMin(totals.waste / Math.max(1, days))} per day`}
            color="#cf6238"
            icon={<IconGhost className="h-4 w-4" />}
          />
          <BigStat
            label="blocks finished"
            value={`${Math.round(completion * 100)}%`}
            unit={`of ${totals.blocks}`}
            sub={`${totals.dropped} dropped · ${totals.distract} drift taps · ${goalHit} goal days`}
            color="#7f8ac4"
            icon={<IconChart className="h-4 w-4" />}
          />
        </div>

        <div className="mt-5 rounded-xl border hairline bg-ink-900/45 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="eyebrow flex items-center gap-1.5">
              Daily composition, last {days} days
              <Info text="Each column is one day, stacked: work, deliberate recovery, wasted time, and leaked minutes from blocks you abandoned." />
            </h3>
            <div className="mono flex flex-wrap gap-3 text-[11.5px] text-cream-mute">
              <Legend color="#e6a244" text="work" />
              <Legend color="#4fa39c" text="recovery" />
              <Legend color="#cf6238" text="wasted" />
              <Legend color="#7f8ac4" text="leaked" />
            </div>
          </div>
          <SrOnly>Bar chart summary — {chartSummary}</SrOnly>
          <div aria-hidden className="mt-4 flex h-[160px] items-end gap-[3px]">
            {series.map((s) => {
              const total = s.focus + s.brk + s.waste + s.leak;
              const h = (total / seriesMax) * 100;
              return (
                <div key={s.key} className="group relative flex flex-1 flex-col justify-end">
                  <div
                    className="flex w-full flex-col-reverse overflow-hidden rounded-t-[4px] transition-all duration-300 group-hover:brightness-125"
                    style={{ height: `${Math.max(2, h)}%` }}
                  >
                    {s.focus > 0 && <div style={{ flex: s.focus, background: "#e6a244" }} />}
                    {s.brk > 0 && <div style={{ flex: s.brk, background: "#4fa39c" }} />}
                    {s.waste > 0 && <div style={{ flex: s.waste, background: "#cf6238" }} />}
                    {s.leak > 0 && <div style={{ flex: s.leak, background: "#7f8ac4" }} />}
                  </div>
                  <div className="mono mt-1.5 text-center text-[11px] text-cream-mute group-hover:text-cream">
                    {days <= 14 ? keyToDate(s.key).getDate() : ""}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mono mt-2 flex flex-wrap justify-between gap-2 text-[11.5px] text-cream-mute">
            <span>{series[0] ? humanDay(series[0].key) : ""}</span>
            <span>
              best: {bestDay ? `${humanDay(bestDay.key)} · ${fmtMin(bestDay.focus)}` : "—"} · current streak {st.current}d ·
              best {st.best}d
            </span>
            <span>today</span>
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel eyebrow="by task" title="Where the work went">
          {byTask.length === 0 ? (
            <p className="text-[13px] text-cream-mute">
              No task-bound hours in this window. Bind a task in the console before you press Start and it will show up
              here.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {byTask.map((t) => {
                const task = tasks.find((x) => x.id === t.id);
                return (
                  <li key={t.id}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13.5px] text-cream">{task?.name ?? "deleted task"}</span>
                      <span className="mono shrink-0 text-[12.5px] text-amber">
                        {fmtMin(t.min)}
                        {t.waste > 0 && <span className="text-rust"> · −{fmtMin(t.waste)}</span>}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-cream/10">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{ width: `${(t.min / taskMax) * 100}%`, background: task?.color || "#e6a244" }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel eyebrow="by kind of work" title="Category mix">
          <ul className="flex flex-col gap-3">
            {byCategory.slice(0, 7).map(([name, v]) => (
              <li key={name}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13.5px] text-cream-dim">{name}</span>
                  <span className="mono text-[12.5px] text-cream-mute">
                    {fmtMin(v.min)}
                    {v.waste > 0 && <span className="text-rust"> · −{fmtMin(v.waste)}</span>}
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-cream/10">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(v.min / catMax) * 100}%`, background: "#e6a244" }} />
                </div>
              </li>
            ))}
            {!byCategory.length && <li className="text-[13px] text-cream-mute">Nothing logged yet.</li>}
          </ul>
        </Panel>

        <Panel eyebrow="drift report" title="What ate the time" right={<Tag color="#cf6238">{fmtMin(wasteTagTotal)}</Tag>}>
          {wasteTags.length === 0 ? (
            <p className="text-[13px] text-cream-mute">
              Zero hours marked as wasted. Either that is real discipline, or the break verdicts are not being answered —
              the console asks after every finished break.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {wasteTags.map(([tag, min]) => (
                <li key={tag}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13.5px] text-cream-dim">{tag}</span>
                    <span className="mono shrink-0 text-[12.5px] text-rust">{fmtMin(min)}</span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-cream/10">
                    <div className={cx("h-full rounded-full transition-all duration-700")} style={{ width: `${(min / tagMax) * 100}%`, background: "#cf6238" }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mono mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border hairline bg-ink-900/50 px-3 py-2.5 text-[12.5px] text-cream-mute">
            <IconFlame className="h-4 w-4 shrink-0 text-amber" aria-hidden />
            longest single block <span className="text-cream">{fmtMin(totals.longest)}</span> ·
            <Info text="Dropped blocks are focus intervals you stopped early. Their unplanned remainder is counted as leaked, not wasted." />
            <span className="text-cream">{totals.dropped}</span> dropped
          </p>
        </Panel>
      </div>

      <Panel eyebrow="which chains you actually run" title="Routine usage">
        {routineUse.length === 0 ? (
          <p className="text-[13px] text-cream-mute">
            No routine-driven sessions in this window yet. Load a combination in the console and every finished interval
            gets attributed to it here.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {routineUse.map(([id, v]) => (
              <li key={id} className="rounded-xl border hairline bg-ink-900/45 p-4">
                <span className="block text-[14px] font-semibold text-cream">
                  {routines.find((r) => r.id === id)?.name ?? "deleted combination"}
                </span>
                <span className="mono mt-2 flex items-baseline gap-2">
                  <span className="text-[22px] font-bold text-amber">{v.runs}</span>
                  <span className="text-[12px] text-cream-mute">intervals run</span>
                </span>
                <span className="mono mt-1 block text-[12.5px] text-cream-mute">{fmtMin(v.min)} of work came from it</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {text}
    </span>
  );
}
