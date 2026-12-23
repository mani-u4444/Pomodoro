"use client";

import { useEffect, useState } from "react";
import { THEMES, applyTheme, themeById } from "@/lib/themes";
import {
  buzz,
  ensureNotify,
  hasWakeLock,
  mobileStatus,
  releaseWakeLock,
  requestWakeLock,
  runInstall,
  watchInstall,
  type MobileStatus,
} from "@/lib/mobile";
import { Btn, Field, Info, Panel, Segmented, SrOnly, Tag, Toggle, cx } from "./ui";
import type { Settings } from "@/lib/types";

type Props = {
  settings: Settings;
  onSave: (next: Settings) => void;
  say: (msg: string) => void;
};

export default function AppearancePanel({ settings, onSave, say }: Props) {
  const [status, setStatus] = useState<MobileStatus | null>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [awake, setAwake] = useState(false);

  useEffect(() => {
    setStatus(mobileStatus());
    setAwake(hasWakeLock());
    return watchInstall((v) => {
      setCanInstall(v);
      setStatus(mobileStatus());
    });
  }, []);

  const set = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    onSave(next);
    if (patch.theme || patch.density) applyTheme(next.theme, next.density);
  };

  const testVibe = () => {
    const ok = buzz("cycleEnd", true);
    say(ok ? "Played the chain-complete pattern." : "This browser/device does not expose vibration.");
  };

  const testNotify = async () => {
    const perm = await ensureNotify();
    setStatus(mobileStatus());
    if (perm !== "granted") {
      say(perm === "unsupported" ? "Notifications are unsupported here." : "Notification permission was refused.");
      return;
    }
    buzz("focusEnd", settings.haptics);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification("25 minutes of work logged", {
          body: "Cadence · tap to open the console",
          icon: "/icon.svg",
        });
        say("Notification sent — check your shade or lock screen.");
      } catch {
        say("Permission granted, but the browser refused to display it.");
      }
    }
  };

  const toggleAwake = async () => {
    if (awake || hasWakeLock()) {
      await releaseWakeLock();
      setAwake(false);
      set({ keepAwake: false });
      say("Screen may now sleep as usual.");
    } else {
      const ok = await requestWakeLock();
      setAwake(ok);
      set({ keepAwake: ok });
      say(ok ? "Screen kept awake while the tab is visible." : "This browser blocked the wake lock.");
    }
  };

  const install = async () => {
    const outcome = await runInstall();
    if (!outcome) say("No install prompt available — use your browser menu → Add to Home screen.");
    else say(`Install was ${outcome}.`);
  };

  const active = themeById(settings.theme);

  return (
    <div className="flex flex-col gap-4">
      <Panel
        eyebrow="appearance"
        title="Pick a tone of interface"
        right={<Tag color={active.mode === "dark" ? "#7f8ac4" : "#b58a6a"}>{active.mode}</Tag>}
      >
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {THEMES.map((t) => {
            const on = t.id === active.id;
            return (
              <li key={t.id}>
                <button
                  onClick={() => {
                    set({ theme: t.id });
                    say(`${t.name} applied.`);
                  }}
                  aria-pressed={on}
                  className={cx(
                    "lift flex w-full flex-col gap-2 rounded-xl border p-3 text-left transition",
                    on ? "border-amber bg-amber/10 ring-1 ring-amber/30" : "hairline hover:border-cream/30",
                  )}
                >
                  <span aria-hidden className="flex h-8 overflow-hidden rounded-md border hairline">
                    <span className="flex-[2]" style={{ background: t.swatch[0] }} />
                    <span style={{ background: t.swatch[1] }} />
                    <span style={{ background: t.swatch[2] }} />
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-cream">{t.name}</span>
                    {on && <span className="mono text-[11px] text-amber">active</span>}
                  </span>
                  <span className="text-[11.5px] leading-snug text-cream-mute">{t.blurb}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field as="group" label="Density" hint="compact shrinks padding, gaps and cards — better on small screens">
            <Segmented
              label="Interface density"
              value={settings.density}
              onChange={(v) => set({ density: v as Settings["density"] })}
              options={[
                { value: "cozy", label: "Cozy" },
                { value: "compact", label: "Compact" },
              ]}
            />
          </Field>
          <Toggle
            checked={settings.keepAwake}
            onChange={() => void toggleAwake()}
            label="Keep the screen awake while running"
            hint={status?.wakeLock ? "uses the wake-lock API on this device" : "not supported in this browser"}
          />
        </div>
      </Panel>

      <Panel eyebrow="phone & tablet" title="Alerts on the go" right={<Info text="Installed (standalone) mode is what lets Android show interval alerts with the app icon and vibrate the phone." />}>
        <dl className="mono grid grid-cols-2 gap-x-4 gap-y-2 text-[12px] sm:grid-cols-4">
          <Stat k="device" v={status?.isMobile ? "touch / mobile" : status?.isTouch ? "touch" : "desktop"} />
          <Stat k="display" v={status?.standalone ? "installed app" : "browser tab"} />
          <Stat k="vibration" v={status?.vibrate ? "supported" : "not available"} />
          <Stat k="notifications" v={status?.notify ?? "unknown"} />
        </dl>

        <div className="mt-4 flex flex-wrap gap-2">
          <Btn variant="primary" onClick={testVibe} icon={<span aria-hidden>⇥</span>}>
            Test vibration
          </Btn>
          <Btn variant="soft" onClick={testNotify}>
            Test notification
          </Btn>
          <Btn variant="outline" onClick={toggleAwake} aria-pressed={awake}>
            {awake ? "Release wake lock" : "Keep screen awake"}
          </Btn>
          {canInstall && (
            <Btn variant="outline" onClick={install}>
              Install Cadence
            </Btn>
          )}
        </div>

        <Toggle
          checked={settings.haptics}
          onChange={(v) => set({ haptics: v })}
          label="Vibrate with every alert tone"
          hint="fires the tone's haptic pattern when an interval ends"
        />

        {!status?.standalone && (
          <p className="mt-3 rounded-lg border hairline bg-ink-900/50 px-3.5 py-3 text-[12.5px] leading-relaxed text-cream-mute">
            <b className="text-cream-dim">For lock-screen alerts on your phone:</b> open Cadence in Chrome on Android →
            menu → <i>Add to Home screen</i> (Safari on iOS → Share → <i>Add to Home Screen</i>). Launched from that icon
            the app runs standalone, keeps a service worker registered, and can show interval notifications with the
            Cadence icon plus a vibration pattern. In a plain browser tab you still get sound, the on-page banner and
            vibration.
          </p>
        )}
        <SrOnly>Device capability report for vibration, notifications, wake lock and install state.</SrOnly>
      </Panel>
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg border hairline bg-ink-900/45 px-3 py-2">
      <dt className="eyebrow">{k}</dt>
      <dd className="mt-0.5 text-cream-dim">{v}</dd>
    </div>
  );
}
