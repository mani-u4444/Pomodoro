"use client";

import { Btn, Kbd, Modal, Panel, Tag, cx } from "./ui";
import { KIND_META, WASTE_TAGS } from "@/lib/types";

export const GLOSSARY: { term: string; def: string }[] = [
  { term: "Combination", def: "An ordered chain of work and free intervals — e.g. 25 work, 5 break, repeat 4, then 20 long." },
  { term: "Interval", def: "One block inside a combination. It is either focus time or free time." },
  { term: "Ledger", def: "The list of every interval you finished, skipped or typed in, grouped by date." },
  { term: "Verdict", def: "Your own label on a break: recharged, neutral, or wasted. Only “wasted” counts against you." },
  { term: "Wasted", def: "Free time you marked as wasted, or that carries a drift tag such as Doomscroll or News." },
  { term: "Leaked", def: "Minutes of a focus block you planned but abandoned — planned minus what you actually ran." },
  { term: "Drift tap", def: "The “got pulled away” press during focus. It does not change minutes, only how solid the block felt." },
  { term: "Streak", def: "Consecutive days with at least 25 minutes of real focus." },
  { term: "Free run", def: "A stopwatch for unplanned time; when you log it you decide whether it was rest or waste." },
];

const STEPS = [
  {
    n: "1",
    t: "Choose or build a combination",
    d: "Combinations tab: every step has a kind (focus, short break, long break, free run), minutes you can type or step by 5, and a repeat count so one row can mean four blocks. The expanded chain below shows the exact order you will run, plus the work-to-rest ratio.",
  },
  {
    n: "2",
    t: "Bind a task, then start",
    d: "In the console pick the task the block belongs to (or create one inline). Press Start or the space key. The chain map shows which interval you are on and how far through it you are — click any segment to jump there.",
  },
  {
    n: "3",
    t: "Decide what the break was",
    d: "When a break finishes the console asks: recharged, neutral or wasted. This one answer is what splits your free hours into rest and waste, so it is worth the two seconds.",
  },
  {
    n: "4",
    t: "Read it back three ways",
    d: "Ledger = a timeline for one date, with hand-entry and CSV export. Calendar = month heatmap, weekday averages, hour-of-day heat and a 12-week ribbon. Insights = totals for 7/14/30/90 days, hours per task, and the drift report.",
  },
  {
    n: "5",
    t: "Pick the sounds that end your intervals",
    d: "Settings → Alert tones: three slots (work block ends, break ends, whole chain complete) and an 18-tone library you can audition — bells, marimba, singing bowl, arcade arpeggio, clock tower, woodblock, wind chime, laser blip. Plus volume, a random-tone mode, haptics and a fully silent option.",
  },
  {
    n: "6",
    t: "Make it yours (and use it on your phone)",
    d: "Settings → Appearance: nine themes (Ember, Obsidian, Moss, Dusk, Foundry, Paper, Linen, Arctic, High contrast) plus a compact density for small screens. The same panel tests vibration and notifications, can keep the screen awake during a chain, and installs Cadence as an app.",
  },
  {
    n: "7",
    t: "Mirror it into Google Sheets (optional)",
    d: "Settings → Google Sheets backend: paste the /exec URL of your Apps Script web app and set the same secret in both places. Finished intervals can be appended automatically, and everything can be pushed or pulled in one click — so a fresh Vercel deploy can be refilled from the sheet.",
  },
];

export default function HelpGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="How Cadence works"
      describe="Build the intervals you actually use, run them, then read where the hours went."
      wide
    >
      <div className="flex flex-col gap-4">
        <ol className="flex flex-col gap-2.5">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-3 rounded-xl border hairline bg-ink-900/45 p-3.5">
              <span className="mono flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber/18 text-[14px] font-bold text-amber">
                {s.n}
              </span>
              <span>
                <span className="block text-[14.5px] font-semibold text-cream">{s.t}</span>
                <span className="mt-1 block text-[12.5px] leading-relaxed text-cream-mute">{s.d}</span>
              </span>
            </li>
          ))}
        </ol>

        <div className="grid gap-3 sm:grid-cols-2">
          <Panel eyebrow="interval colours" title="What the swatches mean" bodyClass="p-4">
            <ul className="flex flex-col gap-2.5">
              {Object.entries(KIND_META).map(([k, m]) => (
                <li key={k} className="flex items-center gap-3">
                  <span aria-hidden className="h-4 w-4 rounded-sm" style={{ background: m.color }} />
                  <span className="text-[13px] font-semibold text-cream">{m.name}</span>
                  <span className="text-[12px] text-cream-mute">
                    {k === "focus"
                      ? "counts towards your work hours"
                      : k === "free"
                        ? "unstructured time you label yourself"
                        : "recovery — or waste, after your verdict"}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel eyebrow="if a break went nowhere" title="Tag the waste" bodyClass="p-4">
            <p className="text-[12.5px] text-cream-mute">
              Choose “wasted it” and attach a reason. These reasons become the drift report in Insights, ranked by hours.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {WASTE_TAGS.map((t) => (
                <Tag key={t} color="#cf6238">
                  {t}
                </Tag>
              ))}
            </div>
          </Panel>
        </div>

        <Panel eyebrow="glossary" title="Every word used here" bodyClass="p-4">
          <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {GLOSSARY.map((g) => (
              <div key={g.term}>
                <dt className="text-[13px] font-semibold text-cream-dim">{g.term}</dt>
                <dd className="text-[12.5px] leading-snug text-cream-mute">{g.def}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <div className={cx("flex flex-wrap items-center justify-between gap-3 rounded-xl border hairline bg-ink-900/45 px-4 py-3")}>
          <p className="mono text-[12px] text-cream-mute">
            <Kbd>space</Kbd> start/pause · <Kbd>n</Kbd> next interval · <Kbd>r</Kbd> reset · <Kbd>t</Kbd> preview your alert
            tone · <Kbd>1</Kbd>–<Kbd>6</Kbd> sections · <Kbd>?</Kbd> this guide · arrow keys move between tabs
          </p>
          <Btn variant="primary" onClick={onClose}>
            Got it
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
