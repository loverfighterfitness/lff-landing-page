/** A damped spring. Kick it with `v`; it settles back on `target`. */
export class Spring {
  v = 0;
  constructor(public x: number, public target: number, private stiffness: number, private damping: number) {}
  step(ms: number) {
    // Small fixed steps keep it steady when a frame runs long.
    for (let left = ms / 1000; left > 0; left -= 1 / 240) {
      const dt = Math.min(left, 1 / 240);
      this.v += (-this.stiffness * (this.x - this.target) - this.damping * this.v) * dt;
      this.x += this.v * dt;
    }
  }
  set(x: number) {
    this.x = x;
    this.v = 0;
  }
}

export const clamp01 = (u: number) => Math.max(0, Math.min(1, u));
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 3;
export const easeIn = (u: number) => clamp01(u) ** 3;
