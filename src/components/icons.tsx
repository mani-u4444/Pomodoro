import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  viewBox: "0 0 24 24",
};

export const IconPlay = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8 5.5 19 12 8 18.5z" fill="currentColor" stroke="none" />
  </svg>
);
export const IconPause = (p: P) => (
  <svg {...base} {...p}>
    <rect x="7" y="5" width="3.4" height="14" rx="1" fill="currentColor" stroke="none" />
    <rect x="13.6" y="5" width="3.4" height="14" rx="1" fill="currentColor" stroke="none" />
  </svg>
);
export const IconSkip = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 6l8 6-8 6z" fill="currentColor" stroke="none" />
    <path d="M18 5v14" />
  </svg>
);
export const IconReset = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 12a8 8 0 1 0 3-6.2" />
    <path d="M3.4 4.2v4.2h4.2" />
  </svg>
);
export const IconStop = (p: P) => (
  <svg {...base} {...p}>
    <rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none" />
  </svg>
);
export const IconPlus = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconMinus = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 12h14" />
  </svg>
);
export const IconTrash = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 7h16M9 7V4.8h6V7M6.5 7l.9 12.2h9.2L17.5 7" />
  </svg>
);
export const IconClose = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const IconCheck = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4.5 12.5l5 5 10-11" />
  </svg>
);
export const IconChevron = (p: P) => (
  <svg {...base} {...p}>
    <path d="M9 5l7 7-7 7" />
  </svg>
);
export const IconClock = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8.4" />
    <path d="M12 7.6V12l3.2 2" />
  </svg>
);
export const IconCalendar = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.6" y="5.2" width="16.8" height="15.2" rx="2.4" />
    <path d="M3.6 10h16.8M8.4 3.6v3.2M15.6 3.6v3.2" />
  </svg>
);
export const IconLedger = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 3.8h14v16.4H5z" />
    <path d="M8.4 8.4h7.2M8.4 12h7.2M8.4 15.6h4.4" />
  </svg>
);
export const IconChart = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 20V5M4 20h16" />
    <path d="M8 20v-6M12.5 20V9.5M17 20v-8.5" />
  </svg>
);
export const IconLayers = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3.5 21 8l-9 4.5L3 8z" />
    <path d="M4.4 12.2 12 16l7.6-3.8M4.4 16.2 12 20l7.6-3.8" />
  </svg>
);
export const IconTask = (p: P) => (
  <svg {...base} {...p}>
    <rect x="4" y="4.4" width="16" height="15.2" rx="2.6" />
    <path d="M8.4 10.2l2 2 3.4-3.8M8.4 15.6l2 2 3.4-3.8" />
  </svg>
);
export const IconBolt = (p: P) => (
  <svg {...base} {...p}>
    <path d="M13.4 2.8 5.6 13.6h4.6l-1.2 7.6 8.4-11.4h-4.9z" />
  </svg>
);
export const IconLeaf = (p: P) => (
  <svg {...base} {...p}>
    <path d="M20 4c-9 0-14.4 3.6-14.4 10A5.6 5.6 0 0 0 11 19.6C17.2 19.6 20 13 20 4z" />
    <path d="M5.6 19.6C8 15 12 11.8 16 10" />
  </svg>
);
export const IconFlame = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 2.8c3.6 4 6.4 6.4 6.4 10.4A6.4 6.4 0 0 1 12 21a6.4 6.4 0 0 1-6.4-7.8c1.2 1.4 2.4 1.8 3.4 1.2-.8-3.2 1-5.6 3-8z" />
  </svg>
);
export const IconGhost = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 20V10a7 7 0 0 1 14 0v10l-2.3-1.8L14.4 20l-2.4-1.8L9.6 20l-2.3-1.8z" />
    <path d="M9.6 10.4h.1M14.3 10.4h.1" />
  </svg>
);
export const IconSettings = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 3v2.4M12 18.6V21M4.2 7.6l2 1.2M17.8 15.2l2 1.2M4.2 16.4l2-1.2M17.8 8.8l2-1.2" />
  </svg>
);
export const IconDownload = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 4v10.5M7.6 10.6 12 15l4.4-4.4M4.6 19.4h14.8" />
  </svg>
);
export const IconCopy = (p: P) => (
  <svg {...base} {...p}>
    <rect x="8.6" y="3.6" width="11.8" height="14.4" rx="2.2" />
    <path d="M15.4 20.4H5.6A2 2 0 0 1 3.6 18.4V7.6" />
  </svg>
);
export const IconEdit = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4.5 19.5h4l10-10-4-4-10 10z" />
    <path d="M13.5 6.5l4 4" />
  </svg>
);
export const IconEye = (p: P) => (
  <svg {...base} {...p}>
    <path d="M2.6 12S6 6.4 12 6.4 21.4 12 21.4 12 18 17.6 12 17.6 2.6 12 2.6 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);
export const IconWave = (p: P) => (
  <svg {...base} {...p}>
    <path d="M2 14c2.6 0 2.6-6 5.2-6s2.6 8 5.2 8 2.6-8 5.2-8S20.2 14 22 14" />
  </svg>
);
export const IconMark = (p: P) => (
  <svg viewBox="0 0 40 40" fill="none" {...p}>
    <circle cx="20" cy="20" r="17" stroke="currentColor" strokeWidth="1.4" opacity="0.35" />
    <circle cx="20" cy="20" r="17" stroke="currentColor" strokeWidth="2.4" strokeDasharray="80 27" strokeLinecap="round" />
    <path d="M20 9.5V20l6.8 4.4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);
