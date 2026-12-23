"use client";

import { useMemo, useState } from "react";
import { IconDownload, IconEdit, IconPlus, IconTrash, IconChevron, IconLedger } from "./icons";
import { Btn, Chip, EmptyState, Field, Info, Modal, Panel, Segmented, SrOnly, Tag, cx } from "./ui";
import { KIND_META, WASTE_TAGS, type Quality, type Session, type StepKind, type Task } from "@/lib/types";
import { addDays, dateKey, dayAggregates, fmtMin, humanDay, keyToDate, startOfDay } from "@/lib/utils";

const QUALITY_META: Record<string, { color: string; label: string }> = {
  restored: { color: "#85a468", label: "recharged" },
  neutral: { color: "#b3a595", label: "neutral" },
  wasted: { color: "#cf6238", label: "wasted" },
  "": { color: "#6d6157", label: "unjudged" },
};

const FILTERS = [
  { value: "all", label: "Everything" },
  { value: "focus", label: "Work only" },
  { value: "break", label: "Breaks only" },
  { value: "wasted", label: "Wasted only" },
];

export default function Ledger({
  dayKey,
  onDayKey,
  sessions,
  tasks,
  onCreate,
  onUpdate,
  onDelete,
}: {
  dayKey: string;
  onDayKey: (k: string) => void;
  sessions: Session[];
  tasks: Task[];
  onCreate: (s: unknown) => void;
  onUpdate: (id: number, patch: Partial<Session>) => void;
  onDelete: (id: number) => void;
}) {
  const [openForm, setOpenForm] = useState(false);
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");
  const [filter, setFilter] = useState("all");

  const dayList = useMemo(() => sessions.filter((s) => dateKey(s.startedAt) === dayKey), [sessions, dayKey]);
  const agg = useMemo(() => dayAggregates(dayList).get(dayKey), [dayList, dayKey]);
  const taskNames = useMemo(() => new Map(tasks.map((t) => [t.id, t.name])), [tasks]);

  const shown = useMemo(
    () =>
      dayList.filter((s) =>
        filter === "all"
          ? true
          : filter === "focus"
            ? s.kind === "focus"
            : filter === "break"
              ? s.kind !== "focus"
              : s.quality === "wasted",
      ),
    [dayList, filter],
  );

  const recent = useMemo(() => {
    const days: { key: string; focus: number; waste: number }[] = [];
    const all = dayAggregates(sessions);
    for (let i = 0; i < 14; i++) {
      const k = dateKey(addDays(startOfDay(new Date()), -i));
      const a = all.get(k);
      days.push({ key: k, focus: a?.focus ?? 0, waste: a?.waste ?? 0 });
    }
    return days;
  }, [sessions]);
  const recentMax = Math.max(60, ...recent.map((r) => r.focus + r.waste));

  const grouped = useMemo(() => {
    const m = new Map<number, Session[]>();
    for (const s of [...shown].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())) {
      const h = new Date(s.startedAt).getHours();
      const arr = m.get(h) ?? [];
      arr.push(s);
      m.set(h, arr);
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [shown]);

  const shift = (delta: number) => onDayKey(dateKey(addDays(startOfDay(keyToDate(dayKey)), delta)));

  const exportCsv = () => {
    const head = ["date", "start", "end", "kind", "label", "task", "minutes", "quality", "tag", "distractions", "note"];
    const rows = sessions.map((s) => {
      const st = new Date(s.startedAt);
      const en = s.endedAt ? new Date(s.endedAt) : null;
      return [
        dateKey(st),
        st.toLocaleTimeString(),
        en ? en.toLocaleTimeString() : "",
        KIND_META[s.kind].name,
        s.label,
        s.taskId ? taskNames.get(s.taskId) ?? "" : "",
        (s.actualSeconds / 60).toFixed(1),
        s.quality ?? "unjudged",
        s.tag ?? "",
        s.distractions,
        (s.note ?? "").replace(/"/g, "'"),
      ].map((v) => `"${v}"`);
    });
    const blob = new Blob([[head.map((h) => `"${h}"`).join(","), ...rows.map((r) => r.join(","))].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cadence-ledger-${dateKey(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
      <Panel
        eyebrow="time ledger"
        title={`${humanDay(dayKey)} — ${keyToDate(dayKey).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`}
        right={
          <>
            <div role="group" aria-label="Change the displayed day" className="flex items-center gap-1">
              <Btn size="sm" variant="ghost" onClick={() => shift(-1)} aria-label="Previous day">
                <IconChevron className="h-4 w-4 rotate-180" aria-hidden />
              </Btn>
              <input
                type="date"
                aria-label="Jump to a specific date"
                className="field mono !w-[160px] !py-1.5 text-[12.5px]"
                value={dayKey}
                max={dateKey(addDays(new Date(), 1))}
                onChange={(e) => e.target.value && onDayKey(e.target.value)}
              />
              <Btn size="sm" variant="outline" onClick={() => onDayKey(dateKey(new Date()))}>
                Today
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => shift(1)} aria-label="Next day">
                <IconChevron className="h-4 w-4" aria-hidden />
              </Btn>
            </div>
            <Btn size="sm" variant="primary" icon={<IconPlus className="h-4 w-4" />} onClick={() => setOpenForm(true)}>
              Log time
            </Btn>
            <Btn size="sm" variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={exportCsv} title="Download every entry as a CSV file">
              CSV
            </Btn>
          </>
        }
      >
        <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <SumCell label="work" value={fmtMin(agg?.focus ?? 0)} color="#e6a244" />
          <SumCell label="breaks" value={fmtMin(Math.max(0, (agg?.brk ?? 0) - (agg?.waste ?? 0)))} color="#4fa39c" />
          <SumCell label="wasted" value={fmtMin(agg?.waste ?? 0)} color="#cf6238" />
          <SumCell
            label="leaked"
            value={fmtMin(agg?.leak ?? 0)}
            color="#7f8ac4"
            info="Minutes of focus blocks you started but abandoned before they ended."
          />
          <SumCell label="blocks finished" value={String(agg?.completed ?? 0)} color="#b58a6a" />
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Segmented label="Filter this day" options={FILTERS} value={filter} onChange={setFilter} />
          <p className="text-[12px] text-cream-mute">
            {shown.length} of {dayList.length} entr{dayList.length === 1 ? "y" : "ies"} shown
          </p>
        </div>

        {grouped.length === 0 ? (
          <EmptyState
            title={dayList.length ? "No entries match this filter." : `Nothing recorded on ${humanDay(dayKey)}.`}
            hint="The timer writes here automatically. You can also backfill time you already spent — the calendar and insights read from the same ledger."
            action={
              <div className="mt-2 flex gap-2">
                <Btn variant="primary" size="sm" icon={<IconPlus className="h-4 w-4" />} onClick={() => setOpenForm(true)}>
                  Add an entry
                </Btn>
                {dayList.length > 0 && (
                  <Btn variant="outline" size="sm" onClick={() => setFilter("all")}>
                    Show everything
                  </Btn>
                )}
              </div>
            }
          />
        ) : (
          <div className="flex flex-col gap-6">
            {grouped.map(([hour, list]) => (
              <section key={hour} aria-label={`Entries starting in the ${hour} hour`}>
                <h3 className="mb-2 flex items-center gap-3">
                  <span className="mono text-[12px] uppercase tracking-[0.14em] text-cream-mute">
                    {String(hour).padStart(2, "0")}:00
                  </span>
                  <span aria-hidden className="h-px flex-1 bg-cream/10" />
                  <span className="mono text-[12px] text-cream-mute">{fmtMin(list.reduce((a, s) => a + s.actualSeconds / 60, 0))}</span>
                </h3>
                <ul className="flex flex-col gap-2">
                  {list.map((s) => {
                    const meta = KIND_META[s.kind];
                    const q = QUALITY_META[s.quality ?? ""];
                    const st = new Date(s.startedAt);
                    const en = s.endedAt ? new Date(s.endedAt) : null;
                    return (
                      <li key={s.id} className="group relative overflow-hidden rounded-xl border hairline bg-ink-900/45 py-3 pl-4 pr-3 transition hover:border-cream/25">
                        <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: meta.color }} />
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <span className="mono text-[12.5px] text-cream-dim">
                            <SrOnly>Started at </SrOnly>
                            {st.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            {en && (
                              <>
                                <SrOnly> until </SrOnly>–{en.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </>
                            )}
                          </span>
                          <Tag color={meta.color}>{meta.name}</Tag>
                          <span className="text-[14px] font-medium text-cream">{s.label}</span>
                          {s.taskId && taskNames.get(s.taskId) && (
                            <span className="mono rounded-md bg-cream/10 px-2 py-0.5 text-[12px] text-cream-dim">
                              {taskNames.get(s.taskId)}
                            </span>
                          )}
                          {s.tag && <span className="mono rounded-md bg-rust/18 px-2 py-0.5 text-[12px] text-rust">{s.tag}</span>}
                          {!s.completed && <Tag color="#7f8ac4">partial</Tag>}
                          {s.distractions > 0 && <Tag color="#cf6238">{s.distractions} drift tap{s.distractions === 1 ? "" : "s"}</Tag>}
                          <span className="mono ml-auto text-[13.5px] font-bold" style={{ color: meta.color }}>
                            {fmtMin(s.actualSeconds / 60)}
                          </span>
                          {s.kind !== "focus" ? (
                            <label className="flex items-center gap-1.5">
                              <SrOnly>Verdict for this {meta.name.toLowerCase()}</SrOnly>
                              <select
                                value={s.quality ?? ""}
                                onChange={(e) => onUpdate(s.id, { quality: (e.target.value || null) as Quality })}
                                className="field mono !w-auto !px-2 !py-1 text-[12px]"
                                style={{ color: q.color, borderColor: `${q.color}66` }}
                              >
                                <option value="">unjudged</option>
                                <option value="restored">recharged</option>
                                <option value="neutral">neutral</option>
                                <option value="wasted">wasted</option>
                              </select>
                            </label>
                          ) : (
                            <span className="mono text-[12px]" style={{ color: q.color }}>
                              {q.label}
                            </span>
                          )}
                          <div className="flex items-center gap-0.5 opacity-70 transition group-hover:opacity-100 group-focus-within:opacity-100">
                            <Btn
                              size="sm"
                              variant="ghost"
                              aria-label={`Edit note on ${s.label}`}
                              icon={<IconEdit className="h-4 w-4" />}
                              onClick={() => {
                                setNoteFor(s.id);
                                setNoteText(s.note ?? "");
                              }}
                            />
                            <Btn
                              size="sm"
                              variant="ghost"
                              aria-label={`Delete ${s.label} (${fmtMin(s.actualSeconds / 60)})`}
                              icon={<IconTrash className="h-4 w-4" />}
                              onClick={() => onDelete(s.id)}
                            />
                          </div>
                        </div>
                        {s.note && (
                          <p className="mt-2 border-t hairline pt-2 text-[12.5px] italic text-cream-mute">“{s.note}”</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>

      <div className="flex flex-col gap-4">
        <Panel eyebrow="last 14 days" title="Quick jump">
          <ul className="flex flex-col gap-1">
            {recent.map((r) => (
              <li key={r.key}>
                <button
                  onClick={() => onDayKey(r.key)}
                  aria-current={r.key === dayKey ? "date" : undefined}
                  aria-label={`${humanDay(r.key)}: ${fmtMin(r.focus)} of work, ${fmtMin(r.waste)} wasted`}
                  className={cx(
                    "lift flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left",
                    r.key === dayKey ? "border-amber/60 bg-amber/12" : "hairline hover:border-cream/25",
                  )}
                >
                  <span className="mono w-[58px] shrink-0 text-[11.5px] text-cream-mute">
                    {keyToDate(r.key).toLocaleDateString(undefined, { day: "2-digit", month: "short" })}
                  </span>
                  <span aria-hidden className="relative flex h-3.5 flex-1 overflow-hidden rounded bg-cream/10">
                    <span style={{ width: `${(r.focus / recentMax) * 100}%`, background: "#e6a244" }} />
                    <span style={{ width: `${(r.waste / recentMax) * 100}%`, background: "#cf6238" }} />
                  </span>
                  <span className="mono w-[46px] shrink-0 text-right text-[11.5px] text-cream-dim">{fmtMin(r.focus, true)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel eyebrow="how to use it" title="Ledger notes" bodyClass="p-4">
          <ul className="flex list-disc flex-col gap-2 pl-4 text-[12.5px] text-cream-mute">
            <li>Finished timer blocks arrive here automatically, tagged with the task that was bound.</li>
            <li>Skipped or stopped blocks land as <b className="text-cream-dim">partial</b>, which feeds the leaked column.</li>
            <li>
              Change a break’s verdict at any time — <Info text="Only breaks marked as wasted count towards your waste hours. Unjudged breaks are counted as recovery instead." />
            </li>
            <li>Export as CSV if you want the raw rows in a spreadsheet.</li>
          </ul>
        </Panel>
      </div>

      <ManualEntry open={openForm} onClose={() => setOpenForm(false)} dayKey={dayKey} tasks={tasks} onCreate={onCreate} />

      <Modal open={noteFor !== null} onClose={() => setNoteFor(null)} title="Edit note" describe="Notes appear under the entry in the ledger.">
        <Field label="what actually happened">
          <textarea
            className="field min-h-[120px]"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="got pulled into a Slack thread for 20 minutes…"
          />
        </Field>
        <div className="mt-4 flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setNoteFor(null)}>
            Cancel
          </Btn>
          <Btn
            variant="primary"
            onClick={() => {
              if (noteFor) onUpdate(noteFor, { note: noteText });
              setNoteFor(null);
            }}
          >
            Save note
          </Btn>
        </div>
      </Modal>
    </div>
  );
}

function SumCell({ label, value, color, info }: { label: string; value: string; color: string; info?: string }) {
  return (
    <div className="rounded-lg border hairline bg-ink-900/45 px-3 py-2.5">
      <span className="eyebrow flex items-center gap-1.5">
        {label}
        {info && <Info text={info} label={`What is ${label}?`} />}
      </span>
      <span className="mono mt-0.5 block text-[17px] font-bold" style={{ color }}>
        {value}
      </span>
    </div>
  );
}

function ManualEntry({
  open,
  onClose,
  dayKey,
  tasks,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  dayKey: string;
  tasks: Task[];
  onCreate: (s: unknown) => void;
}) {
  const [form, setForm] = useState({
    kind: "focus" as StepKind,
    label: "",
    taskId: "" as string,
    date: dayKey,
    start: "09:00",
    minutes: 25,
    quality: "" as "" | Quality,
    tag: "",
    note: "",
    completed: true,
  });
  const [err, setErr] = useState<string | null>(null);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    const d = form.date || dayKey;
    const [hh, mm] = (form.start || "09:00").split(":").map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) {
      setErr("Enter a start time like 09:30.");
      return;
    }
    const startedAt = new Date(`${d}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`);
    const endedAt = new Date(startedAt.getTime() + form.minutes * 60000);
    onCreate({
      kind: form.kind,
      label: form.label.trim() || KIND_META[form.kind].name,
      taskId: form.taskId ? Number(form.taskId) : null,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      plannedSeconds: form.minutes * 60,
      actualSeconds: Math.round((form.completed ? form.minutes : Math.max(1, form.minutes * 0.6)) * 60),
      completed: form.completed,
      quality: form.kind === "focus" ? null : form.quality || null,
      tag: form.tag || null,
      note: form.note || null,
      source: "manual",
    });
    onClose();
    setErr(null);
  };

  return (
    <Modal open={open} onClose={onClose} title="Log time by hand" describe="Use this for work you did without the timer, or to correct a bad entry." wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field as="group" label="Interval type">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(KIND_META) as StepKind[]).map((k) => (
              <Chip key={k} active={form.kind === k} color={KIND_META[k].color} onClick={() => set("kind", k)}>
                {KIND_META[k].name}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Label" required hint="Shown in the ledger and grouped in the insights.">
          <input
            className="field"
            placeholder="Client call, thesis chapter…"
            value={form.label}
            onChange={(e) => set("label", e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
        </Field>
        <Field label="Task" hint="Leave unbound for generic work.">
          <select className="field" value={form.taskId} onChange={(e) => set("taskId", e.target.value)}>
            <option value="">unbound</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input type="date" className="field mono" value={form.date} onChange={(e) => set("date", e.target.value)} />
        </Field>
        <Field label="Start time">
          <input type="time" className="field mono" value={form.start} onChange={(e) => set("start", e.target.value)} />
        </Field>
        <Field label="Minutes">
          <input
            type="number"
            min={1}
            className="field mono"
            value={form.minutes}
            onChange={(e) => set("minutes", Math.max(1, Number(e.target.value) || 1))}
          />
        </Field>
        {form.kind !== "focus" && (
          <Field label="Verdict" hint="Only “wasted” counts against your waste hours.">
            <select className="field" value={form.quality ?? ""} onChange={(e) => set("quality", e.target.value as Quality)}>
              <option value="">unjudged</option>
              <option value="restored">recharged — time well spent</option>
              <option value="neutral">neutral</option>
              <option value="wasted">wasted</option>
            </select>
          </Field>
        )}
        <Field label="Reason tag" hint="Optional — feeds the drift report.">
          <input className="field" list="waste-tags" placeholder="e.g. Doomscroll" value={form.tag} onChange={(e) => set("tag", e.target.value)} />
          <datalist id="waste-tags">
            {WASTE_TAGS.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="Note" className="sm:col-span-2">
          <input className="field" value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="anything worth remembering" />
        </Field>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Chip active={form.completed} onClick={() => set("completed", !form.completed)}>
          {form.completed ? "counts as a completed block" : "counts as partial / dropped"}
        </Chip>
        <div className="flex items-center gap-2">
          {err && <span role="alert" className="text-[12.5px] text-rust">{err}</span>}
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn variant="primary" onClick={submit}>
            Save entry
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
