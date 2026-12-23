import { playTone, toneFor } from "./tones";

export type ToneRole = "focus" | "break" | "cycle" | "tick";

/** the slice of settings the alert engine needs */
export type AlertConfig = {
  sound: boolean;
  volume: number;
  haptics: boolean;
  toneFocus: string;
  toneBreak: string;
  toneCycle: string;
  toneRandom?: boolean;
};

/** fire the alert the user assigned to this moment (respects the master switch) */
export function playAlert(role: ToneRole, cfg: AlertConfig) {
  if (!cfg.sound) return;
  const id = toneFor(role, cfg);
  playTone(id, cfg.volume, cfg.haptics);
  return id;
}

/** always plays, even if the master switch is off — used by the tone studio */
export function previewTone(id: string, cfg: Pick<AlertConfig, "volume" | "haptics">) {
  playTone(id, Math.max(0.25, cfg.volume), cfg.haptics);
}

export function notify(title: string, body: string, enabled: boolean) {
  if (!enabled || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, silent: true });
  } catch {
    /* ignore */
  }
}

export async function askNotifyPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted") return "granted";
  return Notification.requestPermission();
}

export function notifyStatus(): NotificationPermission | "unsupported" {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}
