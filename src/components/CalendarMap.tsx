"use client";

import { useMemo, useState } from "react";
import { IconChevron, IconFlame, IconCalendar } from "./icons";
import { Btn, Info, Panel, SrOnly, Tag, cx } from "./ui";
import type { Session } from "@/lib/types";
import {
  addDays,
  dateKey,
  dayAggregates,
  fmtMin,
  humanDay,
  keyToDate,
  monthGrid,
  startOfDay,
  streaks,
  type DayAgg,
} from "@/lib/utils";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CalendarMap({
  sessions,
  dayKey,
  onSelectDay,
  goalMin,
}: {
  sessions: Session[];
  dayKey: string;
  onSelectDay: (k: string) => void;
  goalMin: number;
}) {
  const anchor = keyToDate(dayKey);
  const [cursor, setCursor] = useState({ y: anchor.getFullYear(), m: anchor.getMonth() });

  const aggs = useMemo(() => dayAggregates(sessions), [sessions]);
  const cells = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);
  const monthKeys = useMemo(() => cells.filter((c) => c.inMonth), [cells]);
  const monthDays = useMemo(
    () => monthKeys.map((c) => aggs.get(c.key)).filter(Boolean) as DayAgg[],
    [monthKeys, aggs],
  );
  const monthFocus = monthDays.reduce((a, d) => a + d.focus, 0);
  const monthWaste = monthDays.reduce((a, d) => a + d.waste, 0);
  const monthBreak = monthDays.reduce((a, d) => a + d.brk, 0);
  const activeDays = monthDays.filter((d) => d.focus >= 15).length;
  const peak = Math.max(60, ...monthDays.map((d) => d.focus));
  const st = useMemo(() => streaks(aggs), [aggs]);
  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const weekdayAvg = useMemo(() => {
    const sums = Array(7).fill(0) as number[];
    const counts = Array(7).fill(0) as number[];
    for (const c of monthKeys) {
      const idx = (c.date.getDay() + 6) % 7;
      sums[idx] += aggs.get(c.key)?.focus ?? 0;
      counts[idx] += 1;
    }
    return sums.map((s, i) => s / Math.max(1, counts[i]));
  }, [monthKeys, aggs]);
  const wdMax = Math.max(30, ...weekdayAvg);

  const hourHeat = useMemo(() => {
    const h = Array(24).fill(0) as number[];
    for (const c of monthKeys) {
      for (const s of aggs.get(c.key)?.entries ?? []) {
        if (s.kind === "focus") h[new Date(s.startedAt).getHours()] += s.actualSeconds / 60;
      }
    }
    return h;
  }, [monthKeys, aggs]);
  const hourMax = Math.max(30, ...hourHeat);
  const peakHour = hourHeat.indexOf(Math.max(...hourHeat));

  const ribbon = useMemo(() => {
    const today = startOfDay(new Date());
    const thisMonday = addDays(today, -((today.getDay() + 6) % 7));
    const cols: { key: string; agg?: DayAgg; future: boolean }[][] = [];
    for (let w = 11; w >= 0; w--) {
      const colStart = addDays(thisMonday, -w * 7);
      const col = [];
      for (let d = 0; d < 7; d++) {
        const day = addDays(colStart, d);
        const k = dateKey(day);
        col.push({ key: k, agg: aggs.get(k), future: day.getTime() > today.getTime() });
      }
      cols.push(col);
    }
    return cols;
  }, [aggs]);
  const ribbonMax = Math.max(60, ...monthDays.map((d) => d.focus));

  const goMonth = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel
        eyebrow="calendar tracking"
        title={monthName}
        right={
          <div role="group" aria-label="Change month" className="flex items-center gap-1">
            <Btn size="sm" variant="ghost" onClick={() => goMonth(-1)} aria-label={`Previous month`}>
              <IconChevron className="h-4 w-4 rotate-180" aria-hidden />
            </Btn>
            <Btn
              size="sm"
              variant="outline"
              onClick={() => {
                const n = new Date();
                setCursor({ y: n.getFullYear(), m: n.getMonth() });
                onSelectDay(dateKey(n));
              }}
            >
              This month
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => goMonth(1)} aria-label="Next month">
              <IconChevron className="h-4 w-4" aria-hidden />
            </Btn>
          </div>
        }
      >
        <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-cream-mute">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-3 rounded-sm bg-amber/70" /> darker cell = more focus time
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-3 rounded-sm bg-rust/80" /> rust sliver = wasted share
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="flex gap-[2px]">
              <span className="h-1.5 w-1.5 rounded-full bg-cream/70" />
              <span className="h-1.5 w-1.5 rounded-full bg-cream/70" />
            </span>
            number of dots = logged sessions
          </span>
          <button className="underline decoration-dotted underline-offset-4 hover:text-amber" onClick={() => onSelectDay(dateKey(new Date()))}>
            jump to today
          </button>
        </p>

        <div className="grid grid-cols-[34px_minmax(0,1fr)] gap-1.5">
          <span />
          <div role="row" className="grid grid-cols-7 gap-1.5">
            {WEEK.map((w) => (
              <span key={w} className="mono text-center text-[11.5px] uppercase tracking-[0.1em] text-cream-mute">
                {w}
              </span>
            ))}
          </div>
          <SrOnly>Work hours</SrOnly>
          <div role="grid" aria-label={`Work recorded in ${monthName}`} className="grid grid-cols-7 gap-1.5">
            {cells.map((c) => {
              const a = aggs.get(c.key);
              const focus = a?.focus ?? 0;
              const waste = a?.waste ?? 0;
              const lvl = focus / peak;
              const isToday = c.key === dateKey(new Date());
              const isSel = c.key === dayKey;
              return (
                <button
                  key={c.key}
                  role="gridcell"
                  onClick={() => onSelectDay(c.key)}
                  aria-current={isSel ? "date" : isToday ? "true" : undefined}
                  aria-label={`${c.date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}: ${
                    focus > 0 ? `${fmtMin(focus)} of work` : "no work"
                  }${waste > 0 ? `, ${fmtMin(waste)} wasted` : ""}${c.inMonth ? "" : " (outside this month)"}`}
                  title={`${humanDay(c.key)} — ${fmtMin(focus)} work · ${fmtMin(waste)} wasted`}
                  className={cx(
                    "group relative aspect-square overflow-hidden rounded-lg border p-1.5 text-left transition-all duration-200",
                    !c.inMonth && "opacity-35",
                    isSel ? "border-amber ring-1 ring-amber/40" : "hairline hover:-translate-y-0.5 hover:border-cream/35",
                  )}
                  style={{
                    background:
                      focus > 0
                        ? `linear-gradient(160deg, rgba(230,162,68,${0.1 + lvl * 0.62}), rgba(230,162,68,${0.04 + lvl * 0.3}))`
                        : "rgba(244,236,224,0.03)",
                  }}
                >
                  <span className={cx("mono text-[12px]", isToday ? "font-bold text-amber" : "text-cream-mute group-hover:text-cream-dim")}>
                    {c.date.getDate()}
                  </span>
                  {focus >= 20 && (
                    <span aria-hidden className="mono absolute bottom-[15px] left-1.5 text-[11px] font-semibold text-cream">
                      {fmtMin(focus, true)}
                    </span>
                  )}
                  {(a?.sessions ?? 0) > 0 && (
                    <span aria-hidden className="absolute bottom-1 left-1.5 flex flex-wrap gap-[2px]">
                      {Array.from({ length: Math.min(4, Math.ceil((a?.sessions ?? 0) / 2)) }).map((_, i) => (
                        <span key={i} className="h-1 w-1 rounded-full bg-cream/70" />
                      ))}
                    </span>
                  )}
                  {waste > 5 && (
                    <span
                      aria-hidden
                      className="absolute bottom-0 right-0 h-[6px]"
                      style={{ width: `${Math.min(100, (waste / Math.max(focus, waste)) * 100)}%`, background: "#cf6238" }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div>
            <h3 className="eyebrow mb-2 flex items-center gap-1.5">
              Average work by weekday
              <Info text="Focus minutes per weekday, averaged over the days of this month. Tells you which days you actually show up." />
            </h3>
            <div role="img" aria-label={weekdayAvg.map((v, i) => `${WEEK[i]} ${fmtMin(v)}`).join(", ")} className="flex h-24 items-end gap-1.5">
              {weekdayAvg.map((v, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                  <div
                    aria-hidden
                    className="w-full rounded-t transition-all duration-500 hover:opacity-80"
                    style={{ height: `${Math.max(4, (v / wdMax) * 72)}px`, background: v > 0 ? "#e6a244" : "rgba(244,236,224,0.12)" }}
                  />
                  <span className="mono text-[11px] text-cream-mute">{WEEK[i].slice(0, 2)}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="eyebrow mb-2 flex items-center gap-1.5">
              When you actually work
              <Info text="Total focus minutes by the hour of day, this month. Your strongest hours usually stand out." />
            </h3>
            <div role="img" aria-label={`Focus by hour: peak around ${peakHour}:00 with ${fmtMin(hourHeat[peakHour] ?? 0)}`} className="flex h-24 items-end gap-[3px]">
              {hourHeat.map((v, i) => (
                <div
                  key={i}
                  aria-hidden
                  title={`${i}:00 — ${fmtMin(v)}`}
                  className="flex-1 rounded-t transition-all duration-500 hover:opacity-80"
                  style={{
                    height: `${Math.max(3, (v / hourMax) * 72)}px`,
                    background: v > 0 ? `rgba(79,163,156,${0.35 + (v / hourMax) * 0.65})` : "rgba(244,236,224,0.09)",
                  }}
                />
              ))}
            </div>
            <div className="mono mt-1.5 flex justify-between text-[11px] text-cream-mute">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:00</span>
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-xl border hairline bg-ink-900/45 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="eyebrow">12 week ribbon</h3>
            <p className="mono text-[11.5px] text-cream-mute">columns are weeks · top row is Monday · rust corner = waste</p>
          </div>
          <div className="mt-3 flex gap-[3px] overflow-x-auto pb-1">
            {ribbon.map((col, ci) => (
              <div key={ci} className="flex flex-col gap-[3px]">
                {col.map((d) => {
                  const f = d.agg?.focus ?? 0;
                  const w = d.agg?.waste ?? 0;
                  return (
                    <button
                      key={d.key}
                      onClick={() => {
                        const dt = keyToDate(d.key);
                        setCursor({ y: dt.getFullYear(), m: dt.getMonth() });
                        onSelectDay(d.key);
                      }}
                      aria-label={`${d.key}: ${f > 0 ? `${fmtMin(f)} work` : "no work"}${w > 0 ? `, ${fmtMin(w)} wasted` : ""}`}
                      title={`${humanDay(d.key)} — ${fmtMin(f)} work · ${fmtMin(w)} wasted`}
                      className={cx("h-4 w-4 rounded-[3px] transition-transform hover:scale-125", d.future && "opacity-25")}
                      style={{
                        background: f > 0 ? `rgba(230,162,68,${0.15 + Math.min(1, f / ribbonMax) * 0.8})` : "rgba(244,236,224,0.07)",
                        boxShadow: w > 20 ? "inset -4px -4px 0 rgba(207,98,56,0.9)" : undefined,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <div className="flex flex-col gap-4">
        <Panel eyebrow="month totals" title={`${monthName} summary`} right={<IconCalendar className="h-4 w-4 text-cream-mute" aria-hidden />}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="mono text-[clamp(2rem,9vw,2.4rem)] font-bold leading-none text-amber tick-shadow">{fmtMin(monthFocus)}</div>
              <p className="mt-1 text-[12.5px] text-cream-mute">
                across {activeDays} working day{activeDays === 1 ? "" : "s"} · {fmtMin(activeDays ? monthFocus / activeDays : 0)} average
              </p>
            </div>
            <Tag color="#cf6238">− {fmtMin(monthWaste)} wasted</Tag>
          </div>

          <div className="mt-4 flex flex-col gap-3">
            <Row label="work" value={fmtMin(monthFocus)} pct={monthFocus / Math.max(1, monthFocus + monthBreak + monthWaste)} color="#e6a244" />
            <Row
              label="deliberate recovery"
              value={fmtMin(Math.max(0, monthBreak - monthWaste))}
              pct={Math.max(0, monthBreak - monthWaste) / Math.max(1, monthFocus + monthBreak + monthWaste)}
              color="#4fa39c"
            />
            <Row label="wasted" value={fmtMin(monthWaste)} pct={monthWaste / Math.max(1, monthFocus + monthBreak + monthWaste)} color="#cf6238" />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border hairline bg-ink-900/50 px-3 py-2.5">
              <span className="eyebrow">current streak</span>
              <span className="mono mt-0.5 flex items-center gap-1.5 text-[18px] font-bold text-moss">
                <IconFlame className="h-4 w-4" aria-hidden /> {st.current}d
              </span>
            </div>
            <div className="rounded-lg border hairline bg-ink-900/50 px-3 py-2.5">
              <span className="eyebrow">best streak</span>
              <span className="mono mt-0.5 text-[18px] font-bold text-cream">{st.best}d</span>
            </div>
          </div>
          <p className="mt-3 text-[12.5px] text-cream-mute">
            A streak day needs 25+ minutes of real focus. Your goal of {fmtMin(goalMin)} a day is a separate bar in the
            console.
          </p>
        </Panel>

        <Panel eyebrow="selected day" title={humanDay(dayKey)}>
          {(() => {
            const a = aggs.get(dayKey);
            if (!a)
              return (
                <p className="text-[13px] text-cream-mute">
                  Nothing logged on this day. Open the ledger and press “Log time” to backfill it.
                </p>
              );
            return (
              <ul className="flex flex-col gap-2.5">
                <DayLine label="focus" value={fmtMin(a.focus)} color="#e6a244" />
                <DayLine label="breaks" value={fmtMin(a.brk)} color="#4fa39c" />
                <DayLine label="wasted" value={fmtMin(a.waste)} color="#cf6238" />
                <DayLine label="leaked from dropped blocks" value={fmtMin(a.leak)} color="#7f8ac4" />
                <DayLine label="drift taps" value={String(a.distractions)} color="#b58a6a" />
                <DayLine
                  label="span of the day"
                  value={
                    a.firstStart && a.lastEnd
                      ? `${new Date(a.firstStart).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} → ${new Date(
                          a.lastEnd,
                        ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                      : "—"
                  }
                  color="#ddd2c3"
                />
              </ul>
            );
          })()}
        </Panel>
      </div>
    </div>
  );
}

function Row({ label, value, pct, color }: { label: string; value: string; pct: number; color: string }) {
  return (
    <div>
      <div className="mono flex justify-between text-[12.5px]">
        <span className="text-cream-mute">{label}</span>
        <span style={{ color }}>{value}</span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-cream/10">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, pct * 100)}%`, background: color }} />
      </div>
    </div>
  );
}

function DayLine({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <li className="flex items-center justify-between gap-3 border-b hairline pb-2 last:border-0">
      <span className="text-[13px] text-cream-dim">{label}</span>
      <span className="mono text-[13.5px] font-semibold" style={{ color }}>
        {value}
      </span>
    </li>
  );
}
