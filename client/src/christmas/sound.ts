import { beep, haptic, sfx } from "@/game/audio";
import type { OpeningEvent } from "./opening";

/** Jingle Bells (James Pierpont, 1857: public domain) as a chiptune: [note Hz, beats]. */
const E5 = 659, G5 = 784, C5 = 523, D5 = 587, F5 = 698;
const JINGLE: [number, number][] = [
  [E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2],
  [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5], [E5, 4],
  [F5, 1], [F5, 1], [F5, 1.5], [F5, 0.5], [F5, 1], [E5, 1], [E5, 1], [E5, 0.5], [E5, 0.5],
  [G5, 1], [G5, 1], [F5, 1], [D5, 1], [C5, 3],
];
const BEAT = 0.17;

export function playFor(event: OpeningEvent, reps: number) {
  switch (event) {
    case "taken":
      beep(392, 0, 0.08); beep(523, 0.08, 0.08); beep(784, 0.16, 0.14);
      break;
    case "landed":
      beep(70, 0, 0.22, "triangle", 0.2); beep(48, 0.03, 0.3, "triangle", 0.2);
      haptic(40);
      break;
    case "rep":
      for (let i = 0; i < 3 + reps; i++) beep(i % 2 ? 130 : 98, i * 0.06, 0.07, "triangle", 0.16);
      beep(440 + reps * 180, 0.02, 0.1);
      haptic([20, 20, 20 + reps * 20]);
      break;
    case "burst":
      for (let i = 0; i < 8; i++) beep(220 + i * 95, i * 0.045, 0.06, "sawtooth", 0.035);
      beep(60, 0.42, 0.5, "triangle", 0.24);
      sfx("perfect");
      haptic([30, 40, 120]);
      break;
    case "opened": {
      let at = 0;
      for (const [f, beats] of JINGLE) {
        beep(f, at, beats * BEAT * 0.9, "square", 0.035);
        beep(f / 2, at, beats * BEAT * 0.8, "triangle", 0.03);
        at += beats * BEAT;
      }
      break;
    }
  }
}
