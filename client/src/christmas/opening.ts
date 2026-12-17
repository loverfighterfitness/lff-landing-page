/**
 * The present, as a little state machine (no drawing in here, so it can be tested).
 * held → (tap) landing → ready → (REPS taps) bursting → open
 */
export type Phase = "held" | "landing" | "ready" | "bursting" | "open";
export type OpeningEvent = "taken" | "landed" | "rep" | "burst" | "blown" | "opened";

/** Taps it takes to get the lid off. */
export const REPS = 3;
export const LAND_MS = 1050;
export const BURST_MS = 3300;
/** Inside the burst: the crate charges up, goes silent, then blows. */
export const HUSH_AT = 1450;
export const BLOW_AT = 1680;

export class Opening {
  phase: Phase = "held";
  reps = 0;
  /** Ms spent in this phase. */
  t = 0;
  /** Ms since the last tap that counted. */
  sinceTap = 0;
  /** The lid is off. */
  blown = false;

  private go(phase: Phase) {
    this.phase = phase;
    this.t = 0;
  }

  tap(): OpeningEvent | null {
    if (this.phase === "held") {
      this.go("landing");
      return "taken";
    }
    if (this.phase !== "ready") return null;
    this.reps++;
    this.sinceTap = 0;
    if (this.reps < REPS) return "rep";
    this.go("bursting");
    return "burst";
  }

  tick(ms: number): OpeningEvent | null {
    this.t += ms;
    this.sinceTap += ms;
    if (this.phase === "landing" && this.t >= LAND_MS) {
      this.go("ready");
      return "landed";
    }
    if (this.phase === "bursting" && !this.blown && this.t >= BLOW_AT) {
      this.blown = true;
      return "blown";
    }
    if (this.phase === "bursting" && this.t >= BURST_MS) {
      this.go("open");
      return "opened";
    }
    return null;
  }

  skip(): OpeningEvent | null {
    if (this.phase === "open") return null;
    this.go("open");
    return "opened";
  }

  reset() {
    this.reps = 0;
    this.sinceTap = 0;
    this.blown = false;
    this.go("held");
  }
}

/** What the prompt under the present says. */
export function promptFor(phase: Phase, reps: number): string {
  if (phase === "held") return "Tap to take it";
  if (phase !== "ready") return "";
  const left = REPS - reps;
  if (left === REPS) return "Tap to open it";
  return left > 1 ? `${left} reps left` : "Last one. To failure.";
}
