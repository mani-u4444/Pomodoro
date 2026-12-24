"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Btn, Chip, Field, Panel, Tag, cx } from "./ui";
import { IconMark, IconPlus, IconTrash, IconCheck } from "./icons";
import { isSheetUrl, parseSettingsRow, routineRow, sessionRow, settingsRow, sheets, taskRow } from "@/lib/gsync";
import type { Routine, Session, Settings, Task } from "@/lib/types";
import { fmtMin } from "@/lib/utils";

export type Me = { id: number; username: string; name: string | null; role: "admin" | "member" } | null;
type ManagedUser = {
  id: number;
  username: string;
  name: string | null;
  role: string;
  active: boolean;
  lastSeen: string | null;
};

/* --------------------------------- auth gate -------------------------------- */

const PROFILE = "cadence.profile.v1";

export function AuthGate({ onSignedIn }: { onSignedIn: (me: Me) => void }) {
  const [localMode, setLocalMode] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [form, setForm] = useState({ username: "", password: "", name: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState({ username: "cadence", password: "cadence123" });

  useEffect(() => {
    const stored = (() => {
      try {
        return JSON.parse(localStorage.getItem(PROFILE) || "null") as Me;
      } catch {
        return null;
      }
    })();
    fetch("/api/auth")
      .then((r) => r.json())
      .then((d) => {
        if (d?.user) onSignedIn(d.user);
        if (d?.demo) setDemo(d.demo);
        const available = d?.authAvailable !== false;
        setLocalMode(!available);
        // a sheet-only deployment has no account store: reuse the device profile
        if (!available && stored) onSignedIn(stored);
      })
      .catch(() => {
        setLocalMode(true);
        if (stored) onSignedIn(stored);
        else setError("Cannot reach the app server — pick a profile below to continue on this device.");
      });
  }, [onSignedIn]);

  const continueLocal = () => {
    const username = (form.username || "me").trim().toLowerCase();
    const profile: Me = { id: 1, username, name: form.name.trim() || username, role: "admin" };
    try {
      localStorage.setItem(PROFILE, JSON.stringify(profile));
    } catch {
      /* private mode */
    }
    onSignedIn(profile);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: mode, ...form }),
      }).then((r) => r.json());
      if (res?.error) setError(res.error);
      else if (res?.user) onSignedIn(res.user);
    } catch {
      setError("Network error — try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-bg flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="panel w-full max-w-[420px] p-6">
        <div className="flex items-center gap-3">
          <IconMark className="h-10 w-10 text-amber" aria-hidden />
          <div>
            <h1 className="text-[24px] font-extrabold leading-none text-cream">Cadence</h1>
            <p className="mono mt-1 text-[11px] uppercase tracking-[0.18em] text-cream-mute">interval lab · time ledger</p>
          </div>
        </div>

        <div className="mt-5 flex gap-1.5" role="group" aria-label="Choose sign in or sign up">
          <Chip active={mode === "login"} onClick={() => setMode("login")}>
            Sign in
          </Chip>
          <Chip active={mode === "signup"} onClick={() => setMode("signup")}>
            Create account
          </Chip>
        </div>

        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {mode === "signup" && (
            <Field label="Display name" hint="Optional — shown in the header.">
              <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" />
            </Field>
          )}
          <Field label="Username" required>
            <input
              className="field mono"
              autoComplete="username"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder={mode === "signup" ? "letters and numbers" : demo.username}
            />
          </Field>
          <Field label="Password" required hint={mode === "signup" ? "8+ characters, with a capital or a number" : undefined}>
            <input
              className="field mono"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </Field>

          {error && (
            <p role="alert" className="rounded-lg border border-rust/50 bg-rust/12 px-3 py-2 text-[13px] text-cream">
              {error}
            </p>
          )}

          <Btn type="submit" variant="primary" size="lg" disabled={busy || localMode}>
            {busy ? "Working…" : mode === "login" ? "Sign in" : "Create my account"}
          </Btn>

          {localMode && (
            <>
              <Btn type="button" variant="soft" size="lg" onClick={continueLocal}>
                Use this device profile
              </Btn>
              <p className="text-[12px] leading-snug text-cream-mute">
                No account store is attached to this deployment, so Cadence keeps your profile in this browser. Your
                intervals, tasks, combinations and settings are still written to your Google Sheet — nothing needs a
                database, an API key or an environment variable.
              </p>
            </>
          )}
        </form>

        <div className="mono mt-5 rounded-xl border hairline bg-ink-900/50 px-4 py-3 text-[12.5px] leading-relaxed text-cream-mute">
          <span className="eyebrow block">{localMode ? "storage" : "starter account"}</span>
          {localMode ? (
            <span className="block">
              Your ledger, tasks, combinations and profile sync to your <b className="text-amber">Google Sheet</b> every
              couple of seconds. Paste the Apps Script URL in Settings → Google Sheets backend once you are in.
            </span>
          ) : (
            <>
              user <b className="text-amber">{demo.username}</b> · pass <b className="text-amber">{demo.password}</b>
              <span className="mt-1 block">Sign in with it, then open Settings → People to add your own users.</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- users panel ------------------------------- */

export function UsersPanel({ me }: { me: Me }) {
  const [rows, setRows] = useState<ManagedUser[]>([]);
  const [form, setForm] = useState({ username: "", name: "", password: "", role: "member" });
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/users").then((x) => x.json());
    if (Array.isArray(r)) setRows(r);
    else setMsg({ tone: "bad", text: r?.error || "Could not load users." });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then((r) => r.json());
    setBusy(false);
    if (res?.error) setMsg({ tone: "bad", text: res.error });
    else {
      setMsg({ tone: "ok", text: `${body.action ?? "create"} done.` });
      void load();
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Panel eyebrow="accounts" title="People who can use this ledger" right={<Tag color={me?.role === "admin" ? "#85a468" : "#b58a6a"}>{me?.role}</Tag>}>
        <form
          className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            void post({ action: "create", ...form });
            setForm({ username: "", name: "", password: "", role: "member" });
          }}
        >
          <Field label="Username" required>
            <input className="field mono" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </Field>
          <Field label="Display name">
            <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Password" required>
            <input className="field mono" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <div className="flex items-end gap-2">
            <select
              aria-label="Role for the new user"
              className="field !w-auto"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="member">member</option>
              <option value="admin">admin</option>
            </select>
            <Btn type="submit" variant="primary" disabled={busy} icon={<IconPlus className="h-4 w-4" />}>
              Add
            </Btn>
          </div>
        </form>

        {msg && (
          <p
            role="status"
            className={cx(
              "mt-3 rounded-lg border px-3 py-2 text-[12.5px]",
              msg.tone === "ok" ? "border-moss/50 bg-moss/10 text-cream" : "border-rust/50 bg-rust/10 text-cream",
            )}
          >
            {msg.text}
          </p>
        )}

        <ul className="mt-4 flex flex-col gap-2">
          {rows.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border hairline bg-ink-900/45 px-3.5 py-3">
              <span className="mono text-[13.5px] font-bold text-cream">{u.username}</span>
              <span className="text-[12.5px] text-cream-mute">{u.name || "—"}</span>
              <Tag color={u.role === "admin" ? "#e6a244" : "#4fa39c"}>{u.role}</Tag>
              {!u.active && <Tag color="#cf6238">disabled</Tag>}
              <span className="mono ml-auto text-[11.5px] text-cream-mute">
                {u.lastSeen ? `seen ${new Date(u.lastSeen).toLocaleDateString()}` : "never signed in"}
              </span>
              <div className="flex gap-1.5">
                <Btn
                  size="sm"
                  variant="outline"
                  onClick={() => void post({ action: "update", id: u.id, active: !u.active })}
                  aria-label={u.active ? `Disable ${u.username}` : `Enable ${u.username}`}
                >
                  {u.active ? "Disable" : "Enable"}
                </Btn>
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const pw = window.prompt(`New password for ${u.username} (8+ chars):`);
                    if (pw) void post({ action: "update", id: u.id, password: pw });
                  }}
                >
                  Reset pass
                </Btn>
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => void post({ action: "update", id: u.id, role: u.role === "admin" ? "member" : "admin" })}
                >
                  {u.role === "admin" ? "demote" : "promote"}
                </Btn>
                {u.id !== me?.id && (
                  <Btn
                    size="sm"
                    variant="danger"
                    icon={<IconTrash className="h-4 w-4" />}
                    aria-label={`Delete ${u.username}`}
                    onClick={() => {
                      if (window.confirm(`Delete ${u.username}?`)) void post({ action: "remove", id: u.id });
                    }}
                  />
                )}
              </div>
            </li>
          ))}
          {!rows.length && <li className="text-[13px] text-cream-mute">No accounts yet.</li>}
        </ul>
      </Panel>
    </div>
  );
}

/* ------------------------------ 2-second sync loop -------------------------- */

export type SyncState = { status: "off" | "idle" | "syncing" | "error"; last: number | null; queued: number; detail: string };

export function useSheetSync({
  settings,
  sessions,
  tasks,
  routines,
  owner,
  onRemote,
  onRemoteSettings,
}: {
  settings: Settings;
  sessions: Session[];
  tasks: Task[];
  routines: Routine[];
  owner: string;
  onRemote: (payload: { sessions: Session[]; tasks: Task[]; routines: Routine[] }) => void;
  onRemoteSettings?: (row: Record<string, unknown>) => void;
}) {
  const [state, setState] = useState<SyncState>({ status: "off", last: null, queued: 0, detail: "Sheets sync is off" });
  const dirty = useRef<Set<number>>(new Set());
  const cfgRef = useRef(settings);
  const dataRef = useRef({ sessions, tasks, routines });
  const pulledRef = useRef(0);
  cfgRef.current = settings;
  dataRef.current = { sessions, tasks, routines };

  const markDirty = useCallback((id: number) => {
    dirty.current.add(id);
    setState((s) => ({ ...s, queued: dirty.current.size }));
  }, []);

  useEffect(() => {
    const cfg = settings;
    if (!cfg.sheetUrl || !isSheetUrl(cfg.sheetUrl)) {
      setState({ status: "off", last: null, queued: dirty.current.size, detail: "No /exec URL set — open Settings → Google Sheets" });
      return;
    }
    let alive = true;
    const every = Math.max(1, cfg.syncSeconds || 2) * 1000;

    const tick = async () => {
      const c = cfgRef.current;
      const d = dataRef.current;
      const names = new Map(d.tasks.map((t) => [t.id, t.name]));
      const rNames = new Map(d.routines.map((r) => [r.id, r.name]));
      const pending = d.sessions.filter((s) => dirty.current.has(s.id));
      if (!pending.length && Date.now() - pulledRef.current < 15000) return;
      setState((s) => ({ ...s, status: "syncing", queued: pending.length }));
      try {
        if (pending.length) {
          const res = await sheets.push(c.sheetUrl, c.sheetSecret, {
            sessions: pending.map((s) => sessionRow(s, names, rNames)),
            tasks: d.tasks.map(taskRow),
            routines: d.routines.map(routineRow),
            settings: [settingsRow({ ...c, sheetSecret: "***" }, owner)],
          });
          if (!res.ok) throw new Error(res.error || "sheet refused the write");
          pending.forEach((s) => dirty.current.delete(s.id));
        }
        if (Date.now() - pulledRef.current > 15000) {
          pulledRef.current = Date.now();
          const res = await sheets.pull(c.sheetUrl, c.sheetSecret);
          if (res.ok && Array.isArray(res.sessions) && res.sessions.length) {
            onRemote({
              sessions: res.sessions as unknown as Session[],
              tasks: (res.tasks || []) as unknown as Task[],
              routines: (res.routines || []) as unknown as Routine[],
            });
          }
          if (res?.ok && Array.isArray(res.settings)) {
            const mine = (res.settings as { owner?: string }[]).find((r) => String(r.owner) === owner);
            const parsed = parseSettingsRow(mine as never);
            if (parsed && onRemoteSettings) onRemoteSettings(parsed);
          }
        }
        if (!alive) return;
        setState({
          status: "idle",
          last: Date.now(),
          queued: dirty.current.size,
          detail: `Synced ${pending.length ? `${pending.length} row(s)` : "— no local changes"}`,
        });
      } catch (e) {
        if (!alive) return;
        setState({
          status: "error",
          last: Date.now(),
          queued: dirty.current.size,
          detail: e instanceof Error ? e.message : "sync failed",
        });
      }
    };

    void tick();
    const id = window.setInterval(() => void tick(), every);
    const onVisible = () => document.visibilityState === "visible" && void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [settings.sheetUrl, settings.sheetSecret, settings.syncSeconds, owner, onRemote, onRemoteSettings]);

  return { state, markDirty };
}

export function SyncPill({ state }: { state: SyncState }) {
  const color = state.status === "error" ? "#cf6238" : state.status === "off" ? "#b3a595" : state.status === "syncing" ? "#e6a244" : "#85a468";
  return (
    <span
      className="mono flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px]"
      style={{ borderColor: `${color}66`, color, background: `${color}14` }}
      title={state.detail}
      aria-label={`Sync ${state.status}. ${state.detail}${state.queued ? ` ${state.queued} waiting.` : ""}`}
    >
      <span
        aria-hidden
        className={cx("h-2 w-2 rounded-full", state.status === "syncing" && "anim-breathe")}
        style={{ background: color }}
      />
      sheets {state.status === "off" ? "off" : state.status}
      {state.queued > 0 && ` · ${state.queued}`}
      {state.last && state.status !== "off" && (
        <span className="hidden text-cream-mute sm:inline">
          {new Date(state.last).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </span>
      )}
    </span>
  );
}

export const fmtLastSync = (ms: number | null) => (ms ? new Date(ms).toLocaleTimeString() : "never");
export const IconOk = IconCheck;
export const minutesLabel = fmtMin;
