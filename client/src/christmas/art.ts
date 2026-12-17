import { BAD, BLUE, BROWN, CREAM, INK, STONE, TAUPE } from "@/game/theme";

/** Hand-drawn pixel art for the Christmas page, in the game's palette. Everything is whole pixels. */
export type Ctx = CanvasRenderingContext2D;

const PAPER_SHADE = STONE;
const RIBBON = BROWN;
const RIBBON_LIGHT = "#7A6049";
const HAT = BAD;
const HAT_DARK = "#8C3B2D";

const rect = (c: Ctx, x: number, y: number, w: number, h: number, colour: string) => {
  c.fillStyle = colour;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

/** Pixel ellipse, row by row so the edge stays crisp. */
function blob(c: Ctx, cx: number, cy: number, rx: number, ry: number, colour: string) {
  c.fillStyle = colour;
  for (let y = -ry; y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.35) * (ry + 0.35)))));
    c.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
  }
}

const HAT_ROWS = [
  "..........kkkkkk............",
  "........kkrrrrrrkkk.........",
  ".......krrrrrrrrrrrkk.......",
  "......krrrrrrrrrrrrrrkk.....",
  ".....krrrrrrrrrdrrrrrrrk....",
  ".....krrrrrrrrrrdkdrrrrrk...",
  "....krrrrrrrrrrrrdkkdrrrrk..",
  "....krrrrrrrrrrrrdk.kkkkkk..",
  "....krrrrrrrrrrrrrdkkcccck..",
  "...krrrrrrrrrrrrrrdkccccccck",
  "..kkkkkkkkkkkkkkkkkkkcccccsk",
  ".kcccccccccccccccccccksccssk",
  ".kccccccccccccccccccck.kkkk.",
  ".kscscccscccsccscccssk......",
  "..kkkkkkkkkkkkkkkkkkk.......",
];
export const HAT_W = 28;
export const HAT_H = HAT_ROWS.length;

/** Santa hat, top-left at (x, y). The brim's middle is 11px in. */
export function drawHat(c: Ctx, x: number, y: number) {
  const key: Record<string, string> = { k: INK, r: HAT, d: HAT_DARK, c: CREAM, s: STONE };
  HAT_ROWS.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (key[row[i]]) rect(c, x + i, y + j, 1, 1, key[row[i]]);
  });
}

/** Sizes for a present `w` wide (the body; the lid sticks out a little either side). */
export function presentSize(w: number) {
  const body = Math.round(w * 0.68);
  const lid = Math.round(w * 0.19);
  const over = Math.max(1, Math.round(w * 0.04));
  return { w, body, lid, over, bow: Math.round(w * 0.24) };
}

/** A little dumbbell, the wrapping paper's pattern. */
function dumbbell(c: Ctx, x: number, y: number) {
  rect(c, x, y, 2, 5, TAUPE);
  rect(c, x + 7, y, 2, 5, TAUPE);
  rect(c, x + 2, y + 2, 5, 1, TAUPE);
}

/** The box itself, no lid. (x, y) is the body's top-left. */
export function drawBody(c: Ctx, x: number, y: number, w: number, open = false) {
  const { body } = presentSize(w);
  rect(c, x - 1, y - 1, w + 2, body + 2, INK);
  rect(c, x, y, w, body, CREAM);
  if (w > 50) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, body);
    c.clip();
    c.globalAlpha = 0.55;
    for (let j = 0; j * 13 < body; j++) for (let i = -1; i * 20 < w; i++) dumbbell(c, x + i * 20 + (j % 2 ? 10 : 0) + 3, y + j * 13 + 5);
    c.restore();
  }
  // Shaded right side and foot.
  c.save();
  c.globalAlpha = 0.5;
  rect(c, x + w - Math.round(w * 0.13), y, Math.round(w * 0.13), body, TAUPE);
  c.globalAlpha = 0.35;
  rect(c, x, y + body - Math.max(1, Math.round(w * 0.04)), w, Math.max(1, Math.round(w * 0.04)), TAUPE);
  c.restore();
  // Ribbon down the front.
  const r = Math.max(3, Math.round(w * 0.16));
  const rx = x + Math.round((w - r) / 2);
  rect(c, rx, y, r, body, RIBBON);
  rect(c, rx, y, Math.max(1, Math.round(r * 0.18)), body, RIBBON_LIGHT);
  if (open) {
    // Looking into an open box: a lit rim.
    rect(c, x, y, w, Math.max(2, Math.round(w * 0.05)), INK);
    rect(c, x + 2, y + 1, w - 4, Math.max(1, Math.round(w * 0.03)), "#FFF6DC");
  } else {
    c.save();
    c.globalAlpha = 0.35;
    rect(c, x, y, w, Math.max(1, Math.round(w * 0.03)), INK);
    c.restore();
  }
}

/** The lid. (x, y) is its top-left (it is wider than the body by `over` each side). */
export function drawLid(c: Ctx, x: number, y: number, w: number) {
  const { lid, over } = presentSize(w);
  const lw = w + over * 2;
  rect(c, x - 1, y - 1, lw + 2, lid + 2, INK);
  rect(c, x, y, lw, lid, "#F5F1E2");
  rect(c, x, y + lid - Math.max(1, Math.round(lid * 0.22)), lw, Math.max(1, Math.round(lid * 0.22)), PAPER_SHADE);
  c.save();
  c.globalAlpha = 0.4;
  rect(c, x + lw - Math.round(w * 0.13), y, Math.round(w * 0.13), lid, TAUPE);
  c.restore();
  const r = Math.max(3, Math.round(w * 0.16));
  const rx = x + Math.round((lw - r) / 2);
  rect(c, rx, y, r, lid, RIBBON);
  rect(c, rx, y, Math.max(1, Math.round(r * 0.18)), lid, RIBBON_LIGHT);
}

/** The bow, sitting on `bottom`. `loose` 0..1 droops the loops as it comes undone. */
export function drawBow(c: Ctx, cx: number, bottom: number, w: number, loose = 0) {
  const h = presentSize(w).bow;
  const rx = Math.max(2, Math.round(h * 0.52));
  const ry = Math.max(1, Math.round(h * (0.36 - loose * 0.12)));
  const cy = bottom - ry - 1 + Math.round(loose * 2);
  const gap = Math.round(rx * (0.95 + loose * 0.25));
  for (const side of [-1, 1]) {
    blob(c, cx + side * gap, cy, rx + 1, ry + 1, INK);
    blob(c, cx + side * gap, cy, rx, ry, RIBBON);
    if (rx > 4) {
      blob(c, cx + side * (gap + 1), cy + 1, Math.round(rx * 0.45), Math.round(ry * 0.4), INK);
      rect(c, cx + side * gap - Math.round(rx * 0.4), cy - ry + 1, Math.round(rx * 0.8), 1, RIBBON_LIGHT);
    }
  }
  const k = Math.max(1, Math.round(h * 0.17));
  rect(c, cx - k - 1, cy - k - 1, k * 2 + 3, k * 2 + 3, INK);
  rect(c, cx - k, cy - k, k * 2 + 1, k * 2 + 1, RIBBON_LIGHT);
}

/** A whole wrapped present standing on `bottom`, centred on `cx`. */
export function drawPresent(c: Ctx, cx: number, bottom: number, w: number) {
  const s = presentSize(w);
  const x = Math.round(cx - w / 2);
  const y = bottom - s.body;
  drawBody(c, x, y, w);
  drawLid(c, x - s.over, y - s.lid, w);
  drawBow(c, Math.round(cx), y - s.lid, w);
}

/** The gym's Christmas tree: weight plates for baubles. `t` (ms) drives the lights. */
export function drawTree(c: Ctx, cx: number, floor: number, h: number, t: number) {
  const dark = "#1F2A1B";
  const mid = "#31402A";
  const light = "#485A3B";
  const pot = Math.round(h * 0.1);
  rect(c, cx - 4, floor - pot - 8, 8, 10, "#3A2A1C");
  rect(c, cx - 11, floor - pot, 22, pot, INK);
  rect(c, cx - 10, floor - pot + 1, 20, pot - 1, BROWN);
  rect(c, cx - 10, floor - pot + 1, 20, 2, TAUPE);
  const top = floor - h;
  const tiers = 4;
  const span = h - pot + 4;
  for (let i = tiers - 1; i >= 0; i--) {
    const y0 = top + Math.round((span * i * 0.72) / tiers);
    const th = Math.round(span * (0.28 + i * 0.06));
    const half = Math.round(h * (0.13 + i * 0.075));
    for (let y = 0; y < th; y++) {
      const ragged = y > th - 4 ? (y % 2 ? 2 : 0) : y % 4 === 3 ? 2 : 0;
      const hw = Math.max(1, Math.round((half * (y + 1)) / th) - ragged);
      rect(c, cx - hw - 1, y0 + y, hw * 2 + 2, 1, INK);
      rect(c, cx - hw, y0 + y, hw * 2, 1, y > th - 5 ? dark : mid);
      if (hw > 3) rect(c, cx - hw + 1, y0 + y, Math.max(1, Math.round(hw * 0.35)), 1, y > th - 5 ? mid : light);
    }
  }
  // Baubles: LFF plates (stone with a brown ring), then twinkling lights.
  const spots: [number, number][] = [[-0.07, 0.24], [0.09, 0.36], [-0.14, 0.46], [0.03, 0.54], [0.2, 0.62], [-0.23, 0.68], [-0.04, 0.75], [0.14, 0.8]];
  for (const [dx, dy] of spots) {
    const x = cx + Math.round(dx * h);
    const y = top + Math.round(dy * h);
    blob(c, x, y, 4, 4, INK);
    blob(c, x, y, 3, 3, STONE);
    blob(c, x, y, 1, 1, BROWN);
  }
  const lights: [number, number][] = [[0.02, 0.2], [-0.09, 0.35], [0.11, 0.49], [-0.05, 0.6], [0.23, 0.72], [-0.17, 0.79], [0.05, 0.69], [-0.26, 0.61]];
  lights.forEach(([dx, dy], i) => bulb(c, cx + Math.round(dx * h), top + Math.round(dy * h), i % 3 === 0 ? BLUE : "#FFE9B0", Math.floor(t / 420 + i) % 3 !== 0));
  // Star.
  const sy = top - 3;
  for (const [x, y, w2, h2] of [[-1, -5, 2, 11], [-5, -1, 10, 3], [-3, -3, 6, 7]] as const) rect(c, cx + x - 1, sy + y - 1, w2 + 2, h2 + 2, INK);
  for (const [x, y, w2, h2] of [[-1, -5, 2, 11], [-5, -1, 10, 3], [-3, -3, 6, 7]] as const) rect(c, cx + x, sy + y, w2, h2, CREAM);
}

function bulb(c: Ctx, x: number, y: number, colour: string, on: boolean) {
  if (on) {
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.16;
    blob(c, x, y, 5, 5, colour);
    c.globalAlpha = 0.22;
    blob(c, x, y, 3, 3, colour);
    c.restore();
  }
  rect(c, x - 1, y - 1, 2, 3, on ? colour : TAUPE);
}

/** Fairy lights strung along the ceiling. */
export function drawLights(c: Ctx, W: number, y: number, t: number) {
  const swag = 64;
  const n = Math.ceil(W / swag) + 1;
  const start = Math.round(W / 2 - (n * swag) / 2);
  let k = 0;
  for (let i = 0; i < n; i++) {
    for (let x = 0; x < swag; x++) {
      const u = x / swag;
      const yy = y + Math.round(13 * 4 * u * (1 - u));
      rect(c, start + i * swag + x, yy, 1, 1, "#120C07");
      if (x % 13 === 6) {
        bulb(c, start + i * swag + x, yy + 3, k % 4 === 2 ? BLUE : "#FFE9B0", Math.floor(t / 560 + k * 1.7) % 4 !== 0);
        k++;
      }
    }
  }
}
