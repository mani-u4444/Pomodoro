"use client";

import { useMemo, useState } from "react";
import { APPS_SCRIPT, SHEET_STEPS, SHEET_TABS } from "@/lib/appsScript";
import {
  flushQueue,
  isSheetUrl,
  parseSettingsRow,
  queued,
  routineRow,
  sessionRow,
  settingsRow,
  sheets,
  sheetUrlProblem,
  taskRow,
} from "@/lib/gsync";
import { Btn, Chip, Field, Info, Panel, SrOnly, Tag, Toggle, cx } from "./ui";
import type { Routine, Session, Settings, Task } from "@/lib/types";
import { fmtMin } from "@/lib/utils";

type Props = {
  settings: Settings;
  onSave: (next: Settings) => void;
  sessions: Session[];
  tasks: Task[];
  routines: Routine[];
  owner: string;
  onImported: () => void;
  onSettings?: (row: Record<string, unknown>) => void;
  say: (msg: string, action?: { label: string; run: () => void }) => void;
};

const short = (v: string | null) =>
  v ? new Date(v).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never";

export default function SheetsPanel({
  settings,
  onSave,
  sessions,
  tasks,
  routines,
  owner,
  onImported,
  onSettings,
  say,
}: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: "ok" | "bad" | "idle"; text: string }>({
    tone: "idle",
    text: settings.sheetLastResult ?? "Not connected yet — paste the /exec URL from your deployment.",
  });
  const [showCode, setShowCode] = useState(false);
  const [revealSecret, setRevealSecret] = useState(false);
  const [queue] = useState(() => queued().length);

  const taskNames = useMemo(() => new Map(tasks.map((t) => [t.id, t.name])), [tasks]);
  const routineNames = useMemo(() => new Map(routines.map((r) => [r.id, r.name])), [routines]);
  const linked = isSheetUrl(settings.sheetUrl) && settings.sheetUrl.length > 10;
  const totalMin = sessions.reduce((a, s) => a + s.actualSeconds / 60, 0);

  const set = (patch: Partial<Settings>) => onSave({ ...settings, ...patch });

  const guard = async (label: string, fn: () => Promise<void>) => {
    if (!linked) {
      setStatus({ tone: "bad", text: "Add the Apps Script /exec URL first (step 5 in the setup below)." });
      return;
    }
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Sync failed";
      setStatus({ tone: "bad", text: msg });
      say(msg);
    } finally {
      setBusy(null);
    }
  };

  const test = () =>
    guard("test", async () => {
      const res = await sheets.ping(settings.sheetUrl, settings.sheetSecret);
      if (!res.ok) throw new Error(res.error || "The script refused the request");
      const stamp = new Date().toISOString();
      setStatus({ tone: "ok", text: `Connected to “${res.spreadsheet ?? "your sheet"}” · ${(res.tabs || []).join(" · ")}` });
      set({ sheetLastSync: stamp, sheetLastResult: `ping ok on ${res.spreadsheet ?? "sheet"}` });
      say("Apps Script responded — the backend is wired up.");
    });

  const push = () =>
    guard("push", async () => {
      const payload = {
        sessions: sessions.map((s) => sessionRow(s, taskNames, routineNames)),
        tasks: tasks.map(taskRow),
        routines: routines.map(routineRow),
        settings: [settingsRow({ ...settings, sheetSecret: "***" }, owner)],
      };
      const res = await sheets.push(settings.sheetUrl, settings.sheetSecret, payload);
      if (!res.ok) throw new Error(res.error || "Push failed");
      const stamp = new Date().toISOString();
      setStatus({
        tone: "ok",
        text: `Pushed ${res.sessions} intervals, ${res.tasks} tasks, ${res.routines} combinations into the sheet.`,
      });
      set({ sheetLastSync: stamp, sheetLastResult: `pushed ${res.sessions} rows` });
      say(`Sent ${res.sessions} ledger rows to Google Sheets.`);
    });

  const pull = () =>
    guard("pull", async () => {
      const res = await sheets.pull(settings.sheetUrl, settings.sheetSecret);
      if (!res.ok) throw new Error(res.error || "Pull failed");
      const rows = (res.sessions || []) as Record<string, unknown>[];
      const sheetTasks = (res.tasks || []) as Record<string, unknown>[];
      const sheetRoutines = (res.routines || []) as Record<string, unknown>[];

      const createdTasks: Task[] = [...tasks];
      const byName = new Map(createdTasks.map((t) => [t.name.toLowerCase(), t.id]));
      for (const r of sheetTasks) {
        const name = String(r.name || "").trim();
        if (!name || byName.has(name.toLowerCase())) continue;
        const t = await fetch("/api/tasks", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name,
            category: String(r.category || "deep_work"),
            color: String(r.color || "#e6a244"),
            estimateMinutes: Number(r.estimateMinutes || 0),
            status: String(r.status || "active"),
            notes: String(r.notes || "") || null,
          }),
        })
          .then((x) => x.json())
          .catch(() => null);
        if (t?.id) {
          createdTasks.unshift(t);
          byName.set(name.toLowerCase(), t.id);
        }
      }

      const createdRoutines: Routine[] = [...routines];
      const rByName = new Map(createdRoutines.map((x) => [x.name.toLowerCase(), x.id]));
      for (const r of sheetRoutines) {
        const name = String(r.name || "").trim();
        if (!name || rByName.has(name.toLowerCase())) continue;
        let steps: unknown = [];
        try {
          steps = JSON.parse(String(r.steps || "[]"));
        } catch {
          steps = [];
        }
        const row = await fetch("/api/routines", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name,
            description: String(r.description || "") || null,
            steps: Array.isArray(steps) ? steps : [],
          }),
        })
          .then((x) => x.json())
          .catch(() => null);
        if (row?.id) {
          createdRoutines.push(row);
          rByName.set(name.toLowerCase(), row.id);
        }
      }

      const tMap = new Map(createdTasks.map((t) => [t.name.toLowerCase(), t.id]));
      const rMap = new Map(createdRoutines.map((x) => [x.name.toLowerCase(), x.id]));
      const names = new Map(createdTasks.map((t) => [t.id, t.name]));
      const rNames = new Map(createdRoutines.map((x) => [x.id, x.name]));
      const localKeys = new Set(sessions.map((s) => s.remoteId || `cadence-${s.id}-${new Date(s.startedAt).toISOString().slice(0, 10)}`));

      const payload = rows
        .map((row) => {
          const date = String(row.date || "").trim();
          const time = String(row.startTime || "00:00").trim();
          const minutes = Number(row.minutes || 0);
          if (!date || !minutes) return null;
          const [hh, mm] = time.split(":");
          const started = new Date(`${date}T${String(hh).padStart(2, "0")}:${String(mm || "0").padStart(2, "0")}:00`);
          if (Number.isNaN(started.getTime())) return null;
          const syncId = String(row.syncId || `sheet-${date}-${time}-${String(row.label || "")}`);
          if (localKeys.has(syncId)) return null;
          const kindRaw = String(row.kind || "").trim();
          const kind = (["focus", "short", "long", "free"] as const).includes(kindRaw as never)
            ? (kindRaw as Session["kind"])
            : String(row.interval || "").toLowerCase().includes("break")
              ? "short"
              : "focus";
          const verdict = String(row.verdict || "");
          const taskName = String(row.task || "").trim().toLowerCase();
          const routineName = String(row.routine || "").trim().toLowerCase();
          return {
            kind,
            label: String(row.label || row.interval || "Sheet entry"),
            taskId: tMap.get(taskName) ?? null,
            routineId: rMap.get(routineName) ?? null,
            startedAt: started.toISOString(),
            endedAt: new Date(started.getTime() + minutes * 60000).toISOString(),
            plannedSeconds: Math.round(Number(row.plannedMinutes || minutes) * 60),
            actualSeconds: Math.round(minutes * 60),
            completed: String(row.completed ?? "yes") !== "no",
            quality:
              verdict === "wasted" || verdict === "restored" || verdict === "neutral"
                ? (verdict as Session["quality"])
                : null,
            tag: String(row.tag || "") || null,
            distractions: Number(row.driftTaps || 0),
            note: String(row.note || "") || null,
            source: "manual",
            remoteId: syncId,
          };
        })
        .filter(Boolean);

      const out = await fetch("/api/sessions/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rows: payload }),
      }).then((x) => x.json());
      // restore the profile that was pushed with the ledger (theme, tones, goal, cadence)
      const sheetSettings = (res.settings || []) as { owner?: string }[];
      const mine = sheetSettings.find((r) => String(r.owner) === owner) || sheetSettings[0];
      const parsed = parseSettingsRow(mine as never);
      if (parsed && onSettings) onSettings(parsed);
      const stamp = new Date().toISOString();
      setStatus({
        tone: "ok",
        text: `Pulled ${out.inserted ?? 0} new intervals (${out.skipped ?? 0} already on record), ${createdTasks.length - tasks.length} tasks, ${createdRoutines.length - routines.length} combinations.`,
      });
      set({ sheetLastSync: stamp, sheetLastResult: `pulled ${out.inserted ?? 0} rows` });
      say(`Imported ${out.inserted ?? 0} intervals from the sheet.`);
      onImported();
      void names;
      void rNames;
    });

  const flush = () =>
    guard("flush", async () => {
      const n = await flushQueue(settings.sheetUrl, settings.sheetSecret);
      setStatus({ tone: "ok", text: n ? `Flushed ${n} queued interval(s).` : "Nothing queued — the sheet is current." });
      say(n ? `Sent ${n} queued intervals.` : "Nothing was waiting to sync.");
    });

  const wipe = () =>
    guard("wipe", async () => {
      if (!window.confirm("Delete all rows from the Sessions, Tasks and Routines tabs? Your Cadence data stays.")) return;
      const res = await sheets.wipe(settings.sheetUrl, settings.sheetSecret);
      if (!res.ok) throw new Error(res.error || "Wipe failed");
      setStatus({ tone: "bad", text: `Sheet cleared: ${res.wiped?.sessions ?? 0} interval rows removed.` });
      set({ sheetLastSync: new Date().toISOString(), sheetLastResult: "sheet wiped" });
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT);
      say("Apps Script copied — paste it into the editor.");
    } catch {
      setShowCode(true);
      say("Clipboard blocked — select the code and copy manually.");
    }
  };

  const download = () => {
    const blob = new Blob([APPS_SCRIPT], { type: "text/javascript" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "CadenceBackend.gs";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      <Panel
        eyebrow="google sheets backend"
        title="Apps Script connection"
        right={
          <Tag color={linked ? "#85a468" : "#b3a595"} solid={linked}>
            {linked ? "configured" : "not set"}
          </Tag>
        }
      >
        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Field
            label="Web app URL (ends in /exec)"
            hint="Deploy → Web app → copy the URL. Stored on this device and in your settings row."
            error={sheetUrlProblem(settings.sheetUrl) ?? undefined}
          >
            <input
              className="field mono"
              placeholder="https://script.google.com/macros/s/AKfycb…/exec"
              value={settings.sheetUrl}
              spellCheck={false}
              aria-invalid={!linked && settings.sheetUrl.length > 0}
              onChange={(e) => set({ sheetUrl: e.target.value })}
            />
          </Field>
          <Field label="Secret" hint="Must equal SECRET in the script.">
            <div className="flex gap-2">
              <input
                className="field mono"
                type={revealSecret ? "text" : "password"}
                placeholder="any long phrase"
                value={settings.sheetSecret}
                onChange={(e) => set({ sheetSecret: e.target.value })}
              />
              <Btn variant="outline" onClick={() => setRevealSecret((v) => !v)} aria-label={revealSecret ? "Hide secret" : "Show secret"}>
                {revealSecret ? "hide" : "show"}
              </Btn>
            </div>
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Btn variant="primary" onClick={test} disabled={!!busy} icon={<span aria-hidden>{busy === "test" ? "…" : "⚡"}</span>}>
            {busy === "test" ? "Testing…" : "Test connection"}
          </Btn>
          <Btn variant="soft" onClick={push} disabled={!!busy} title="Send every interval, task and combination to the sheet">
            {busy === "push" ? "Pushing…" : `Push all (${sessions.length})`}
          </Btn>
          <Btn variant="soft" onClick={pull} disabled={!!busy} title="Import the sheet into this deployment — use it after a fresh deploy">
            {busy === "pull" ? "Pulling…" : "Pull from sheet"}
          </Btn>
          <Btn variant="outline" onClick={flush} disabled={!!busy}>
            Flush queue{queue ? ` (${queue})` : ""}
          </Btn>
          <Btn variant="danger" onClick={wipe} disabled={!!busy}>
            Wipe sheet rows
          </Btn>
          <Chip onClick={() => setShowCode((v) => !v)} active={showCode}>
            {showCode ? "Hide" : "Show"} the Apps Script
          </Chip>
        </div>

        <p
          role="status"
          className={cx(
            "mt-3 rounded-lg border px-3 py-2 text-[12.5px]",
            status.tone === "ok"
              ? "border-moss/50 bg-moss/10 text-cream"
              : status.tone === "bad"
                ? "border-rust/50 bg-rust/10 text-cream"
                : "hairline bg-ink-900/50 text-cream-mute",
          )}
        >
          {status.text}
        </p>

        <Field as="group" label="Sync cadence" hint="the app pushes local changes and pulls remote rows on this loop">
          <div className="flex flex-wrap items-center gap-1.5">
            {[1, 2, 5, 15, 60].map((s) => (
              <Chip key={s} active={(settings.syncSeconds || 2) === s} onClick={() => set({ syncSeconds: s })}>
                every {s}s
              </Chip>
            ))}
            <span className="mono ml-2 text-[12px] text-cream-mute">
              default 2s · push is instant, remote rows are re-read every 15s
            </span>
          </div>
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle
            checked={settings.sheetAutoPush}
            onChange={(v) => {
              set({ sheetAutoPush: v });
              if (v && !linked) say("Auto-push is on, but add the /exec URL for it to reach the sheet.");
            }}
            label="Auto-push finished intervals"
            hint="each logged block is appended as it happens; offline rows queue up"
          />
          <Toggle
            checked={settings.sheetAutoPull}
            onChange={(v) => set({ sheetAutoPull: v })}
            label="Suggest a pull when this ledger is empty"
            hint="useful right after deploying to Vercel"
          />
        </div>

        <div className="mono mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-cream-mute">
          <span>last sync: {short(settings.sheetLastSync)}</span>
          <span>last result: {settings.sheetLastResult ?? "—"}</span>
          <span>
            {sessions.length} intervals · {fmtMin(totalMin)} of work · {tasks.length} tasks · {routines.length} combinations
          </span>
          <Info text="The sheet is a mirror you can also edit or pivot in Google Sheets. Pull matches rows by their syncId, so pushing twice never duplicates." />
        </div>
      </Panel>

      <Panel
        eyebrow="apps script"
        title="Put this in your spreadsheet"
        right={
          <>
            <Btn size="sm" variant="outline" onClick={copy}>
              Copy code
            </Btn>
            <Btn size="sm" variant="soft" onClick={download}>
              Download Code.gs
            </Btn>
          </>
        }
      >
        <ol className="grid gap-2.5 sm:grid-cols-2">
          {SHEET_STEPS.map((s) => (
            <li key={s.n} className="flex gap-3 rounded-xl border hairline bg-ink-900/45 p-3.5">
              <span className="mono flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal/20 text-[13.5px] font-bold text-teal">
                {s.n}
              </span>
              <span>
                <span className="block text-[14px] font-semibold text-cream">{s.title}</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-cream-mute">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>

        <h3 className="eyebrow mt-5 mb-2">Tabs the script maintains</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {SHEET_TABS.map((t) => (
            <li key={t.name} className="rounded-lg border hairline bg-ink-900/40 px-3 py-2.5">
              <span className="mono block text-[13px] font-bold text-amber">{t.name}</span>
              <span className="block text-[12.5px] text-cream-dim">{t.blurb}</span>
              <span className="mono mt-1 block text-[11.5px] leading-snug text-cream-mute">{t.cols}</span>
            </li>
          ))}
        </ul>

        {showCode && (
          <div className="mt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow">Code.gs — Extensions → Apps Script</span>
              <span className="mono text-[11.5px] text-cream-mute">{APPS_SCRIPT.split("\n").length} lines</span>
            </div>
            <pre className="mono max-h-[440px] overflow-auto rounded-xl border hairline bg-ink-950/80 p-4 text-[11.5px] leading-relaxed text-cream-dim">
              <code>{APPS_SCRIPT}</code>
            </pre>
            <p className="mt-2 text-[12px] text-cream-mute">
              Change <span className="mono text-amber">var SECRET</span> in line 15 before you deploy, then paste the same
              value into the Secret field above.
            </p>
            <SrOnly>The complete Google Apps Script source used by Cadence to store data in your spreadsheet.</SrOnly>
          </div>
        )}
      </Panel>

      <Panel eyebrow="after you deploy" title="Nothing left to configure" bodyClass="p-4">
        <ul className="flex flex-col gap-2.5 text-[12.5px] text-cream-mute">
          <li className="flex gap-2.5">
            <span aria-hidden className="mono text-moss">✓</span>
            <span>
              <b className="text-cream-dim">No environment variables.</b> The URL and secret live in this panel, in your
              account profile — not in the build. Nothing to redeploy when you change them.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden className="mono text-moss">✓</span>
            <span>
              <b className="text-cream-dim">No database service.</b> Your spreadsheet is the store; the browser cache
              only makes the first paint instant.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden className="mono text-moss">✓</span>
            <span>
              <b className="text-cream-dim">Automatic relay.</b> Cadence calls Google straight from the browser; if a
              network blocks that, the same request is retried through the app server, so a locked-down laptop or phone
              still syncs.
            </span>
          </li>
        </ul>

        <h3 className="eyebrow mt-5 mb-2">If a test fails, it is one of these</h3>
        <ul className="flex flex-col gap-2 text-[12.5px] text-cream-mute">
          <Trouble
            fix="Open Deploy → Manage deployments → latest → copy the Web app URL. It must end in /exec, not /edit or /dev."
          >
            “The URL must end in /exec” — you pasted the editor link.
          </Trouble>
          <Trouble fix="Re-deploy with “Who has access: Anyone”. Private deployments redirect to a Google sign-in page, which the app cannot follow.">
            “Google asked for a sign-in” — the deployment is restricted.
          </Trouble>
          <Trouble fix="Save the SECRET in the script, Deploy → New deployment (a new version), then paste the same value here.">
            “wrong secret” — the script and this panel disagree, or you edited without re-deploying.
          </Trouble>
          <Trouble fix="Press Test connection again; if the tabs are missing, open the Apps Script editor and run setup_ once.">
            “answered with a web page” — the deployment version is stale or the script failed to save.
          </Trouble>
        </ul>
      </Panel>
    </div>
  );
}

function Trouble({ children, fix }: { children: React.ReactNode; fix: string }) {
  return (
    <li className="rounded-lg border hairline bg-ink-900/45 px-3 py-2.5">
      <span className="block text-[13px] text-cream-dim">{children}</span>
      <span className="mt-0.5 block text-[12px] text-cream-mute">{fix}</span>
    </li>
  );
}
