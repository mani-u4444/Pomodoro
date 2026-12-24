import type { Settings } from "./types";

/**
 * Settings are kept in three places so nothing depends on a server database:
 * the app's own store when one is configured, this browser (immediately), and
 * your Google Sheet (pushed with the rest of the ledger).
 */
const KEY = "cadence.settings.v1";
const DATA = "cadence.data.v1";

export function loadPrefs(): Partial<Settings> | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Partial<Settings>) : null;
  } catch {
    return null;
  }
}

export function savePrefs(next: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode / quota */
  }
}

/** last known ledger, so a reload without a server still shows your day */
export function cacheData(payload: unknown) {
  try {
    localStorage.setItem(DATA, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export function readCachedData<T = unknown>(): { at: number; data: T } | null {
  try {
    const raw = localStorage.getItem(DATA);
    if (!raw) return null;
    return JSON.parse(raw) as { at: number; data: T };
  } catch {
    return null;
  }
}
