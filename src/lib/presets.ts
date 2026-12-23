import type { RoutineStep } from "./types";

function pair(work: number, breakMin: number, rounds: number, longAfter?: number): RoutineStep[] {
  const steps: RoutineStep[] = [];
  for (let i = 0; i < rounds; i++) {
    steps.push({ kind: "focus", label: "Focus block", minutes: work, repeat: 1 });
    if (longAfter && i === rounds - 1) {
      steps.push({ kind: "long", label: "Long break", minutes: longAfter, repeat: 1 });
    } else {
      steps.push({ kind: "short", label: "Catch breath", minutes: breakMin, repeat: 1 });
    }
  }
  return steps;
}

export const PRESETS: { name: string; description: string; steps: RoutineStep[] }[] = [
  {
    name: "Classic 25 / 5",
    description: "The textbook pomodoro: four sprints, then a proper break.",
    steps: pair(25, 5, 4, 20),
  },
  {
    name: "5-Minute Pulse",
    description: "For when starting is the hard part. Tiny work, tiny air.",
    steps: pair(5, 1, 8, 5),
  },
  {
    name: "52 / 17",
    description: "Long waves. Three deep runs, generous recovery.",
    steps: pair(52, 17, 3, 30),
  },
  {
    name: "90-Minute Deep",
    description: "Ultradian rhythm — one full cycle, then real rest.",
    steps: pair(90, 20, 3, 45),
  },
  {
    name: "15 / 3 Staircase",
    description: "Short ladder for admin, email and errands.",
    steps: pair(15, 3, 5, 15),
  },
  {
    name: "Study Mix",
    description: "Read, recall, rest — alternating load and light.",
    steps: [
      { kind: "focus", label: "Read", minutes: 30, repeat: 1 },
      { kind: "short", label: "Stretch", minutes: 5, repeat: 1 },
      { kind: "focus", label: "Recall / notes", minutes: 20, repeat: 1 },
      { kind: "short", label: "Water", minutes: 5, repeat: 1 },
      { kind: "focus", label: "Practice", minutes: 40, repeat: 1 },
      { kind: "long", label: "Walk", minutes: 25, repeat: 1 },
    ],
  },
];
