"use client";

import { useMemo, useState } from "react";
import { IconCheck, IconEdit, IconPlay, IconPlus, IconTask, IconTrash } from "./icons";
import { Btn, Chip, EmptyState, Field, Info, Meter, Panel, Segmented, Tag, cx } from "./ui";
import { CATEGORY_META, type Session, type Task, type TaskCategory } from "@/lib/types";
import { dateKey, fmtMin, humanDay } from "@/lib/utils";

const FILTERS = [
  { value: "active", label: "Open" },
  { value: "done", label: "Finished" },
  { value: "all", label: "All" },
];

const SWATCHES = ["#e6a244", "#4fa39c", "#7f8ac4", "#c9758d", "#7d9b6a", "#b58a6a"];

export default function TasksBoard({
  tasks,
  sessions,
  onCreate,
  onUpdate,
  onDelete,
  onWork,
}: {
  tasks: Task[];
  sessions: Session[];
  onCreate: (t: Partial<Task>) => void;
  onUpdate: (id: number, patch: Partial<Task>) => void;
  onDelete: (id: number) => void;
  onWork: (task: Task) => void;
}) {
  const [filter, setFilter] = useState<"active" | "done" | "all">("active");
  const [form, setForm] = useState({
    name: "",
    category: "deep_work" as TaskCategory,
    estimateMinutes: 120,
    color: "#e6a244",
  });
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");

  const stats = useMemo(() => {
    const map = new Map<number, { focus: number; count: number; abandon: number; distract: number; last: string | null }>();
    for (const s of sessions) {
      if (!s.taskId) continue;
      const cur = map.get(s.taskId) ?? { focus: 0, count: 0, abandon: 0, distract: 0, last: null };
      const min = s.actualSeconds / 60;
      if (s.kind === "focus") {
        cur.focus += min;
        cur.count += 1;
        if (!s.completed) cur.abandon += 1;
        cur.distract += s.distractions || 0;
      }
      if (!cur.last || new Date(s.startedAt) > new Date(cur.last)) cur.last = s.startedAt;
      map.set(s.taskId, cur);
    }
    return map;
  }, [sessions]);

  const shown = tasks
    .filter((t) => (filter === "all" ? true : filter === "active" ? t.status === "active" : t.status !== "active"))
    .sort((a, b) => (stats.get(b.id)?.focus ?? 0) - (stats.get(a.id)?.focus ?? 0));

  const maxFocus = Math.max(60, ...shown.map((t) => stats.get(t.id)?.focus ?? 0));
  const totals = tasks.reduce(
    (acc, t) => {
      const s = stats.get(t.id);
      acc.focus += s?.focus ?? 0;
      acc.abandon += s?.abandon ?? 0;
      return acc;
    },
    { focus: 0, abandon: 0 },
  );

  const submit = () => {
    if (!form.name.trim()) {
      setNameErr("Write what the task is before creating it.");
      return;
    }
    onCreate({ ...form, name: form.name.trim() });
    setForm({ ...form, name: "" });
    setNameErr(null);
  };

  const commitRename = (t: Task) => {
    onUpdate(t.id, { name: editName.trim() || t.name });
    setEditingId(null);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Panel
        eyebrow="where the hours go"
        title={`Tasks (${shown.length} shown)`}
        right={<Segmented label="Task filter" options={FILTERS} value={filter} onChange={(v) => setFilter(v as typeof filter)} />}
      >
        <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Kpi label="tracked on tasks" value={fmtMin(totals.focus)} color="#e6a244" />
          <Kpi label="abandoned blocks" value={String(totals.abandon)} color="#cf6238" />
          <Kpi label="open tasks" value={String(tasks.filter((t) => t.status === "active").length)} color="#4fa39c" />
          <Kpi label="finished tasks" value={String(tasks.filter((t) => t.status !== "active").length)} color="#85a468" />
        </div>

        {shown.length === 0 ? (
          <EmptyState
            title={filter === "active" ? "No open tasks yet." : `Nothing in “${filter}”.`}
            hint="Add a task on the right, or bind one in the console while the timer runs. Logged hours stay even if you delete the task."
            action={<span className="sr-only">Use the new task form in this section.</span>}
          />
        ) : (
          <ul className="flex flex-col gap-2.5">
            {shown.map((t) => {
              const s = stats.get(t.id) ?? { focus: 0, count: 0, abandon: 0, distract: 0, last: null };
              const cat = CATEGORY_META[t.category as TaskCategory] ?? CATEGORY_META.other;
              const est = t.estimateMinutes || 0;
              const donePct = est ? Math.min(1, s.focus / est) : 0;
              return (
                <li key={t.id} className={cx("panel lift p-4 hover:border-cream/25", t.status !== "active" && "opacity-70")}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: t.color || cat.color }} />
                        {editingId === t.id ? (
                          <input
                            autoFocus
                            aria-label="Rename task"
                            className="field !w-auto !py-1.5 text-[14.5px]"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename(t);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            onBlur={() => commitRename(t)}
                          />
                        ) : (
                          <h3 className={cx("text-[15px] font-semibold text-cream", t.status !== "active" && "line-through")}>
                            {t.name}
                          </h3>
                        )}
                        <Tag color={cat.color}>{cat.name}</Tag>
                      </div>
                      {t.notes && <p className="mt-1 text-[12.5px] text-cream-mute">{t.notes}</p>}
                    </div>
                    <div role="group" aria-label={`Actions for ${t.name}`} className="flex flex-wrap items-center gap-1.5">
                      <Btn size="sm" variant="primary" icon={<IconPlay className="h-3.5 w-3.5" />} onClick={() => onWork(t)}>
                        Work on
                      </Btn>
                      <Btn
                        size="sm"
                        variant="outline"
                        aria-label={t.status === "done" ? `Reopen ${t.name}` : `Mark ${t.name} as finished`}
                        icon={<IconCheck className="h-4 w-4" />}
                        onClick={() => onUpdate(t.id, { status: t.status === "done" ? "active" : "done" })}
                      />
                      <Btn size="sm" variant="ghost" aria-label={`Rename ${t.name}`} icon={<IconEdit className="h-4 w-4" />} onClick={() => { setEditingId(t.id); setEditName(t.name); }} />
                      <Btn size="sm" variant="ghost" aria-label={`Delete ${t.name}`} icon={<IconTrash className="h-4 w-4" />} onClick={() => onDelete(t.id)} />
                    </div>
                  </div>

                  <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                    <div>
                      <p className="mono flex items-baseline justify-between text-[12px] text-cream-mute">
                        <span className="text-[15px] font-bold text-amber">{fmtMin(s.focus)}</span>
                        <span>{est ? `${Math.round(donePct * 100)}% of your ${fmtMin(est)} estimate` : "no estimate set"}</span>
                      </p>
                      <div className="mt-1.5">
                        <Meter
                          value={est ? donePct : s.focus / maxFocus}
                          color={t.color || cat.color}
                          height={9}
                          label={`Time on ${t.name}`}
                          text={est ? `${fmtMin(s.focus)} of ${fmtMin(est)} estimated` : `${fmtMin(s.focus)} logged`}
                        />
                      </div>
                    </div>
                    <p className="mono flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-cream-mute">
                      <span>{s.count} blocks</span>
                      <span className={s.abandon ? "text-rust" : undefined}>{s.abandon} dropped</span>
                      <span>{s.distract} drift taps</span>
                      <span className="ml-auto">{s.last ? humanDay(dateKey(s.last)) : "never run"}</span>
                    </p>
                  </div>

                  <label className="mt-3 flex flex-wrap items-center gap-2 border-t hairline pt-3">
                    <span className="eyebrow">estimate</span>
                    <input
                      type="number"
                      min={0}
                      step={30}
                      aria-label={`Estimated minutes for ${t.name}`}
                      className="field mono !w-[96px] !py-1.5"
                      value={t.estimateMinutes}
                      onChange={(e) => onUpdate(t.id, { estimateMinutes: Math.max(0, Number(e.target.value) || 0) })}
                    />
                    <span className="eyebrow">kind</span>
                    <select
                      aria-label={`Category for ${t.name}`}
                      className="field !w-auto !py-1.5 text-[12.5px]"
                      value={t.category}
                      onChange={(e) => onUpdate(t.id, { category: e.target.value as TaskCategory })}
                    >
                      {(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => (
                        <option key={c} value={c}>
                          {CATEGORY_META[c].name}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <div className="flex flex-col gap-4">
        <Panel eyebrow="add" title="New task" right={<IconTask className="h-4 w-4 text-cream-mute" aria-hidden />}>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Field label="What are you working on" required error={nameErr ?? undefined} hint="Enter also creates it.">
              <input
                className="field"
                placeholder="Write the launch page"
                aria-invalid={!!nameErr}
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value });
                  setNameErr(null);
                }}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kind of work">
                <select className="field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as TaskCategory })}>
                  {(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_META[c].name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Estimate (minutes)" hint="Used for the progress bar.">
                <input
                  type="number"
                  min={0}
                  step={15}
                  className="field mono"
                  value={form.estimateMinutes}
                  onChange={(e) => setForm({ ...form, estimateMinutes: Math.max(0, Number(e.target.value) || 0) })}
                />
              </Field>
            </div>
            <Field as="group" label="Colour">
              <div className="flex flex-wrap gap-2">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    aria-label={`Use colour ${c}`}
                    aria-pressed={form.color === c}
                    style={{ background: c }}
                    className={cx("lift h-9 w-9 rounded-full border-2", form.color === c ? "border-cream" : "border-transparent")}
                  />
                ))}
              </div>
            </Field>
            <Btn variant="primary" type="submit" icon={<IconPlus className="h-4 w-4" />}>
              Create task
            </Btn>
          </form>
        </Panel>

        <Panel eyebrow="hint" title="Why binding matters" bodyClass="p-4">
          <p className="text-[13px] leading-relaxed text-cream-mute">
            The timer stamps whatever task is bound to the console. Unbound time still counts as work — you just lose the
            per-task column in Insights.
            {" "}
            <Info text="Binding survives reloads: the console remembers the last task you picked." />
          </p>
        </Panel>
      </div>
    </div>
  );
}

function Kpi({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-lg border hairline bg-ink-900/45 px-3 py-2.5">
      <span className="eyebrow">{label}</span>
      <span className="mono mt-0.5 block text-[18px] font-bold" style={{ color }}>
        {value}
      </span>
    </div>
  );
}
