"use client";

import { useState } from "react";
import { IconCheck, IconClose, IconEdit, IconPlay, IconPlus, IconTrash } from "./icons";
import { Btn, Chip, Field, Info, Meter, Panel, SrOnly, Tag, cx } from "./ui";
import { KIND_META, type Routine, type RoutineStep, type StepKind } from "@/lib/types";
import { expandRoutine, fmtMin, routineTotals } from "@/lib/utils";

type Draft = { id: number | null; name: string; description: string; steps: RoutineStep[] };

const emptyDraft = (): Draft => ({
  id: null,
  name: "",
  description: "",
  steps: [
    { kind: "focus", label: "Focus block", minutes: 25, repeat: 1 },
    { kind: "short", label: "Catch breath", minutes: 5, repeat: 1 },
  ],
});

export default function RoutineLab({
  routines,
  activeId,
  onCreate,
  onUpdate,
  onDelete,
  onUse,
}: {
  routines: Routine[];
  activeId: number | null;
  onCreate: (r: { name: string; description: string; steps: RoutineStep[] }) => void;
  onUpdate: (id: number, r: { name: string; description: string; steps: RoutineStep[] }) => void;
  onDelete: (id: number) => void;
  onUse: (r: Routine) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const startEdit = (r: Routine) => {
    setDraft({
      id: r.id,
      name: r.isSystem ? `${r.name} (copy)` : r.name,
      description: r.description ?? "",
      steps: r.steps.map((s) => ({ ...s })),
    });
    setErr(null);
  };

  const setStep = (i: number, patch: Partial<RoutineStep>) =>
    setDraft((d) => (d ? { ...d, steps: d.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) } : d));

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setErr("Give the combination a name so you can find it in the console.");
      return;
    }
    if (!draft.steps.length) {
      setErr("Add at least one interval.");
      return;
    }
    const payload = { name: draft.name.trim(), description: draft.description, steps: draft.steps };
    if (draft.id) onUpdate(draft.id, payload);
    else onCreate(payload);
    setDraft(null);
    setErr(null);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section aria-label="Saved combinations" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-md text-[13px] text-cream-mute">
            A combination is the ordered mix of work and free intervals the console will run. {routines.length} saved —
            presets are marked, and editing one saves a copy of your own.
          </p>
          <Btn size="sm" variant="primary" icon={<IconPlus className="h-4 w-4" />} onClick={() => startEdit({ id: 0, name: "", description: "", steps: emptyDraft().steps } as Routine)}>
            New combination
          </Btn>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
          {routines.map((r) => {
            const t = routineTotals(r.steps);
            const isActive = activeId === r.id;
            return (
              <li key={r.id} className={cx("panel lift p-4 hover:border-cream/25", isActive && "border-amber/60 shadow-[0_0_0_1px_rgba(230,162,68,0.25)]")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15.5px] font-semibold text-cream">{r.name}</h3>
                    <p className="mt-0.5 text-[12.5px] text-cream-mute">{r.description || "your own chain"}</p>
                  </div>
                  <Tag color={r.isSystem ? "#4fa39c" : "#b58a6a"}>{r.isSystem ? "preset" : "yours"}</Tag>
                </div>

                <div role="img" aria-label={`${t.focusCount} work intervals totalling ${fmtMin(t.focusMin)} and ${t.breakCount} breaks totalling ${fmtMin(t.breakMin)}`} className="mt-3 flex h-2.5 overflow-hidden rounded-full">
                  {expandRoutine(r.steps).map((s, i) => (
                    <span
                      key={i}
                      aria-hidden
                      style={{
                        width: `${(s.minutes / (t.totalMin || 1)) * 100}%`,
                        background: KIND_META[s.kind].color,
                        opacity: s.kind === "focus" ? 1 : 0.62,
                      }}
                    />
                  ))}
                </div>

                <p className="mono mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                  <span className="text-amber">{fmtMin(t.focusMin)} work</span>
                  <span className="text-teal">{fmtMin(t.breakMin)} free</span>
                  <span className="text-cream-mute">
                    {t.focusCount}+{t.breakCount} intervals · {fmtMin(t.totalMin)} total
                  </span>
                  <span className="ml-auto text-cream-dim">{Math.round(t.ratio * 100)}% work</span>
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Btn size="sm" variant="primary" icon={<IconPlay className="h-3.5 w-3.5" />} onClick={() => onUse(r)}>
                    Load in console
                  </Btn>
                  <Btn size="sm" variant="outline" icon={<IconEdit className="h-3.5 w-3.5" />} onClick={() => startEdit(r)}>
                    {r.isSystem ? "Copy & edit" : "Edit"}
                  </Btn>
                  {!r.isSystem && (
                    <Btn size="sm" variant="danger" icon={<IconTrash className="h-3.5 w-3.5" />} onClick={() => onDelete(r.id)}>
                      Delete
                    </Btn>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <Panel
        eyebrow={draft ? (draft.id ? `editing · ${routines.find((r) => r.id === draft.id)?.name ?? "combination"}` : "new combination") : "chain builder"}
        title={draft?.name?.trim() ? draft.name : "Compose your intervals"}
        right={
          draft ? (
            <>
              <Btn size="sm" variant="ghost" onClick={() => setDraft(null)} icon={<IconClose className="h-4 w-4" />}>
                Cancel
              </Btn>
              <Btn size="sm" variant="primary" onClick={save} icon={<IconCheck className="h-4 w-4" />}>
                Save combination
              </Btn>
            </>
          ) : (
            <Btn size="sm" variant="soft" onClick={() => startEdit({ id: 0, name: "", description: "", steps: emptyDraft().steps } as Routine)}>
              Start a chain
            </Btn>
          )
        }
      >
        {!draft ? (
          <div className="flex flex-col gap-4">
            <p className="text-[13.5px] text-cream-dim">
              Choose a combination on the left to change it, or start a new chain. Each step can repeat, so{" "}
              <span className="text-amber">25 work / 5 break repeated 4 times, then a 20 minute long break</span> is two
              lines instead of nine.
            </p>
            <ul className="grid gap-3 sm:grid-cols-2">
              <li className="rounded-xl border hairline bg-ink-900/45 p-4">
                <h3 className="text-[14px] font-semibold text-cream">Short and frequent</h3>
                <p className="mt-1 text-[12.5px] text-cream-mute">
                  5 work / 1 break × 8 then 5 long. Good when starting is the hard part.
                </p>
                <div className="mt-3">
                  <ChainPreview steps={[{ kind: "focus", label: "Micro sprint", minutes: 5, repeat: 8 }, { kind: "short", label: "Breathe", minutes: 1, repeat: 8 }, { kind: "long", label: "Stand up", minutes: 5, repeat: 1 }]} />
                </div>
              </li>
              <li className="rounded-xl border hairline bg-ink-900/45 p-4">
                <h3 className="text-[14px] font-semibold text-cream">Long haul</h3>
                <p className="mt-1 text-[12.5px] text-cream-mute">
                  90 work / 20 break × 2. For research, writing and building.
                </p>
                <div className="mt-3">
                  <ChainPreview steps={[{ kind: "focus", label: "Deep run", minutes: 90, repeat: 2 }, { kind: "long", label: "Real break", minutes: 20, repeat: 2 }]} />
                </div>
              </li>
            </ul>
            <p className="text-[12.5px] text-cream-mute">
              Tip: the mix ratio matters more than the names — a chain that is 90% work usually breaks by the fourth
              interval.
            </p>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" required>
                <input className="field" value={draft.name} placeholder="Morning sprint 12/3" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </Field>
              <Field label="What this chain is for" hint="Optional — shown on the card.">
                <input className="field" value={draft.description} placeholder="reading + note taking" onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </Field>
            </div>

            <Field as="group" label="Add an interval">
              <div className="flex flex-wrap gap-2">
                {(Object.keys(KIND_META) as StepKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        steps: [...draft.steps, { kind: k, label: KIND_META[k].name, minutes: k === "focus" ? 25 : 5, repeat: 1 }],
                      })
                    }
                    style={{ borderColor: `${KIND_META[k].color}66`, color: KIND_META[k].color }}
                    className="lift rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold hover:brightness-125"
                  >
                    + {KIND_META[k].name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      steps: [
                        ...draft.steps,
                        { kind: "focus", label: "Focus block", minutes: 25, repeat: 1 },
                        { kind: "short", label: "Catch breath", minutes: 5, repeat: 1 },
                      ],
                    })
                  }
                  className="lift rounded-full border border-cream/25 px-3.5 py-1.5 text-[12.5px] font-semibold text-cream-dim hover:bg-cream/8"
                >
                  + work/break pair
                </button>
              </div>
            </Field>

            <div className="flex flex-col gap-2">
              <div className="mono grid grid-cols-[28px_minmax(0,1.3fr)_minmax(0,1.2fr)_96px_104px_92px] items-center gap-2 px-1 text-[11px] uppercase tracking-[0.1em] text-cream-mute">
                <span aria-hidden>#</span>
                <span>Interval</span>
                <span>Label</span>
                <span>Minutes</span>
                <span>
                  Repeat
                  <Info text="Repeats this single step that many times in a row. Use a work/break pair if you want the two to alternate." />
                </span>
                <span>Move</span>
              </div>
              {draft.steps.map((s, i) => {
                const meta = KIND_META[s.kind];
                return (
                  <div key={i} className="mono grid grid-cols-[28px_minmax(0,1.3fr)_minmax(0,1.2fr)_96px_104px_92px] items-center gap-2 rounded-lg border hairline bg-ink-900/45 p-2">
                    <span aria-hidden className="h-7 w-7 rounded-md text-center text-[12px] leading-7" style={{ background: `${meta.color}26`, color: meta.color }}>
                      {i + 1}
                    </span>
                    <select aria-label={`Interval ${i + 1} type`} className="field !py-1.5 text-[12.5px]" value={s.kind} onChange={(e) => setStep(i, { kind: e.target.value as StepKind })}>
                      {(Object.keys(KIND_META) as StepKind[]).map((k) => (
                        <option key={k} value={k}>
                          {KIND_META[k].name}
                        </option>
                      ))}
                    </select>
                    <input aria-label={`Interval ${i + 1} label`} className="field !py-1.5 text-[12.5px]" value={s.label} onChange={(e) => setStep(i, { label: e.target.value })} />
                    <Stepper label={`Interval ${i + 1} minutes`} value={s.minutes} min={1} max={240} step={5} onChange={(v) => setStep(i, { minutes: v })} />
                    <Stepper label={`Interval ${i + 1} repeat count`} value={s.repeat} min={1} max={24} step={1} onChange={(v) => setStep(i, { repeat: v })} />
                    <div className="flex gap-1">
                      <IconBtn label={`Move interval ${i + 1} earlier`} disabled={i === 0} onClick={() => {
                        const steps = draft.steps.slice();
                        [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
                        setDraft({ ...draft, steps });
                      }}>
                        ↑
                      </IconBtn>
                      <IconBtn label={`Move interval ${i + 1} later`} disabled={i === draft.steps.length - 1} onClick={() => {
                        const steps = draft.steps.slice();
                        [steps[i + 1], steps[i]] = [steps[i], steps[i + 1]];
                        setDraft({ ...draft, steps });
                      }}>
                        ↓
                      </IconBtn>
                      <IconBtn label={`Remove interval ${i + 1}`} danger onClick={() => setDraft({ ...draft, steps: draft.steps.filter((_, j) => j !== i) })}>
                        ×
                      </IconBtn>
                    </div>
                  </div>
                );
              })}
              {!draft.steps.length && (
                <p className="rounded-lg border border-dashed hairline px-3 py-6 text-center text-[13px] text-cream-mute">
                  Empty chain — add an interval above.
                </p>
              )}
            </div>

            <div aria-live="polite">
              <ChainPreview steps={draft.steps} />
            </div>

            {err && (
              <p role="alert" className="rounded-lg border border-rust/50 bg-rust/12 px-3 py-2 text-[13px] text-cream">
                {err}
              </p>
            )}
            <button type="submit" className="sr-only">Save combination</button>
          </form>
        )}
      </Panel>
    </div>
  );
}

function IconBtn({ children, onClick, label, danger, disabled }: { children: React.ReactNode; onClick: () => void; label: string; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "lift h-8 w-8 rounded-md border hairline text-[13px] leading-none text-cream-mute hover:text-cream disabled:opacity-30",
        danger && "hover:border-rust/60 hover:text-rust",
      )}
    >
      {children}
    </button>
  );
}

function Stepper({ value, onChange, min, max, step, label }: { value: number; onChange: (v: number) => void; min: number; max: number; step: number; label: string }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label={`${label}, decrease`} className="lift h-8 w-7 rounded-md border hairline text-cream-dim hover:border-amber/60 hover:text-amber" onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <input
        type="number"
        aria-label={label}
        className="field mono !px-1 !py-1.5 text-center text-[12.5px]"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || min)))}
      />
      <button type="button" aria-label={`${label}, increase`} className="lift h-8 w-7 rounded-md border hairline text-cream-dim hover:border-amber/60 hover:text-amber" onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </div>
  );
}

function ChainPreview({ steps }: { steps: RoutineStep[] }) {
  const t = routineTotals(steps);
  const chain = expandRoutine(steps);
  return (
    <div className="rounded-xl border hairline bg-ink-900/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="eyebrow">Expanded chain — what the console will run</h3>
        <span className="mono text-[12px] text-cream-mute">{chain.length} intervals</span>
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {chain.map((s, i) => (
          <li key={i} className="mono rounded-md px-2 py-1 text-[12px] font-semibold" style={{ background: `${KIND_META[s.kind].color}1f`, color: KIND_META[s.kind].color }}>
            <SrOnly>Interval {i + 1}: </SrOnly>
            {i + 1}. {KIND_META[s.kind].short} {s.minutes}m
          </li>
        ))}
      </ul>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <span className="eyebrow">work</span>
          <span className="mono block text-[19px] font-bold text-amber">{fmtMin(t.focusMin)}</span>
        </div>
        <div>
          <span className="eyebrow">free</span>
          <span className="mono block text-[19px] font-bold text-teal">{fmtMin(t.breakMin)}</span>
        </div>
        <div>
          <span className="eyebrow">whole cycle</span>
          <span className="mono block text-[19px] font-bold text-cream">{fmtMin(t.totalMin)}</span>
        </div>
      </div>
      <div className="mt-3">
        <Meter value={t.ratio} color="#e6a244" track="rgba(79,163,156,0.55)" height={9} label="Share of the cycle that is work" text={`${Math.round(t.ratio * 100)} percent work`} />
        <p className="mt-1.5 flex justify-between text-[12px] text-cream-mute">
          <span>{Math.round(t.ratio * 100)}% of the cycle is work</span>
          <span>1 : {t.focusMin ? (t.breakMin / t.focusMin).toFixed(2) : "0.00"} work-to-rest</span>
        </p>
      </div>
    </div>
  );
}
