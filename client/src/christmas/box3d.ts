import { BROWN, CREAM, gameAsset, INK, STONE, TAUPE } from "@/game/theme";
import type { Ctx } from "./art";

/**
 * The present as a real 3D box, drawn as pixel art. With no perspective (orthographic), each face of
 * a turned box is a plain parallelogram, so a canvas transform draws its texture exactly. Every
 * frame is then hard-edged and outlined so it sits on the same pixel grid as the sprites.
 */
export const BOX = { w: 78, h: 62, lidW: 86, lidH: 17 };
/** The camera looks slightly down on the box. */
export const CAMERA_PITCH = 0.36;

type V3 = [number, number, number];
export type Rot = { yaw: number; pitch?: number; roll?: number };
type Mat = [V3, V3, V3];

const mul = (a: Mat, b: Mat): Mat =>
  a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]) as V3) as Mat;
const apply = (m: Mat, v: V3): V3 => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as V3;

/** Object turn (roll, then pitch, then yaw), then the camera's tilt. */
export function matrix({ yaw, pitch = 0, roll = 0 }: Rot, camera = CAMERA_PITCH): Mat {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const Y: Mat = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const X: Mat = [[1, 0, 0], [0, cp, -sp], [0, sp, cp]];
  const Z: Mat = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]];
  const C: Mat = [[1, 0, 0], [0, Math.cos(camera), -Math.sin(camera)], [0, Math.sin(camera), Math.cos(camera)]];
  return mul(C, mul(Y, mul(X, Z)));
}

/** Where a point on the box lands on screen, relative to the box's origin (y down). */
export function project(m: Mat, v: V3): { x: number; y: number; z: number } {
  const [x, y, z] = apply(m, v);
  return { x, y: -y, z };
}

const texture = (w: number, h: number, draw: (c: Ctx) => void) => {
  const t = document.createElement("canvas");
  t.width = w;
  t.height = h;
  draw(t.getContext("2d")! as Ctx);
  return t;
};
const fill = (c: Ctx, colour: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
};

const PAPER = "#F3EEDC";
const RIBBON = BROWN;
const RIBBON_LIGHT = "#7A6049";
const CRATE = "#5E4935";
const CRATE_LIGHT = "#7B6248";
const GLOW = "#FFF3CF";

function pattern(c: Ctx, w: number, h: number) {
  for (let j = 0; j * 13 < h; j++)
    for (let i = -1; i * 20 < w; i++) {
      const x = i * 20 + (j % 2 ? 10 : 0) + 4;
      const y = j * 13 + 5;
      fill(c, "#B9A78F", x, y, 2, 5);
      fill(c, "#B9A78F", x + 7, y, 2, 5);
      fill(c, "#B9A78F", x + 2, y + 2, 5, 1);
    }
}
function ribbonV(c: Ctx, w: number, h: number) {
  const x = Math.round(w / 2 - 7);
  fill(c, RIBBON, x, 0, 14, h);
  fill(c, RIBBON_LIGHT, x + 2, 0, 2, h);
  fill(c, "#43331F", x + 13, 0, 1, h);
}
function panel(c: Ctx, w: number, h: number, logo: HTMLImageElement | null) {
  fill(c, CRATE, 0, 0, w, h);
  for (let x = 13; x < w; x += 13) fill(c, "#3A2B1D", x, 0, 1, h);
  fill(c, CRATE_LIGHT, 0, 0, w, 5);
  fill(c, CRATE_LIGHT, 0, h - 5, w, 5);
  fill(c, CRATE_LIGHT, 0, 0, 5, h);
  fill(c, CRATE_LIGHT, w - 5, 0, 5, h);
  c.strokeStyle = "#A58C70";
  c.lineWidth = 1;
  c.strokeRect(0.5, 0.5, w - 1, h - 1);
  for (const [x, y] of [[2, 2], [w - 4, 2], [2, h - 4], [w - 4, h - 4]]) fill(c, STONE, x, y, 2, 2);
  if (logo?.naturalWidth) c.drawImage(logo, Math.round((w - logo.naturalWidth) / 2), Math.round((h - logo.naturalHeight) / 2));
}
/** Light leaking through the crate's planks and edges. */
function cracks(c: Ctx, w: number, h: number) {
  c.fillStyle = GLOW;
  c.globalAlpha = 0.9;
  for (let x = 13; x < w; x += 13) c.fillRect(x, 5, 1, h - 10);
  c.fillRect(0, 0, w, 2);
  c.globalAlpha = 0.35;
  for (let x = 13; x < w; x += 13) c.fillRect(x - 1, 5, 3, h - 10);
  c.fillRect(0, 0, w, 6);
}

export type Skin = "wrapped" | "paper" | "crate";
type Faces = { side: HTMLCanvasElement; top: HTMLCanvasElement; lidSide: HTMLCanvasElement; lidTop: HTMLCanvasElement };

export class Present3D {
  /** The finished picture; its (ox, oy) pixel is the middle of the box's base on the floor. */
  readonly canvas = document.createElement("canvas");
  readonly size = 230;
  readonly ox = 115;
  readonly oy = 168;
  private c: Ctx;
  private skins!: Record<Skin, Faces>;
  private glowSide = texture(BOX.w, BOX.h, (c) => cracks(c, BOX.w, BOX.h));
  private glowLid = texture(BOX.lidW, BOX.lidW, (c) => cracks(c, BOX.lidW, BOX.lidW));
  private inside = texture(BOX.w, BOX.w, (c) => {
    fill(c, "#FFE7A8", 0, 0, BOX.w, BOX.w);
    fill(c, "#FFF6DC", 6, 6, BOX.w - 12, BOX.w - 12);
    fill(c, "#FFFFFF", 16, 16, BOX.w - 32, BOX.w - 32);
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.strokeRect(1.5, 1.5, BOX.w - 3, BOX.w - 3);
  });
  private under = texture(BOX.lidW, BOX.lidW, (c) => {
    fill(c, "#43331F", 0, 0, BOX.lidW, BOX.lidW);
    fill(c, "#2E2216", 5, 5, BOX.lidW - 10, BOX.lidW - 10);
  });

  constructor() {
    this.canvas.width = this.canvas.height = this.size;
    this.c = this.canvas.getContext("2d", { willReadFrequently: true })! as Ctx;
    const logo = new Image();
    this.paint(null);
    logo.onload = () => this.paint(logo);
    logo.src = gameAsset("lff_logo_small.png");
  }

  private paint(logo: HTMLImageElement | null) {
    const { w, h, lidW, lidH } = BOX;
    const paper = (tw: number, th: number, ribbon: "v" | "x" | null, lid = false) =>
      texture(tw, th, (c) => {
        fill(c, lid ? "#FBF8EC" : PAPER, 0, 0, tw, th);
        if (!lid || th > 30) pattern(c, tw, th);
        if (lid && th < 30) fill(c, STONE, 0, th - 3, tw, 3);
        if (ribbon) ribbonV(c, tw, th);
        if (ribbon === "x") {
          c.save();
          c.translate(0, th);
          c.rotate(-Math.PI / 2);
          ribbonV(c, th, tw);
          c.restore();
        }
      });
    const crate = (tw: number, th: number, l: HTMLImageElement | null) => texture(tw, th, (c) => panel(c, tw, th, l));
    this.skins = {
      wrapped: { side: paper(w, h, "v"), top: paper(w, w, null), lidSide: paper(lidW, lidH, "v", true), lidTop: paper(lidW, lidW, "x", true) },
      paper: { side: paper(w, h, null), top: paper(w, w, null), lidSide: paper(lidW, lidH, null, true), lidTop: paper(lidW, lidW, null, true) },
      crate: { side: crate(w, h, logo), top: crate(w, w, null), lidSide: crate(lidW, lidH, null), lidTop: crate(lidW, lidW, logo) },
    };
  }

  /** One face: `o` is its top-left corner, `u` runs along its width and `v` down its height. */
  private face(m: Mat, tex: HTMLCanvasElement, o: V3, u: V3, v: V3, normal: V3, at: { x: number; y: number }, scale: number, opts: { glow?: HTMLCanvasElement; glowAmt?: number; lit?: boolean }) {
    const n = apply(m, normal);
    if (n[2] <= 0.001) return;
    const p = project(m, o);
    const pu = project(m, u);
    const pv = project(m, v);
    const { c } = this;
    c.save();
    c.imageSmoothingEnabled = false;
    c.setTransform((pu.x * scale) / tex.width, (pu.y * scale) / tex.width, (pv.x * scale) / tex.height, (pv.y * scale) / tex.height, at.x + p.x * scale, at.y + p.y * scale);
    c.drawImage(tex, 0, 0);
    if (!opts.lit) {
      // Lamp up and to the left, in front.
      const light = Math.max(0, n[0] * -0.34 + n[1] * 0.74 + n[2] * 0.74);
      c.fillStyle = `rgba(52,34,18,${Math.min(0.62, Math.max(0, 0.8 - light) * 0.85)})`;
      c.fillRect(0, 0, tex.width, tex.height);
    }
    if (opts.glow && opts.glowAmt) {
      c.globalAlpha = Math.min(1, opts.glowAmt);
      c.drawImage(opts.glow, 0, 0, tex.width, tex.height);
    }
    c.restore();
  }

  private cuboid(m: Mat, w: number, h: number, centre: V3, at: { x: number; y: number }, scale: number, side: HTMLCanvasElement, top: HTMLCanvasElement, bottom: HTMLCanvasElement, opts: { glowSide?: HTMLCanvasElement; glowTop?: HTMLCanvasElement; glow?: number; topLit?: boolean; sx?: number; sy?: number }) {
    const a = (w / 2) * (opts.sx ?? 1);
    const b = (h / 2) * (opts.sy ?? 1);
    const [cx, cy, cz] = centre;
    const f = (tex: HTMLCanvasElement, o: V3, u: V3, v: V3, n: V3, glow?: HTMLCanvasElement, lit = false) =>
      this.face(m, tex, [o[0] + cx, o[1] + cy, o[2] + cz], u, v, n, at, scale, { glow, glowAmt: opts.glow, lit });
    f(side, [-a, b, a], [2 * a, 0, 0], [0, -2 * b, 0], [0, 0, 1], opts.glowSide);
    f(side, [a, b, -a], [-2 * a, 0, 0], [0, -2 * b, 0], [0, 0, -1], opts.glowSide);
    f(side, [a, b, a], [0, 0, -2 * a], [0, -2 * b, 0], [1, 0, 0], opts.glowSide);
    f(side, [-a, b, -a], [0, 0, 2 * a], [0, -2 * b, 0], [-1, 0, 0], opts.glowSide);
    f(top, [-a, b, -a], [2 * a, 0, 0], [0, 0, 2 * a], [0, 1, 0], opts.glowTop, opts.topLit);
    f(bottom, [-a, -b, a], [2 * a, 0, 0], [0, 0, -2 * a], [0, -1, 0]);
  }

  clear() {
    this.c.setTransform(1, 0, 0, 1, 0, 0);
    this.c.clearRect(0, 0, this.size, this.size);
  }

  /**
   * Draw the box. `squash` flattens it (and bulges it out to keep its volume), `lift` raises the
   * lid, `rattle` tips it. Returns where the middle of the lid's top is, for the bow.
   */
  draw(o: { skin: Skin; rot: Rot; scale?: number; squash?: number; lift?: number; rattle?: number; glow?: number; lid?: boolean }) {
    this.clear();
    const scale = o.scale ?? 1;
    const sy = 1 - (o.squash ?? 0);
    const sx = 1 + (o.squash ?? 0) * 0.45;
    const m = matrix(o.rot);
    const at = { x: this.ox, y: this.oy };
    const s = this.skins[o.skin];
    const bodyH = BOX.h * sy;
    const open = o.lid === false;
    this.cuboid(m, BOX.w, BOX.h, [0, bodyH / 2, 0], at, scale, s.side, open ? this.inside : s.top, this.under, {
      glowSide: this.glowSide, glow: o.skin === "crate" ? o.glow : 0, topLit: open, sx, sy,
    });
    const top = bodyH + (o.lift ?? 0) - 3;
    if (!open) {
      const r = o.rattle ?? 0;
      const lm = r ? matrix({ yaw: o.rot.yaw + r * 0.6, pitch: (o.rot.pitch ?? 0) + r, roll: (o.rot.roll ?? 0) - r * 0.7 }) : m;
      this.cuboid(lm, BOX.lidW, BOX.lidH, [0, top + (BOX.lidH * sy) / 2, 0], at, scale, s.lidSide, s.lidTop, this.under, {
        glowTop: this.glowLid, glow: o.skin === "crate" ? (o.glow ?? 0) * 0.8 : 0, sx, sy,
      });
    }
    this.crisp();
    const p = project(m, [0, top + BOX.lidH * sy, 0]);
    return { x: p.x * scale, y: p.y * scale };
  }

  /** The lid on its own, tumbling. Its middle sits on (ox, oy). */
  drawLid(skin: Skin, rot: Rot, scale: number) {
    this.clear();
    const s = this.skins[skin];
    this.cuboid(matrix(rot), BOX.lidW, BOX.lidH, [0, 0, 0], { x: this.ox, y: this.oy }, scale, s.lidSide, s.lidTop, this.under, {});
    this.crisp();
  }

  /** Hard edges and a one-pixel ink outline. */
  private crisp() {
    const { size: n } = this;
    const img = this.c.getImageData(0, 0, n, n);
    const d = img.data;
    const solid = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) solid[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    for (let i = 0; i < n * n; i++) {
      const k = i * 4;
      if (solid[i]) {
        d[k + 3] = 255;
        continue;
      }
      const x = i % n;
      const edge = (x > 0 && solid[i - 1]) || (x < n - 1 && solid[i + 1]) || (i >= n && solid[i - n]) || (i < n * n - n && solid[i + n]);
      if (edge) {
        d[k] = 0x2a; d[k + 1] = 0x1f; d[k + 2] = 0x15; d[k + 3] = 255;
      } else d[k + 3] = 0;
    }
    this.c.putImageData(img, 0, 0);
  }
}

/** A scrap of torn wrapping paper (or ribbon), turning over in the air. */
export function drawScrap(c: Ctx, tex: CanvasImageSource, sx: number, sy: number, w: number, h: number, x: number, y: number, rot: Rot, scale = 1) {
  const m = matrix(rot, 0);
  const u = project(m, [w, 0, 0]);
  const v = project(m, [0, -h, 0]);
  const back = apply(m, [0, 0, 1])[2] < 0;
  c.save();
  c.imageSmoothingEnabled = false;
  c.transform((u.x * scale) / w, (u.y * scale) / w, (v.x * scale) / h, (v.y * scale) / h, Math.round(x), Math.round(y));
  if (back) {
    c.fillStyle = TAUPE;
    c.fillRect(-w / 2, -h / 2, w, h);
  } else c.drawImage(tex, sx, sy, w, h, -w / 2, -h / 2, w, h);
  c.restore();
}

export const paperTexture = () => texture(96, 96, (c) => { fill(c, PAPER, 0, 0, 96, 96); pattern(c, 96, 96); });
export const ribbonTexture = () => texture(48, 8, (c) => { fill(c, RIBBON, 0, 0, 48, 8); fill(c, RIBBON_LIGHT, 0, 2, 48, 2); });
export { CREAM, GLOW };
