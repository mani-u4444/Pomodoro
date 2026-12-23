export type ToneTag = "soft" | "bright" | "organic" | "retro" | "mechanical" | "chaotic";

type Note = {
  f: number;
  at: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  to?: number;
  detune?: number;
};

export type ToneDef = {
  id: string;
  name: string;
  blurb: string;
  tag: ToneTag;
  notes: Note[];
  noise?: { at: number; dur: number; freq: number; q?: number; vol?: number; sweepTo?: number };
  delay?: { time: number; feedback: number; mix: number };
  tremolo?: { rate: number; depth: number };
  filter?: { type: BiquadFilterType; freq: number; q?: number };
  vibrate?: number[];
};

/* ------------------------------ the library ------------------------------- */

export const TONES: ToneDef[] = [
  {
    id: "classic-bell",
    name: "Classic bell",
    blurb: "Two struck bells, warm harmonics — the default everyone recognises.",
    tag: "soft",
    notes: [
      { f: 880, at: 0, dur: 1.1, type: "sine", vol: 0.9 },
      { f: 1760, at: 0, dur: 0.5, type: "sine", vol: 0.22 },
      { f: 659, at: 0.26, dur: 1.3, type: "sine", vol: 0.75 },
      { f: 1318, at: 0.26, dur: 0.5, type: "sine", vol: 0.18 },
    ],
    vibrate: [70, 60, 40],
  },
  {
    id: "marimba",
    name: "Marimba run",
    blurb: "Three wooden bars, fast decay. Friendly, not alarming.",
    tag: "organic",
    notes: [
      { f: 523, at: 0, dur: 0.3, type: "triangle", vol: 0.85 },
      { f: 659, at: 0.11, dur: 0.3, type: "triangle", vol: 0.85 },
      { f: 784, at: 0.22, dur: 0.45, type: "triangle", vol: 0.9 },
    ],
    filter: { type: "lowpass", freq: 2600 },
    vibrate: [40, 40, 40, 40, 60],
  },
  {
    id: "zen-bowl",
    name: "Singing bowl",
    blurb: "Long detuned bowl with slow shimmer — for deep-work endings.",
    tag: "soft",
    notes: [
      { f: 196, at: 0, dur: 3.4, type: "sine", vol: 0.85 },
      { f: 294, at: 0, dur: 3.0, type: "sine", vol: 0.4, detune: 7 },
      { f: 392, at: 0, dur: 2.2, type: "sine", vol: 0.22, detune: -9 },
    ],
    tremolo: { rate: 5.2, depth: 0.22 },
    vibrate: [180],
  },
  {
    id: "gamelan",
    name: "Gamelan strike",
    blurb: "Metallic balanced pair with a bright inharmonic clang.",
    tag: "organic",
    notes: [
      { f: 660, at: 0, dur: 1.5, type: "sine", vol: 0.7 },
      { f: 990, at: 0, dur: 1.1, type: "sine", vol: 0.45, detune: 18 },
      { f: 1485, at: 0, dur: 0.6, type: "sine", vol: 0.16 },
    ],
    delay: { time: 0.17, feedback: 0.34, mix: 0.32 },
  },
  {
    id: "arcade",
    name: "Arcade arpeggio",
    blurb: "Four square-wave steps up. Pure 8-bit dopamine.",
    tag: "retro",
    notes: [
      { f: 392, at: 0, dur: 0.1, type: "square", vol: 0.5 },
      { f: 523, at: 0.09, dur: 0.1, type: "square", vol: 0.5 },
      { f: 659, at: 0.18, dur: 0.1, type: "square", vol: 0.5 },
      { f: 784, at: 0.27, dur: 0.34, type: "square", vol: 0.55 },
    ],
    vibrate: [30, 40, 30, 40, 90],
  },
  {
    id: "powerup",
    name: "Power-up glide",
    blurb: "One rising sweep — the sound of a block completed.",
    tag: "retro",
    notes: [{ f: 240, at: 0, dur: 0.55, type: "triangle", vol: 0.7, to: 960 }],
  },
  {
    id: "bigben",
    name: "Clock tower",
    blurb: "Low toll then a high strike. Reads as time passing.",
    tag: "mechanical",
    notes: [
      { f: 131, at: 0, dur: 1.6, type: "sine", vol: 0.9 },
      { f: 262, at: 0, dur: 0.8, type: "sine", vol: 0.3 },
      { f: 523, at: 0.55, dur: 1.5, type: "sine", vol: 0.6 },
    ],
    vibrate: [220, 90, 140],
  },
  {
    id: "woodblock",
    name: "Woodblock tick",
    blurb: "Dry knock with a noise transient. Short and unambiguous.",
    tag: "organic",
    notes: [{ f: 820, at: 0, dur: 0.12, type: "sine", vol: 0.8, to: 520 }],
    noise: { at: 0, dur: 0.06, freq: 1700, q: 1.4, vol: 0.5 },
    vibrate: [45],
  },
  {
    id: "windchime",
    name: "Wind chime",
    blurb: "Scattered high partials hanging in a delay. Calm.",
    tag: "soft",
    notes: [
      { f: 1568, at: 0, dur: 0.9, type: "sine", vol: 0.4 },
      { f: 2093, at: 0.13, dur: 0.7, type: "sine", vol: 0.3 },
      { f: 2637, at: 0.3, dur: 0.6, type: "sine", vol: 0.22 },
      { f: 1760, at: 0.46, dur: 1.0, type: "sine", vol: 0.26 },
    ],
    delay: { time: 0.24, feedback: 0.46, mix: 0.45 },
  },
  {
    id: "subway",
    name: "Transit chime",
    blurb: "Ding-ding, the 'doors closing' two-note. Good for breaks ending.",
    tag: "mechanical",
    notes: [
      { f: 1046, at: 0, dur: 0.55, type: "sine", vol: 0.75 },
      { f: 784, at: 0.3, dur: 0.8, type: "sine", vol: 0.75 },
    ],
    vibrate: [60, 70, 120],
  },
  {
    id: "rainstick",
    name: "Rain stick",
    blurb: "Filtered noise sweep — a soft wave instead of a ding.",
    tag: "chaotic",
    notes: [{ f: 420, at: 0, dur: 1.1, type: "sine", vol: 0.1 }],
    noise: { at: 0, dur: 1.3, freq: 600, q: 3.5, vol: 0.6, sweepTo: 4200 },
  },
  {
    id: "sweep-down",
    name: "Descending sweep",
    blurb: "One falling sine. Impossible to mistake for a phone.",
    tag: "chaotic",
    notes: [{ f: 1250, at: 0, dur: 0.65, type: "sine", vol: 0.6, to: 300 }],
  },
  {
    id: "morse",
    name: "Morse triplet",
    blurb: "Three tight clicks — tick, tick, tick.",
    tag: "mechanical",
    notes: [
      { f: 1200, at: 0, dur: 0.07, type: "square", vol: 0.42 },
      { f: 1200, at: 0.14, dur: 0.07, type: "square", vol: 0.42 },
      { f: 1200, at: 0.28, dur: 0.16, type: "square", vol: 0.46 },
    ],
    filter: { type: "bandpass", freq: 1300, q: 2 },
    vibrate: [40, 60, 40, 60, 80],
  },
  {
    id: "brass",
    name: "Brass stab",
    blurb: "Sawtooth minor chord through a moving lowpass. Assertive.",
    tag: "bright",
    notes: [
      { f: 294, at: 0, dur: 0.75, type: "sawtooth", vol: 0.4 },
      { f: 349, at: 0, dur: 0.75, type: "sawtooth", vol: 0.34 },
      { f: 440, at: 0, dur: 0.8, type: "sawtooth", vol: 0.3 },
    ],
    filter: { type: "lowpass", freq: 3400, q: 1.1 },
  },
  {
    id: "laser",
    name: "Laser blip",
    blurb: "Fast descending square. Slightly silly, very noticeable.",
    tag: "retro",
    notes: [{ f: 1800, at: 0, dur: 0.28, type: "square", vol: 0.34, to: 180 }],
    vibrate: [25],
  },
  {
    id: "tambourine",
    name: "Shake",
    blurb: "Noise burst with tremolo — a small rattle of encouragement.",
    tag: "chaotic",
    notes: [{ f: 660, at: 0, dur: 0.2, type: "triangle", vol: 0.16 }],
    noise: { at: 0, dur: 0.45, freq: 5200, q: 0.8, vol: 0.55 },
    tremolo: { rate: 17, depth: 0.5 },
  },
  {
    id: "piano",
    name: "Piano fifth",
    blurb: "Two soft hammer strikes a fifth apart. Elegant ending.",
    tag: "bright",
    notes: [
      { f: 440, at: 0, dur: 1.2, type: "triangle", vol: 0.6 },
      { f: 659, at: 0.18, dur: 1.3, type: "triangle", vol: 0.5 },
      { f: 880, at: 0, dur: 0.4, type: "sine", vol: 0.14 },
    ],
    filter: { type: "lowpass", freq: 4200 },
  },
  {
    id: "silent",
    name: "Silent (visual only)",
    blurb: "No sound at all — you still get the flash, the toast and the notification.",
    tag: "chaotic",
    notes: [],
  },
];

export const TAGS: ToneTag[] = ["soft", "bright", "organic", "retro", "mechanical", "chaotic"];

export function toneById(id: string): ToneDef {
  return TONES.find((t) => t.id === id) ?? TONES[0];
}

export function randomToneId(): string {
  const pool = TONES.filter((t) => t.id !== "silent");
  return pool[Math.floor(Math.random() * pool.length)].id;
}

/* ------------------------------- the engine ------------------------------- */

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

let noiseBuffer: AudioBuffer | null = null;
function noise(ac: AudioContext) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, Math.floor(ac.sampleRate * 2), ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

/** play a synthesised tone. Safe to call repeatedly; each call builds its own graph. */
export function playTone(id: string, volume = 0.6, haptics = false): void {
  const def = toneById(id);
  if (!def.notes.length && !def.noise) return;
  const ac = audio();
  if (!ac) return;

  const t0 = ac.currentTime + 0.02;
  const master = ac.createGain();
  const peak = Math.max(0.001, Math.min(1, volume));
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.linearRampToValueAtTime(peak, t0 + 0.012);

  let sink: AudioNode = ac.destination;
  if (def.filter) {
    const f = ac.createBiquadFilter();
    f.type = def.filter.type;
    f.frequency.setValueAtTime(def.filter.freq, t0);
    if (def.filter.q) f.Q.value = def.filter.q;
    f.connect(ac.destination);
    sink = f;
  }
  if (def.delay) {
    const wet = ac.createGain();
    const d = ac.createDelay(1);
    const fb = ac.createGain();
    d.delayTime.value = def.delay.time;
    fb.gain.value = def.delay.feedback;
    wet.gain.value = def.delay.mix;
    master.connect(d);
    d.connect(fb).connect(d);
    d.connect(wet).connect(sink);
  }
  master.connect(sink);

  let bus: AudioNode = master;
  if (def.tremolo) {
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.value = def.tremolo.rate;
    lfoGain.gain.value = def.tremolo.depth * peak;
    lfo.connect(lfoGain).connect(master.gain);
    lfo.start(t0);
    lfo.stop(t0 + 4);
  }

  for (const n of def.notes) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = n.type ?? "sine";
    osc.frequency.setValueAtTime(n.f, t0 + n.at);
    if (n.detune) osc.detune.setValueAtTime(n.detune, t0 + n.at);
    if (n.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, n.to), t0 + n.at + n.dur);
    const v = (n.vol ?? 0.6) * 0.5;
    g.gain.setValueAtTime(0.0001, t0 + n.at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.002, v), t0 + n.at + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur);
    osc.connect(g).connect(bus);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.dur + 0.08);
  }

  if (def.noise) {
    const src = ac.createBufferSource();
    src.buffer = noise(ac);
    src.loop = true;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(def.noise.freq, t0 + def.noise.at);
    if (def.noise.sweepTo) {
      bp.frequency.exponentialRampToValueAtTime(def.noise.sweepTo, t0 + def.noise.at + def.noise.dur);
    }
    bp.Q.value = def.noise.q ?? 1;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0 + def.noise.at);
    g.gain.exponentialRampToValueAtTime(def.noise.vol ?? 0.4, t0 + def.noise.at + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + def.noise.at + def.noise.dur);
    src.connect(bp).connect(g).connect(bus);
    src.start(t0 + def.noise.at);
    src.stop(t0 + def.noise.at + def.noise.dur + 0.1);
  }

  // master fade so nothing clicks at the end
  const tail = Math.max(
    ...def.notes.map((n) => n.at + n.dur),
    def.noise ? def.noise.at + def.noise.dur : 0,
    0.4,
  );
  master.gain.setValueAtTime(peak, t0 + tail);
  master.gain.exponentialRampToValueAtTime(0.0001, t0 + tail + 0.35);

  if (haptics && def.vibrate && typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(def.vibrate);
    } catch {
      /* ignore */
    }
  }
}

/** resolve which tone should fire for a given moment */
export function toneFor(
  role: "focus" | "break" | "cycle" | "tick",
  cfg: { toneFocus: string; toneBreak: string; toneCycle: string; toneRandom?: boolean },
): string {
  if (cfg.toneRandom && role !== "tick") return randomToneId();
  if (role === "focus" || role === "tick") return cfg.toneFocus;
  if (role === "break") return cfg.toneBreak;
  return cfg.toneCycle;
}
