"use client";

import { useMemo, useState } from "react";
import { TONES, TAGS, toneById, randomToneId, type ToneTag } from "@/lib/tones";
import { previewTone } from "@/lib/sfx";
import { Btn, Chip, Field, Info, Panel, SrOnly, Tag, Toggle, cx } from "./ui";
import type { Settings } from "@/lib/types";

/** previews ignore the master switch on purpose, so you can hear a tone while setting up */
const preview = (id: string, cfg: Pick<Settings, "volume" | "haptics">) => previewTone(id, cfg);

type Props = {
  settings: Settings;
  onSave: (next: Settings) => void;
  say: (msg: string) => void;
};

const SLOTS: { role: "focus" | "break" | "cycle"; key: keyof Settings; label: string; when: string; color: string }[] = [
  { role: "focus", key: "toneFocus", label: "End of a work interval", when: "fires when a focus block finishes", color: "#e6a244" },
  { role: "break", key: "toneBreak", label: "End of a break", when: "fires when a short or long break finishes", color: "#4fa39c" },
  { role: "cycle", key: "toneCycle", label: "Whole chain complete", when: "fires once, at the end of the combination", color: "#7f8ac4" },
];

export function ToneStudio({ settings, onSave, say }: Props) {
  const [tag, setTag] = useState<ToneTag | "all">("all");
  const [last, setLast] = useState<string | null>(null);

  const list = useMemo(() => (tag === "all" ? TONES : TONES.filter((t) => t.tag === tag)), [tag]);

  const set = (patch: Partial<Settings>) => onSave({ ...settings, ...patch });

  const audition = (id: string) => {
    preview(id, settings);
    setLast(id);
  };

  const assign = (id: string, slot: (typeof SLOTS)[number]) => {
    set({ [slot.key]: id } as Partial<Settings>);
    preview(id, settings);
    say(`${toneById(id).name} now rings at the ${slot.label.toLowerCase()}.`);
  };

  const playSet = () => {
    SLOTS.forEach((s, i) => {
      window.setTimeout(() => preview(String(settings[s.key]), settings), i * 900);
    });
    say("Playing your three assigned alerts.");
  };

  return (
    <div className="flex flex-col gap-4">
      <Panel
        eyebrow="alerts"
        title="What rings when time lapses"
        right={
          <Btn size="sm" variant="soft" onClick={playSet} icon={<span aria-hidden>♪</span>}>
            Audition my set
          </Btn>
        }
      >
        <div className="grid gap-2.5 sm:grid-cols-3">
          {SLOTS.map((s) => {
            const t = toneById(String(settings[s.key]));
            return (
              <div key={s.key} className="rounded-xl border hairline bg-ink-900/50 p-3.5">
                <span aria-hidden className="mb-2 block h-1.5 w-10 rounded-full" style={{ background: s.color }} />
                <p className="text-[13.5px] font-semibold text-cream">{s.label}</p>
                <p className="mt-0.5 text-[12px] text-cream-mute">{s.when}</p>
                <p className="mono mt-2 text-[13px]" style={{ color: s.color }}>
                  {t.name}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Btn size="sm" variant="outline" onClick={() => audition(String(settings[s.key]))}>
                    Play
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => assign(randomToneId(), s)} title="Pick a random tone for this moment">
                    Surprise me
                  </Btn>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Toggle
            checked={settings.sound}
            onChange={(v) => {
              set({ sound: v });
              if (v) preview(settings.toneFocus, settings);
            }}
            label="Sound on (master switch)"
            hint="off = visual flash, toast and notification only"
          />
          <Toggle
            checked={settings.toneRandom}
            onChange={(v) => set({ toneRandom: v })}
            label="Random tone every interval"
            hint="keeps you from tuning out one familiar ding"
          />
          <Toggle
            checked={settings.haptics}
            onChange={(v) => {
              set({ haptics: v });
              if (v) preview(settings.toneCycle, settings);
            }}
            label="Vibrate too (mobile)"
            hint="uses the tone's haptic pattern where supported"
          />
          <Field label="Volume" hint="preview changes take effect immediately">
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) => set({ volume: Number(e.target.value) })}
                className="w-full accent-amber"
                aria-valuetext={`${Math.round(settings.volume * 100)} percent`}
              />
              <span className="mono w-[46px] shrink-0 text-right text-[12.5px] text-cream-dim">
                {Math.round(settings.volume * 100)}%
              </span>
            </div>
          </Field>
        </div>
      </Panel>

      <Panel
        eyebrow={`${list.length} of ${TONES.length} tones`}
        title="Tone library"
        right={
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter tones by character">
            <Chip active={tag === "all"} onClick={() => setTag("all")}>
              all
            </Chip>
            {TAGS.map((t) => (
              <Chip key={t} active={tag === t} onClick={() => setTag(t)}>
                {t}
              </Chip>
            ))}
          </div>
        }
      >
        <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3 [&_.hit]:min-h-[40px]">
          {list.map((t) => {
            const assigned = SLOTS.filter((s) => settings[s.key] === t.id);
            const isLast = last === t.id;
            return (
              <li
                key={t.id}
                className={cx(
                  "lift flex flex-col gap-2 rounded-xl border bg-ink-900/45 p-3.5",
                  assigned.length ? "border-amber/55" : "hairline hover:border-cream/25",
                  isLast && "ring-1 ring-teal/50",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[14px] font-semibold text-cream">{t.name}</p>
                  <Tag color={t.tag === "soft" ? "#4fa39c" : t.tag === "bright" ? "#e6a244" : t.tag === "retro" ? "#7f8ac4" : t.tag === "organic" ? "#85a468" : t.tag === "mechanical" ? "#b58a6a" : "#cf6238"}>
                    {t.tag}
                  </Tag>
                </div>
                <p className="text-[12.5px] leading-snug text-cream-mute">{t.blurb}</p>

                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                  <Btn size="sm" variant="primary" onClick={() => audition(t.id)} aria-label={`Preview ${t.name}`}>
                    ♪ Play
                  </Btn>
                  {SLOTS.map((s) => (
                    <button
                      key={s.key}
                      onClick={() => assign(t.id, s)}
                      aria-label={`Use ${t.name} for: ${s.label}`}
                      title={`Use for ${s.label}`}
                      aria-pressed={settings[s.key] === t.id}
                      className={cx(
                        "mono lift rounded-md border px-2 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.08em] transition",
                        settings[s.key] === t.id ? "border-transparent text-on-accent" : "hairline text-cream-mute hover:text-cream",
                      )}
                      style={
                        settings[s.key] === t.id
                          ? { background: s.color }
                          : undefined
                      }
                    >
                      {s.role === "focus" ? "work" : s.role === "break" ? "break" : "chain"}
                    </button>
                  ))}
                </div>

                {assigned.length > 0 && (
                  <p className="mono text-[11.5px] text-amber">
                    in use: {assigned.map((a) => a.label.replace("End of a ", "").replace("Whole ", "")).join(" · ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        <p className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-cream-mute">
          Every tone here is synthesised in your browser with the Web Audio API — nothing is downloaded, nothing is a
          file. Browsers only allow sound after your first click, so press any Play button once when you arrive.
          <Info text="If a tone stays silent, click anywhere on the page first — browsers block audio until you interact with the tab." />
        </p>
        <SrOnly>A list of {list.length} alert tones you can preview and assign to work, break and chain-end moments.</SrOnly>
      </Panel>
    </div>
  );
}

export default ToneStudio;
