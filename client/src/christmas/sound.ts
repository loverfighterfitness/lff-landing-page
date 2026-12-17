import { audioContext, haptic, isMuted } from "@/game/audio";
import { HUSH_AT, LAND_MS, type OpeningEvent } from "./opening";

/**
 * Everything is synthesised, so there are no audio files to download. One bus per moment: cutting
 * the bus (skip, replay, mute) silences whatever was still queued on it.
 */
type Bus = { a: AudioContext; out: GainNode; echo: GainNode };
let bus: Bus | null = null;
let noise: AudioBuffer | null = null;
let hall: AudioBuffer | null = null;

const burstOf = (a: AudioContext, seconds: number, shape: (u: number) => number) => {
  const buf = a.createBuffer(1, Math.round(a.sampleRate * seconds), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
  return buf;
};

function build(a: AudioContext) {
  noise ??= burstOf(a, 2, () => 1);
  hall ??= burstOf(a, 1.6, (u) => (1 - u) ** 3);
}
/** Set the sound up while nothing is moving, so the first tap doesn't stutter. */
export function warm() {
  const a = audioContext();
  if (a) build(a);
}

function open(): Bus | null {
  if (isMuted()) return null;
  const a = audioContext();
  if (!a) return null;
  if (bus) return bus;
  build(a);
  const out = a.createGain();
  const squeeze = a.createDynamicsCompressor();
  const echo = a.createGain();
  const room = a.createConvolver();
  room.buffer = hall;
  echo.gain.value = 0.28;
  out.connect(squeeze);
  echo.connect(room).connect(squeeze);
  squeeze.connect(a.destination);
  bus = { a, out, echo };
  return bus;
}

/** Stop anything playing or still to come. */
export function hush() {
  if (!bus) return;
  const { a, out, echo } = bus;
  for (const g of [out, echo]) {
    g.gain.cancelScheduledValues(a.currentTime);
    g.gain.setTargetAtTime(0, a.currentTime, 0.015);
  }
  setTimeout(() => { out.disconnect(); echo.disconnect(); }, 200);
  bus = null;
}

/** iPhones only let a page make sound once a finger has lifted off it. */
export const unlock = () => { if (!isMuted()) audioContext(); };

type ToneOpts = { to?: number; type?: OscillatorType; vol?: number; attack?: number; wet?: boolean };
function tone(b: Bus, freq: number, at: number, dur: number, { to, type = "sine", vol = 0.1, attack = 0.004, wet }: ToneOpts = {}) {
  const t = b.a.currentTime + at;
  const osc = b.a.createOscillator();
  const g = b.a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(b.out);
  if (wet) g.connect(b.echo);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

type AirOpts = { from: number; to: number; q?: number; vol?: number; attack?: number; kind?: BiquadFilterType; wet?: boolean };
/** Filtered noise: whooshes, paper, dust, the crack of the lid. */
function air(b: Bus, at: number, dur: number, { from, to, q = 1, vol = 0.2, attack = 0.005, kind = "bandpass", wet }: AirOpts) {
  const t = b.a.currentTime + at;
  const src = b.a.createBufferSource();
  const f = b.a.createBiquadFilter();
  const g = b.a.createGain();
  src.buffer = noise;
  f.type = kind;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(b.out);
  if (wet) g.connect(b.echo);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/** Paper tearing: a run of short, uneven scratches. */
function rip(b: Bus, at: number, dur: number, vol: number) {
  for (let t = 0; t < dur; t += 0.012 + Math.random() * 0.022) air(b, at + t, 0.035, { from: 2200 + Math.random() * 3800, to: 1500, q: 0.8, vol: vol * (0.4 + Math.random() * 0.6), attack: 0.002 });
}
const thump = (b: Bus, at: number, vol: number, from = 150, dur = 0.3) => {
  tone(b, from, at, dur, { to: 38, vol, wet: true });
  air(b, at, 0.07, { from: 900, to: 200, vol: vol * 0.4, kind: "lowpass" });
};
const bell = (b: Bus, freq: number, at: number, vol: number, dur = 0.9) => {
  tone(b, freq, at, dur, { vol, wet: true });
  tone(b, freq * 2.76, at, dur * 0.45, { vol: vol * 0.35, wet: true });
  tone(b, freq * 5.4, at, dur * 0.2, { vol: vol * 0.15 });
};

/** Jingle Bells (James Pierpont, 1857: public domain): [note Hz, beats]. */
const E5 = 659, G5 = 784, C5 = 523, D5 = 587, F5 = 698;
const JINGLE: [number, number][] = [
  [E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2],
  [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5], [E5, 4],
  [F5, 1], [F5, 1], [F5, 1.5], [F5, 0.5], [F5, 1], [E5, 1], [E5, 1], [E5, 0.5], [E5, 0.5],
  [G5, 1], [G5, 1], [F5, 1], [D5, 1], [C5, 3],
];
const BEAT = 0.17;

/** Short pulses that get longer and closer together until the crate goes silent. */
export function chargePattern(): number[] {
  const out: number[] = [];
  for (let t = 0; t < HUSH_AT; ) {
    const u = t / HUSH_AT;
    const on = Math.round(12 + u * 30);
    const off = Math.round(Math.max(14, 110 * (1 - u)));
    if (t + on + off > HUSH_AT) break;
    out.push(on, off);
    t += on + off;
  }
  return out;
}

export function playFor(event: OpeningEvent, reps: number) {
  // Vibration first: it works with the sound off. (iPhones ignore it; see TapTarget.)
  if (event === "landed") haptic(45);
  if (event === "rep") haptic([18, 24, 24 + reps * 22]);
  if (event === "burst") haptic(chargePattern());
  if (event === "blown") haptic([220, 50, 70, 40, 40, 40, 20]);

  // Whatever the crate was charging up to is off if it's been skipped.
  if (event === "opened" || event === "taken") hush();
  const b = open();
  if (!b) return;
  const land = LAND_MS / 1000;
  switch (event) {
    case "taken":
      air(b, 0, land * 0.6, { from: 350, to: 2600, q: 1.6, vol: 0.2, attack: land * 0.3 });
      air(b, land * 0.58, land * 0.42, { from: 2200, to: 260, q: 1.6, vol: 0.16, attack: land * 0.2 });
      bell(b, 1047, 0, 0.05, 0.5);
      bell(b, 1568, 0.07, 0.045, 0.6);
      break;
    case "landed":
      thump(b, 0, 0.75, 170, 0.42);
      air(b, 0.02, 0.45, { from: 700, to: 160, vol: 0.14, kind: "lowpass" });
      [2093, 2637, 3136].forEach((f, i) => bell(b, f, 0.03 + i * 0.035, 0.018, 0.35));
      break;
    case "rep":
      thump(b, 0, 0.5 + reps * 0.1, 150 + reps * 30);
      if (reps === 1) {
        air(b, 0, 0.28, { from: 600, to: 5200, q: 2.2, vol: 0.2, attack: 0.05 });
        bell(b, 784, 0.02, 0.07);
      } else {
        rip(b, 0, 0.5, 0.36);
        // Bare wood and a low hum: something's in there.
        tone(b, 196, 0.03, 0.14, { to: 120, type: "triangle", vol: 0.3 });
        tone(b, 55, 0.25, 1.5, { to: 58, type: "sawtooth", vol: 0.05, attack: 0.3, wet: true });
        bell(b, 988, 0.02, 0.07);
      }
      break;
    case "burst": {
      const up = HUSH_AT / 1000;
      thump(b, 0, 0.6, 200);
      tone(b, 55, 0, up, { to: 440, type: "sawtooth", vol: 0.1, attack: up * 0.9, wet: true });
      tone(b, 82, 0, up, { to: 663, type: "sawtooth", vol: 0.07, attack: up * 0.9, wet: true });
      air(b, 0, up, { from: 250, to: 7500, q: 1.2, vol: 0.26, attack: up * 0.95 });
      // The lid rattling, faster and faster.
      for (let t = 0.12, gap = 0.16; t < up; t += gap, gap = Math.max(0.035, gap * 0.9)) tone(b, 150 + t * 110, t, 0.05, { to: 80, type: "triangle", vol: 0.22 });
      // One tick in the silence.
      tone(b, 2400, up + 0.09, 0.03, { vol: 0.05 });
      break;
    }
    case "blown":
      tone(b, 190, 0, 1.3, { to: 27, vol: 1, wet: true });
      tone(b, 95, 0, 0.5, { to: 40, type: "square", vol: 0.16 });
      air(b, 0, 0.16, { from: 7000, to: 1200, vol: 0.6, kind: "highpass", attack: 0.001, wet: true });
      air(b, 0, 1.5, { from: 3800, to: 130, vol: 0.5, kind: "lowpass", wet: true });
      [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => bell(b, f, 0.16 + i * 0.055, 0.06, 1.1));
      // Plates and dumbbells hitting the floor.
      for (let i = 0; i < 7; i++) {
        const at = 0.75 + i * 0.1 + Math.random() * 0.05;
        tone(b, 420 + Math.random() * 700, at, 0.16, { type: "triangle", vol: 0.07, wet: true });
        tone(b, 90, at, 0.1, { to: 50, vol: 0.14 });
      }
      break;
    case "opened": {
      let at = 0.1;
      for (const [f, beats] of JINGLE) {
        bell(b, f, at, 0.075, beats * BEAT + 0.35);
        tone(b, f, at, beats * BEAT * 0.9, { type: "square", vol: 0.016 });
        tone(b, f / 2, at, beats * BEAT * 0.8, { type: "triangle", vol: 0.04 });
        at += beats * BEAT;
      }
      break;
    }
  }
}

