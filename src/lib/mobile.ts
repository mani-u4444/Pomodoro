/**
 * Mobile helpers: vibration patterns, notifications, wake lock and PWA install.
 * Everything degrades silently when the platform does not support it.
 */

export type MobileStatus = {
  isTouch: boolean;
  isMobile: boolean;
  standalone: boolean;
  vibrate: boolean;
  notify: NotificationPermission | "unsupported";
  wakeLock: boolean;
  installable: boolean;
};

const PREFIX = [10, 60, 10];

export function mobileStatus(): MobileStatus {
  if (typeof window === "undefined") {
    return {
      isTouch: false,
      isMobile: false,
      standalone: false,
      vibrate: false,
      notify: "unsupported",
      wakeLock: false,
      installable: false,
    };
  }
  const mm = window.matchMedia("(pointer: coarse)");
  const narrow = window.matchMedia("(max-width: 820px)");
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return {
    isTouch: mm.matches,
    isMobile: mm.matches && narrow.matches,
    standalone,
    vibrate: "vibrate" in navigator,
    notify: typeof Notification === "undefined" ? "unsupported" : Notification.permission,
    wakeLock: "wakeLock" in navigator,
    installable: !!deferredPrompt,
  };
}

/** haptic patterns per moment — longer/urgent for a finished work block */
export const PATTERNS = {
  focusEnd: [...PREFIX, 120, 60, 120],
  breakEnd: [...PREFIX, 60, 40, 90],
  cycleEnd: [...PREFIX, 90, 60, 90, 60, 220],
  tap: [24],
  light: [12, 40, 12],
};

export function buzz(pattern: keyof typeof PATTERNS, enabled: boolean, strength = 1) {
  if (!enabled || typeof navigator === "undefined" || !("vibrate" in navigator)) return false;
  const p = PATTERNS[pattern].map((n) => Math.max(4, Math.round(n * Math.min(1.6, Math.max(0.3, strength)))));
  try {
    return navigator.vibrate(p);
  } catch {
    return false;
  }
}

/* ------------------------------- notifications ------------------------------ */

export async function ensureNotify(): Promise<NotificationPermission | "unsupported"> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/**
 * Mobile-grade alert. Uses the service worker's registration when available
 * (that is the only way an installed PWA on Android can show a notification
 * with the app icon and a tap-to-return action), then falls back to `new
 * Notification`, then to an in-page toast.
 */
export async function mobileAlert(
  title: string,
  body: string,
  opts: { enabled: boolean; haptic?: keyof typeof PATTERNS; strength?: number; tag?: string } = { enabled: true },
): Promise<"service-worker" | "plain" | "skipped"> {
  if (!opts.enabled) return "skipped";
  if (typeof window === "undefined") return "skipped";
  if (navigator.serviceWorker?.controller) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        const payload = {
          body,
          tag: opts.tag ?? "cadence-interval",
          icon: "/icon.svg",
          badge: "/icon.svg",
          renotify: true,
          requireInteraction: true,
          data: { url: window.location.href },
          ...(opts.haptic ? { vibrate: PATTERNS[opts.haptic] } : {}),
        };
        await reg.showNotification(title, payload as unknown as NotificationOptions);
        if (opts.haptic) buzz(opts.haptic, true, opts.strength);
        return "service-worker";
      }
    } catch {
      /* fall through */
    }
  }
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(title, { body, icon: "/icon.svg", silent: true });
      if (opts.haptic) buzz(opts.haptic, true, opts.strength);
      return "plain";
    } catch {
      /* ignore */
    }
  }
  if (opts.haptic) buzz(opts.haptic, true, opts.strength);
  return "skipped";
}

/* --------------------------------- wake lock -------------------------------- */

let lock: SleepLockContract | null = null;
type SleepLockContract = { release: () => Promise<void>; addEventListener: (t: string, cb: () => void) => void };

export async function requestWakeLock(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return false;
  try {
    lock = (await (navigator as unknown as { wakeLock: { request: (t: string) => Promise<SleepLockContract> } })
      .wakeLock.request("screen")) as SleepLockContract;
    lock.addEventListener("release", () => {
      lock = null;
    });
    return true;
  } catch {
    return false;
  }
}

export async function releaseWakeLock() {
  try {
    await lock?.release();
  } catch {
    /* ignore */
  }
  lock = null;
}

export function hasWakeLock() {
  return !!lock;
}

/* ------------------------------ install prompt ----------------------------- */

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferredPrompt: PromptEvent | null = null;

export function watchInstall(cb: (canInstall: boolean) => void) {
  if (typeof window === "undefined") return () => undefined;
  const onBefore = (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as PromptEvent;
    cb(true);
  };
  const onInstalled = () => {
    deferredPrompt = null;
    cb(false);
  };
  window.addEventListener("beforeinstallprompt", onBefore);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onBefore);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export async function runInstall(): Promise<string | null> {
  if (!deferredPrompt) return null;
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  return choice.outcome;
}
