export type StepKind = "focus" | "short" | "long" | "free";

export type RoutineStep = {
  kind: StepKind;
  label: string;
  minutes: number;
  repeat: number;
};

export type Segment = {
  kind: StepKind;
  label: string;
  minutes: number;
  stepIndex: number;
  index: number;
};

export type Routine = {
  id: number;
  name: string;
  description: string | null;
  steps: RoutineStep[];
  isSystem: boolean;
  createdAt: string;
};

export type TaskCategory =
  | "deep_work"
  | "learning"
  | "admin"
  | "meeting"
  | "creative"
  | "support"
  | "other";

export type Task = {
  id: number;
  name: string;
  category: TaskCategory;
  color: string;
  estimateMinutes: number;
  status: "active" | "done" | "archived";
  notes: string | null;
  createdAt: string;
};

/** break/free quality */
export type Quality = "restored" | "neutral" | "wasted" | null;

export type SessionSource = "timer" | "manual";

export type Session = {
  id: number;
  kind: StepKind;
  label: string;
  taskId: number | null;
  routineId: number | null;
  startedAt: string;
  endedAt: string | null;
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
  quality: Quality;
  tag: string | null;
  distractions: number;
  note: string | null;
  source: SessionSource;
  remoteId?: string | null;
  createdAt: string;
};

export type Settings = {
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  sound: boolean;
  volume: number;
  toneFocus: string;
  toneBreak: string;
  toneCycle: string;
  toneRandom: boolean;
  haptics: boolean;
  notify: boolean;
  defaultRoutineId: number | null;
  dailyFocusGoalMin: number;
  /** appearance + mobile */
  theme: string;
  density: "cozy" | "compact";
  keepAwake: boolean;
  /** seconds between sheet syncs (the app uses 2) */
  syncSeconds: number;
  /** Google Sheets / Apps Script backend */
  sheetUrl: string;
  sheetSecret: string;
  sheetAutoPush: boolean;
  sheetAutoPull: boolean;
  sheetLastSync: string | null;
  sheetLastResult: string | null;
};

export type NewSession = {
  kind: StepKind;
  label: string;
  taskId?: number | null;
  routineId?: number | null;
  startedAt: string;
  endedAt?: string | null;
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
  quality?: Quality;
  tag?: string | null;
  distractions?: number;
  note?: string | null;
  source?: SessionSource;
  remoteId?: string | null;
};

export const KIND_META: Record<
  StepKind,
  { name: string; short: string; color: string; soft: string; ink: string }
> = {
  focus: {
    name: "Focus",
    short: "FOC",
    color: "#e6a244",
    soft: "rgba(230,162,68,0.16)",
    ink: "#241703",
  },
  short: {
    name: "Short break",
    short: "SBR",
    color: "#4fa39c",
    soft: "rgba(79,163,156,0.16)",
    ink: "#04211f",
  },
  long: {
    name: "Long break",
    short: "LBR",
    color: "#7f8ac4",
    soft: "rgba(127,138,196,0.16)",
    ink: "#101327",
  },
  free: {
    name: "Free run",
    short: "FRE",
    color: "#b58a6a",
    soft: "rgba(181,138,106,0.16)",
    ink: "#241408",
  },
};

export const CATEGORY_META: Record<TaskCategory, { name: string; color: string }> = {
  deep_work: { name: "Deep work", color: "#e6a244" },
  learning: { name: "Learning", color: "#7f8ac4" },
  admin: { name: "Admin", color: "#9a9187" },
  meeting: { name: "Meeting", color: "#4fa39c" },
  creative: { name: "Creative", color: "#c9758d" },
  support: { name: "Support", color: "#7d9b6a" },
  other: { name: "Other", color: "#b58a6a" },
};

export const WASTE_TAGS = [
  "Doomscroll",
  "Social feed",
  "Random browsing",
  "Video / streaming",
  "Gaming",
  "Long chat",
  "Unplanned meeting",
  "Snacking",
  "Context switching",
  "News",
];
