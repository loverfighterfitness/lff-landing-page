import { useEffect, useRef } from "react";
import { BAD, BLUE, BROWN, CREAM, gameAsset, INK, STONE, TAUPE } from "@/game/theme";
import { drawBow, drawLights, drawTree, type Ctx } from "./art";
import { BOX, drawScrap, paperTexture, Present3D, ribbonTexture, type Rot, type Skin } from "./box3d";
import { LOOT, lootArt } from "./loot";
import { BLOW_AT, HUSH_AT, LAND_MS, type Opening, type OpeningEvent } from "./opening";
import { clamp01, easeIn, easeOut, mix, Spring } from "./physics";

type Pose = "handover" | "stance" | "flex" | "victory";
export const spriteUrl = (pose: Pose) => `/christmas/levi_${pose}.png?v=2`;
/** Where the present sits in the handover sprite: its middle and base, from the sprite's top-left. */
const HAND = { x: 19, y: 47, scale: 0.27 };
/** The turn the box rests at, so you see two sides and the top. */
const REST_YAW = 0.45;
/** The gym lights come up over this long when the page opens. */
const LIGHTS_UP = 1500;

type Bit = { x: number; y: number; vx: number; vy: number; w: number; h: number; colour: string; spin: number; drag: number; back?: boolean };
type Scrap = { x: number; y: number; vx: number; vy: number; w: number; h: number; sx: number; sy: number; rot: Required<Rot>; vr: Required<Rot>; ribbon?: boolean };
type Loot = { kind: string; x: number; y: number; vx: number; vy: number; floor: number; a: number; va: number; scale: number };
type Ring = { x: number; y: number; t: number; life: number; size: number; power: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; t: number; pull?: boolean };
type Streamer = { trail: { x: number; y: number }[]; x: number; y: number; vx: number; vy: number; colour: string; phase: number };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const load = (src: string) => {
  const img = new Image();
  img.src = src;
  return img;
};
const CONFETTI = [CREAM, CREAM, BLUE, STONE, BAD, "#FFE08A"];

/**
 * The gym, Levi and the present. Three stacked canvases share one small pixel grid: the scene, a
 * softly-scaled light layer on top of it (so glows are smooth, not blocky), and confetti in front.
 * The Opening decides what's happening; this draws it and reports timed events back.
 */
export default function PresentScene({ opening, calm, onEvent, aim }: {
  opening: Opening;
  calm: boolean;
  onEvent: (e: OpeningEvent) => void;
  /** Where the last tap landed, -1 (left) to 1 (right): the box kicks away from it. */
  aim: React.RefObject<number>;
}) {
  const rigRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const lightRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const report = useRef(onEvent);
  report.current = onEvent;

  useEffect(() => {
    const rig = rigRef.current!;
    const stage = rig.parentElement!;
    const [cv, light, front] = [ref.current!, lightRef.current!, frontRef.current!];
    const c = cv.getContext("2d")! as Ctx;
    const lc = light.getContext("2d")! as Ctx;
    const fc = front.getContext("2d")! as Ctx;
    const bg = load(gameAsset("gym_bg_plain.png"));
    const sprites: Record<Pose, HTMLImageElement> = { handover: load(spriteUrl("handover")), stance: load(spriteUrl("stance")), flex: load(spriteUrl("flex")), victory: load(spriteUrl("victory")) };
    const box = new Present3D();
    const lid = new Present3D();
    const paperTex = paperTexture();
    const ribbonTex = ribbonTexture();

    let W = 200;
    let H = 420;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const vw = stage.clientWidth * dpr;
      const vh = stage.clientHeight * dpr;
      // The background is 480 tall: pick the smallest whole scale that covers the height with it.
      let k = Math.max(1, Math.ceil(vh / 480));
      if (vh / k < 360) k = vh / 400;
      W = Math.ceil(vw / k);
      H = Math.ceil(vh / k);
      for (const el of [cv, light, front]) {
        el.width = W;
        el.height = H;
        el.style.width = `${(W * k) / dpr}px`;
        el.style.height = `${(H * k) / dpr}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);

    // Moving parts.
    let bits: Bit[] = [];
    let scraps: Scrap[] = [];
    let loot: Loot[] = [];
    let rings: Ring[] = [];
    let sparks: Spark[] = [];
    let streamers: Streamer[] = [];
    const motes = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), s: rnd(0.4, 1), p: rnd(0, 6) }));
    const yaw = new Spring(REST_YAW, REST_YAW, 70, 7);
    const roll = new Spring(0, 0, 190, 9);
    const hop = new Spring(0, 0, 260, 15);
    const squash = new Spring(0, 0, 420, 15);
    const zoom = new Spring(1, 1, 90, 13);
    const leviY = new Spring(0, 0, 260, 17);
    let shake = 0;
    let phase = opening.phase;
    let reps = opening.reps;
    let skin: Skin = "wrapped";
    let blown = false;
    let cannons = false;
    let hypeUntil = 0;
    let flash = 0;
    let side = 1;

    const floorY = () => Math.round(H * 0.625);
    const boxBase = () => Math.round(H * 0.815);

    const reset = () => {
      bits = []; scraps = []; loot = []; rings = []; sparks = []; streamers = [];
      skin = "wrapped"; blown = false; cannons = false; flash = 0; shake = 0;
      for (const s of [roll, hop, squash, leviY]) s.set(0);
      yaw.set(REST_YAW);
      zoom.set(1);
      zoom.target = 1;
    };

    const spray = (n: number, x: number, y: number, power: number, colours: readonly string[], o: { angle?: number; spread?: number; big?: number } = {}) => {
      for (let i = 0; i < n; i++) {
        const a = (o.angle ?? -Math.PI / 2) + (Math.random() - 0.5) * Math.PI * (o.spread ?? 1);
        const v = power * rnd(0.35, 1.2);
        const big = o.big ?? 2;
        bits.push({ x: x + rnd(-14, 14), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: big + Math.floor(Math.random() * 3), h: big + Math.floor(Math.random() * 2), colour: pick(colours), spin: rnd(0, 6), drag: rnd(0.965, 0.985) });
      }
    };
    const ring = (power: number, size: number, life = 520, y = boxBase()) => rings.push({ x: W / 2, y, t: 0, life, size, power });
    const tear = (n: number, ribbon: boolean, power: number) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + rnd(-1.25, 1.25);
        const v = power * rnd(0.5, 1.15);
        const w = ribbon ? rnd(16, 34) : rnd(14, 34);
        const h = ribbon ? 6 : rnd(12, 28);
        scraps.push({
          x: W / 2 + rnd(-30, 30), y: boxBase() - rnd(20, 80), vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          w: Math.round(w), h: Math.round(h), sx: ribbon ? 0 : Math.floor(rnd(0, 60)), sy: ribbon ? 0 : Math.floor(rnd(0, 60)),
          rot: { yaw: rnd(0, 6), pitch: rnd(0, 6), roll: rnd(0, 6) }, vr: { yaw: rnd(-9, 9), pitch: rnd(-9, 9), roll: rnd(-5, 5) }, ribbon,
        });
      }
    };

    const onRep = () => {
      const from = aim.current || side;
      side = -side;
      yaw.v -= from * (7 + reps * 3);
      roll.v -= from * (1.7 + reps * 0.5);
      hop.v += 190 + reps * 50;
      squash.v += 4.5;
      zoom.v += 0.35;
      shake = 4 + reps * 3;
      hypeUntil = performance.now() + 620;
      leviY.v -= 90;
      if (reps === 1) {
        // The bow comes undone and the ribbon whips away.
        skin = "paper";
        tear(9, true, 5.5);
        spray(16, W / 2, boxBase() - 76, 3.4, [BROWN, "#7A6049", CREAM], { spread: 1 });
        ring(0.5, 90);
      } else if (reps === 2) {
        // The paper rips off: there's a crate under it.
        skin = "crate";
        tear(26, false, 7);
        spray(34, W / 2, boxBase() - 50, 5, ["#F3EEDC", "#F3EEDC", STONE], { spread: 1.3 });
        ring(0.9, 130);
        shake = 10;
      }
    };
    const onLand = () => {
      squash.v += 13;
      zoom.v += 0.75;
      shake = 9;
      leviY.v -= 130;
      ring(0.8, 130, 600);
      for (const d of [-1, 1]) spray(16, W / 2 + d * 40, boxBase() - 2, 2.6, ["#8A7060", "#6B5642", "#A8937C"], { angle: d > 0 ? -0.25 : Math.PI + 0.25, spread: 0.28, big: 2 });
    };
    const onBlow = () => {
      flash = 1;
      shake = 17;
      zoom.set(1.3);
      zoom.target = 1;
      hop.set(0);
      squash.set(0.3);
      yaw.set(REST_YAW);
      roll.set(0);
      leviY.v -= 330;
      ring(1.6, Math.max(W, H) * 0.9, 900, boxBase() - 40);
      ring(1, Math.max(W, H) * 0.5, 700, boxBase() - 40);
      spray(Math.min(330, 170 + Math.round(W / 4)), W / 2, boxBase() - 60, 10.5, CONFETTI, { spread: W > 400 ? 0.85 : 0.5, big: 3 });
      const n = W > 400 ? 22 : 13;
      for (let i = 0; i < n; i++) {
        const dx = W > 400 ? rnd(-4.4, 4.4) : rnd(-1.9, 1.9);
        loot.push({ kind: LOOT[i % LOOT.length], x: W / 2 + rnd(-12, 12), y: boxBase() - 60, vx: dx, vy: -rnd(5.2, 9.4), floor: boxBase() + rnd(-26, Math.min(44, H - boxBase() - 12)), a: rnd(0, 6), va: rnd(-0.22, 0.22), scale: pick([1.5, 2, 2]) });
      }
      for (let i = 0; i < (W > 400 ? 14 : 8); i++) streamers.push({ trail: [], x: W / 2 + rnd(-10, 10), y: boxBase() - 60, vx: rnd(-1, 1) * (W > 400 ? 6 : 3), vy: -rnd(7, 12), colour: pick([CREAM, BLUE, BAD, "#FFE08A", TAUPE]), phase: rnd(0, 6) });
      for (let i = 0; i < 50; i++) {
        const a = rnd(0, Math.PI * 2);
        const v = rnd(2, 8);
        sparks.push({ x: W / 2, y: boxBase() - 60, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(300, 900), t: 0 });
      }
    };

    /* ─── Drawing ─── */

    const drawBg = () => {
      c.fillStyle = "#120C07";
      c.fillRect(0, 0, W, H);
      if (!bg.naturalWidth) return;
      // Mirror the gym out to the sides so wide screens get more room, not a zoomed-in wall.
      const bw = bg.naturalWidth;
      const x0 = Math.round((W - bw) / 2);
      const n = Math.ceil(Math.max(0, x0) / bw);
      for (let i = -n; i <= n; i++) {
        c.save();
        if (i % 2) {
          c.translate(x0 + i * bw + bw, 0);
          c.scale(-1, 1);
        } else c.translate(x0 + i * bw, 0);
        c.drawImage(bg, 0, 0);
        c.restore();
      }
    };

    const shadow = (x: number, y: number, rx: number, alpha = 0.5) => {
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = "#0A0603";
      const ry = Math.max(2, Math.round(rx * 0.16));
      for (let j = -ry; j <= ry; j++) {
        const hw = Math.round(rx * Math.sqrt(1 - (j * j) / (ry * ry + 1)));
        c.fillRect(Math.round(x) - hw, Math.round(y) + j, hw * 2, 1);
      }
      c.restore();
    };

    const drawLevi = (pose: Pose, dy: number, ctx: Ctx = c) => {
      const img = sprites[pose];
      if (!img.naturalWidth) return { x: 0, y: 0 };
      const x = Math.round(W / 2 - img.naturalWidth / 2 + (pose === "handover" ? 4 : 0));
      const y = Math.round(floorY() - img.naturalHeight + Math.min(0, dy));
      if (ctx === c) shadow(W / 2, floorY() - 4, 46 + Math.min(0, dy) * 0.4);
      ctx.drawImage(img, x, y);
      return { x, y };
    };

    /** The gym's lamps: `level` 1 is normal, 0 is blackout. Glow from the box pushes the dark back. */
    const drawDark = (level: number, glow: number) => {
      const dark = 1 - clamp01(level);
      const cy = mix(H * 0.5, boxBase() - 40, clamp01(glow));
      const g = c.createRadialGradient(W / 2, cy, 18, W / 2, cy, Math.max(W * 0.72, H * 0.55));
      g.addColorStop(0, `rgba(10,6,4,${dark * (0.82 - glow * 0.6)})`);
      g.addColorStop(0.4, `rgba(10,6,4,${mix(0.08, 0.93 - glow * 0.25, dark)})`);
      g.addColorStop(1, `rgba(10,6,4,${mix(0.72, 0.98, dark)})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    };

    const glowAt = (x: number, y: number, r: number, colour: string, alpha: number) => {
      if (alpha <= 0 || r <= 0) return;
      const g = lc.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${colour},${alpha})`);
      g.addColorStop(0.35, `rgba(${colour},${alpha * 0.42})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      lc.fillStyle = g;
      lc.fillRect(x - r, y - r, r * 2, r * 2);
    };

    /** Shafts of light fanning up out of the box, fading with distance. */
    const beams = (strength: number, now: number, spread = 1) => {
      if (strength <= 0.01) return;
      const y = boxBase() - BOX.h * 0.9;
      const len = H * 1.05;
      lc.save();
      lc.globalCompositeOperation = "lighter";
      for (let i = 0; i < 13; i++) {
        const drift = Math.sin(now / (1400 + i * 130) + i * 2.1) * 0.11;
        const a = -Math.PI / 2 + (((i - 6) / 6) * 1.05 + drift) * spread;
        const w = (0.035 + ((i * 7) % 5) * 0.012) * (0.7 + spread * 0.3);
        const ex = W / 2 + Math.cos(a) * len;
        const ey = y + Math.sin(a) * len;
        const g = lc.createLinearGradient(W / 2, y, ex, ey);
        const s = strength * (0.55 + 0.45 * Math.sin(now / 520 + i * 1.7));
        g.addColorStop(0, `rgba(255,238,190,${0.5 * s})`);
        g.addColorStop(0.3, `rgba(255,226,160,${0.22 * s})`);
        g.addColorStop(1, "rgba(255,214,140,0)");
        lc.fillStyle = g;
        lc.beginPath();
        lc.moveTo(W / 2 - 9, y);
        lc.lineTo(W / 2 + Math.cos(a - w) * len, y + Math.sin(a - w) * len);
        lc.lineTo(W / 2 + Math.cos(a + w) * len, y + Math.sin(a + w) * len);
        lc.lineTo(W / 2 + 9, y);
        lc.fill();
      }
      lc.restore();
    };

    let boxAt: { x: number; y: number } | null = null;
    const drawBoxAt = (x: number, y: number) => {
      boxAt = { x: Math.round(x - box.ox), y: Math.round(y - box.oy) };
      c.drawImage(box.canvas, boxAt.x, boxAt.y);
    };

    /** One black-on-cream frame at the instant it blows, like a comic panel. */
    const impact = (pose: Pose) => {
      const draw = (src: CanvasImageSource, x: number, y: number) => {
        fc.drawImage(src, x, y);
      };
      fc.clearRect(0, 0, W, H);
      const img = sprites[pose];
      if (img.naturalWidth) draw(img, Math.round(W / 2 - img.naturalWidth / 2), floorY() - img.naturalHeight);
      draw(box.canvas, Math.round(W / 2 - box.ox), Math.round(boxBase() - box.oy));
      fc.globalCompositeOperation = "source-in";
      fc.fillStyle = INK;
      fc.fillRect(0, 0, W, H);
      fc.globalCompositeOperation = "source-over";
      c.fillStyle = "#FFF6DC";
      c.fillRect(0, 0, W, H);
      c.fillStyle = STONE;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + 0.06;
        c.beginPath();
        c.moveTo(W / 2 + Math.cos(a) * 74, boxBase() - 40 + Math.sin(a) * 74);
        c.lineTo(W / 2 + Math.cos(a - 0.03) * H, boxBase() - 40 + Math.sin(a - 0.03) * H);
        c.lineTo(W / 2 + Math.cos(a + 0.03) * H, boxBase() - 40 + Math.sin(a + 0.03) * H);
        c.fill();
      }
      c.drawImage(front, 0, 0);
      fc.clearRect(0, 0, W, H);
    };

    let last = performance.now();
    let raf = 0;
    let ambient = calm ? 1 : 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // Cap the step so coming back to the tab doesn't jump the story ahead.
      const dt = Math.min(50, now - last);
      const step = dt / 16.67;
      last = now;
      const timed = opening.tick(dt);
      if (timed) report.current(timed);
      // Calm mode goes straight from the last tap to what's inside.
      if (calm && opening.phase === "bursting") {
        const done = opening.skip();
        if (done) report.current(done);
      }

      if (opening.phase !== phase || opening.reps !== reps) {
        const was = phase;
        const more = opening.reps > reps;
        phase = opening.phase;
        reps = opening.reps;
        if (phase === "held") reset();
        else if (calm) skin = reps === 0 ? "wrapped" : reps === 1 ? "paper" : "crate";
        else if (phase === "ready" && was === "landing") onLand();
        else if (more && phase === "ready") onRep();
        if (phase === "bursting" && !calm) { skin = "crate"; hop.v += 120; squash.v += 5; shake = 8; yaw.target = REST_YAW; }
        if (phase === "open") { skin = "crate"; if (!blown) { blown = true; if (!calm) onBlow(); } }
      }
      const { t } = opening;
      const bursting = phase === "bursting" && !calm;
      if (bursting && !blown && opening.blown) { blown = true; onBlow(); }
      const charging = bursting && t < HUSH_AT;
      const hush = bursting && t >= HUSH_AT && t < BLOW_AT;
      const charge = charging ? easeIn(t / HUSH_AT) * 0.8 + (t / HUSH_AT) * 0.2 : 0;
      const sinceBlow = bursting ? t - BLOW_AT : phase === "open" ? 10_000 : -1;

      for (const s of [yaw, roll, hop, squash, leviY]) s.step(dt);
      if (hop.x < 0 && phase === "ready") { squash.v += Math.min(6, -hop.v * 0.012); hop.x = 0; hop.v = Math.abs(hop.v) * 0.28; }
      if (leviY.x > 0) leviY.set(0);

      // Camera.
      if (charging) zoom.set(1 + charge * 0.2);
      else if (hush) zoom.set(1.24);
      else zoom.step(dt);
      shake = charging ? Math.max(shake * 0.86 ** step, charge * 7) : hush ? 0 : shake * 0.88 ** step;
      const z = calm ? 1 : Math.max(1, zoom.x);
      const pad = 1 + Math.min(0.06, shake * 0.0045);
      rig.style.transform = calm ? "" : `translate3d(${rnd(-1, 1) * shake}px, ${rnd(-1, 1) * shake}px, 0) scale(${z * pad})`;

      // Lights: up at the start, out for the charge, back on with the bang.
      const want = charging ? 0.85 - charge * 0.9 : hush ? 0 : 1;
      if (phase === "held" && opening.t < LIGHTS_UP && !calm) ambient = easeOut((opening.t - 450) / (LIGHTS_UP - 450));
      else ambient += (want - ambient) * (1 - Math.exp(-dt / (blown ? 60 : 130)));
      const glow = charging ? charge : hush ? 0.12 : blown ? (phase === "open" ? 0.7 : 1) : reps === 2 ? 0.28 + Math.sin(now / 210) * 0.08 : 0;

      c.setTransform(1, 0, 0, 1, 0, 0);
      c.imageSmoothingEnabled = false;
      lc.clearRect(0, 0, W, H);
      fc.clearRect(0, 0, W, H);

      // The comic-panel frame.
      if (sinceBlow >= 0 && sinceBlow < 85) {
        box.draw({ skin: "crate", rot: { yaw: REST_YAW }, squash: 0.25, lift: 10 });
        impact("stance");
        return;
      }

      drawBg();
      drawTree(c, Math.round(W / 2 - Math.min(W * 0.4, 150)), floorY() - 14, Math.round(H * 0.36), calm ? 0 : now);

      // Levi.
      const bob = calm ? 0 : Math.floor(now / 550) % 2;
      const poseNow: Pose = phase === "held" ? "handover" : blown ? "victory" : phase === "ready" && now < hypeUntil ? "flex" : "stance";
      const jitter = charging ? Math.round(rnd(-1, 1) * charge * 1.4) : 0;
      let hand = { x: 0, y: 0 };
      if (phase !== "open" || opening.t < 60) {
        const jump = blown && bursting ? -Math.abs(Math.sin(sinceBlow / 210)) * 13 : 0;
        c.save();
        c.translate(jitter, 0);
        hand = drawLevi(poseNow, leviY.x / 4 + jump + (phase === "held" || phase === "ready" ? -bob : 0));
        c.restore();
      }
      drawDark(ambient, glow);
      const stringsOn = charging ? Math.random() > charge * 0.9 : !hush;
      if (stringsOn) drawLights(c, W, Math.round(H * 0.035), calm ? 0 : now);

      // The present.
      const base = boxBase();
      boxAt = null;
      if (phase === "landing") {
        // Thrown: out of his hand, up towards the camera, and down hard.
        const u = clamp01(t / LAND_MS);
        const x0 = hand.x + (sprites.stance.naturalWidth - sprites.handover.naturalWidth) / 2 + 4 + HAND.x;
        const y0 = floorY() - sprites.handover.naturalHeight + HAND.y;
        const arc = u < 0.62 ? easeOut(u / 0.62) : 1 - easeIn((u - 0.62) / 0.38);
        const apex = Math.min(y0, base) - 22;
        const x = mix(x0, W / 2, easeOut(u * 1.15));
        const y = u < 0.62 ? mix(y0, apex, arc) : mix(base, apex, arc);
        const scale = u < 0.62 ? mix(HAND.scale, 1.28, easeOut(u / 0.62)) : mix(1.28, 1, easeIn((u - 0.62) / 0.38));
        const spin = calm ? 0 : 1 - easeOut(u);
        const p = box.draw({ skin, scale, rot: { yaw: REST_YAW - spin * 13, pitch: spin * 1.9, roll: calm ? 0 : Math.sin(u * Math.PI) * 0.5 } });
        shadow(W / 2, base - 4, 14 + 46 * easeIn(u), 0.15 + 0.4 * easeIn(u));
        drawBoxAt(x, y);
        if (spin < 0.12) drawBow(c, Math.round(x + p.x), Math.round(y + p.y) + 4, Math.round(80 * scale));
      } else if (phase === "ready" || (bursting && !blown)) {
        const idle = phase === "ready" && !calm ? Math.sin(now / 1300) * 0.07 : 0;
        const beat = phase === "ready" && !calm && now % 2000 < 240 ? Math.sin(now / 20) * (0.012 + reps * 0.014) : 0;
        // Charging, it lifts off the floor and spins up. In the hush it drops into itself.
        const hover = charging ? charge * 34 : hush ? 26 : 0;
        const rise = Math.max(0, hop.x) / 5 + hover;
        const spin = charging ? (t / 1000) ** 3 * 3.1 : hush ? (HUSH_AT / 1000) ** 3 * 3.1 : 0;
        const rattle = charging ? Math.sin(now / 17) * 0.11 * charge : reps === 2 ? beat * 1.6 : 0;
        const hushed = hush ? easeOut((t - HUSH_AT) / (BLOW_AT - HUSH_AT)) : 0;
        shadow(W / 2, base - 4, 62 - rise * 0.5, 0.55 - rise * 0.005);
        const p = box.draw({
          skin, rot: { yaw: yaw.x + idle + spin, roll: roll.x * 0.5 + beat + (charging ? rnd(-0.03, 0.03) * charge : 0) },
          squash: calm ? 0 : hush ? -0.06 : Math.max(-0.2, Math.min(0.42, squash.x)),
          scale: 1 - hushed * 0.3, lift: reps === 2 ? 3 + Math.abs(Math.sin(now / 240)) * 2 : charging ? 3 + charge * 9 * Math.abs(Math.sin(now / 26)) : 0,
          rattle, glow: charging ? 0.3 + charge : hush ? 1 - hushed * 0.7 : reps === 2 ? 0.3 + Math.sin(now / 210) * 0.15 : 0,
        });
        drawBoxAt(W / 2, base - rise);
        if (skin === "wrapped") drawBow(c, Math.round(W / 2 + p.x), Math.round(base - rise + p.y) + 4, 80, clamp01(Math.abs(roll.x)));
        if (charging) {
          if (Math.random() < 0.5 + charge) {
            const a = rnd(0, Math.PI * 2);
            const r = rnd(90, 170);
            sparks.push({ x: W / 2 + Math.cos(a) * r, y: base - 45 + Math.sin(a) * r, vx: 0, vy: 0, life: 620, t: 0, pull: true });
          }
        }
        if (reps >= 2) beams((charging ? 0.25 + charge * 0.9 : hush ? 0.1 : 0.2) + Math.sin(now / 160) * 0.04, now, charging ? 0.35 + charge * 0.65 : 0.5);
      } else if (phase !== "held") {
        shadow(W / 2, base - 4, 62);
        box.draw({ skin: "crate", rot: { yaw: REST_YAW, roll: 0 }, squash: calm ? 0 : Math.max(-0.2, Math.min(0.42, squash.x)), lid: false });
        drawBoxAt(W / 2, base);
        const s = sinceBlow / 1000;
        beams(phase === "open" ? 0.5 : mix(1.5, 0.85, clamp01(s)), now);
        // The lid tumbles up and past the camera.
        if (s >= 0 && s < 0.95 && !calm) {
          const size = 1 + s * 1.9;
          lid.drawLid("crate", { yaw: 0.45 + s * 5, pitch: s * 8.2, roll: s * 2.4 }, Math.min(1.55, size));
          const grow = size / Math.min(1.55, size);
          const n = Math.round(lid.size * grow);
          fc.imageSmoothingEnabled = false;
          fc.drawImage(lid.canvas, Math.round(W / 2 + s * 95 - (lid.ox / lid.size) * n), Math.round(base - 74 - s * 640 - s * s * 90 - (lid.oy / lid.size) * n), n, n);
        }
      }

      // Second wave of confetti, from both bottom corners.
      if (bursting && sinceBlow > 420 && !cannons) {
        cannons = true;
        for (const d of [-1, 1]) spray(W > 400 ? 90 : 55, W / 2 - d * (W / 2 + 6), H * 0.9, W > 400 ? 12 : 9.5, CONFETTI, { angle: -Math.PI / 2 + d * 0.42, spread: 0.22, big: 3 });
      }
      if (phase === "open" && !calm && bits.length < 30 && Math.random() < 0.25) {
        bits.push({ x: Math.random() * W, y: -4, vx: 0, vy: 0.4, w: 2, h: 3, colour: pick(CONFETTI), spin: rnd(0, 6), drag: 0.97, back: true });
      }

      /* ─── Things in the air ─── */
      loot = loot.filter((l) => l.x > -30 && l.x < W + 30);
      for (const l of [...loot].sort((a, b) => a.floor - b.floor)) {
        l.vy += 0.24 * step;
        l.x += l.vx * step;
        l.y += l.vy * step;
        l.a += l.va * step;
        if (l.y > l.floor && l.vy > 0) {
          l.y = l.floor;
          l.vy *= -0.42;
          l.vx *= 0.6;
          l.va *= 0.5;
          if (Math.abs(l.vy) < 0.7) { l.vy = 0; l.vx = 0; l.va = 0; l.a = Math.round(l.a / (Math.PI / 2)) * (Math.PI / 2); }
        }
        const art = lootArt(l.kind);
        const resting = l.vy === 0 && l.va === 0;
        if (l.y > l.floor - 30) shadow(l.x, l.floor + art.height * 0.4 * l.scale, art.width * 0.45 * l.scale, 0.4);
        const on = resting || l.vy > 0 ? c : fc;
        on.save();
        on.imageSmoothingEnabled = false;
        on.translate(Math.round(l.x), Math.round(l.y));
        on.rotate(Math.round(l.a / (Math.PI / 8)) * (Math.PI / 8));
        on.scale(l.scale, l.scale);
        on.drawImage(art, -Math.round(art.width / 2), -Math.round(art.height / 2));
        on.restore();
      }

      scraps = scraps.filter((s) => s.y < H + 40);
      for (const s of scraps) {
        s.vy += 0.15 * step;
        s.vx *= 0.975 ** step;
        s.vy *= 0.975 ** step;
        s.x += s.vx * step;
        s.y += s.vy * step;
        for (const k of ["yaw", "pitch", "roll"] as const) s.rot[k] += (s.vr[k] * dt) / 1000;
        drawScrap(fc, s.ribbon ? ribbonTex : paperTex, s.sx, s.sy, s.w, s.h, s.x, s.y, s.rot);
      }

      streamers = streamers.filter((s) => s.y < H + 60);
      for (const s of streamers) {
        s.vy = s.vy * 0.968 ** step + 0.16 * step;
        s.vx *= 0.972 ** step;
        if (s.vy > 1.5) s.vy = 1.5;
        s.x += (s.vx + Math.sin(now / 130 + s.phase) * 1.1) * step;
        s.y += s.vy * step;
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 24) s.trail.shift();
        fc.fillStyle = s.colour;
        for (let i = 1; i < s.trail.length; i++) {
          const a = s.trail[i - 1];
          const b = s.trail[i];
          const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
          for (let j = 0; j < n; j++) fc.fillRect(Math.round(mix(a.x, b.x, j / n)), Math.round(mix(a.y, b.y, j / n)), 2, 2);
        }
      }

      bits = bits.filter((p) => p.y < H + 8);
      for (const p of bits) {
        p.vy = p.vy * p.drag ** step + 0.075 * step;
        p.vx *= p.drag ** step;
        if (p.vy > 1.2) p.vy = 1.2 + (p.vy - 1.2) * 0.9;
        p.x += (p.vx + Math.sin(now / 300 + p.spin) * 0.25) * step;
        p.y += p.vy * step;
        // Paper turning over: it narrows and widens as it falls.
        const w = Math.max(1, Math.round(p.w * Math.abs(Math.sin(now / 140 + p.spin))));
        const on = p.back ? c : fc;
        on.fillStyle = p.colour;
        on.fillRect(Math.round(p.x), Math.round(p.y), w, p.h);
      }

      /* ─── Light layer ─── */
      lc.globalCompositeOperation = "lighter";
      // Lamps, then whatever the box is giving off.
      for (let i = -3; i <= 3; i++) glowAt(W / 2 + i * 135 * (Math.abs(i) > 0 ? 1 : 0), H * 0.1, 62, "255,206,130", 0.2 * ambient);
      const boxGlow = charging ? 0.2 + charge * 0.9 : hush ? 0.1 : blown ? (phase === "open" ? 0.5 : mix(1.3, 0.75, clamp01(sinceBlow / 1200))) : reps === 2 ? glow * 0.9 : 0;
      glowAt(W / 2, base - 46, 70 + boxGlow * 95, "255,226,160", Math.min(0.95, boxGlow * 0.62));
      if (blown) glowAt(W / 2, base - 52, 38, "255,250,232", 0.7);
      for (const m of motes) {
        // Dust hanging in the light.
        const x = ((m.x * W + Math.sin(now / 2600 + m.p) * 9) % W + W) % W;
        const y = (((m.y * H - (calm ? 0 : now / 170) * m.s) % H) + H) % H;
        glowAt(x, y, 2.4 * m.s, "255,226,170", (0.22 + 0.2 * Math.sin(now / 700 + m.p)) * ambient);
      }
      sparks = sparks.filter((s) => s.t < s.life);
      for (const s of sparks) {
        s.t += dt;
        const u = s.t / s.life;
        if (s.pull) {
          // Sucked into the crate, faster as they get close.
          const k = 1 - easeIn(u) * 0.16 * step - 0.02 * step;
          s.x = W / 2 + (s.x - W / 2) * k;
          s.y = base - 50 + (s.y - base + 50) * k;
          glowAt(s.x, s.y, 4, "255,232,170", 0.8 * Math.sin(u * Math.PI));
        } else {
          s.x += s.vx * step;
          s.y += s.vy * step;
          s.vx *= 0.95 ** step;
          s.vy = s.vy * 0.95 ** step + 0.05 * step;
          glowAt(s.x, s.y, 5, "255,232,170", 1 - u);
        }
      }
      rings = rings.filter((r) => r.t < r.life);
      for (const r of rings) {
        r.t += dt;
        const u = easeOut(r.t / r.life);
        lc.strokeStyle = `rgba(255,240,205,${Math.min(0.9, r.power * 0.75) * (1 - u)})`;
        lc.lineWidth = 1 + 7 * r.power * (1 - u);
        lc.beginPath();
        lc.ellipse(r.x, r.y, 20 + r.size * u, (20 + r.size * u) * (r.power > 1.2 ? 0.85 : 0.3), 0, 0, Math.PI * 2);
        lc.stroke();
      }
      if (flash > 0.01) {
        lc.fillStyle = `rgba(255,246,220,${flash * 0.92})`;
        lc.fillRect(0, 0, W, H);
        flash *= 0.86 ** step;
      }
      // The light comes from inside and behind the box, so keep the box itself crisp. Not while it's
      // in full flash, when everything should be blown out.
      if (boxAt && flash < 0.35) {
        lc.globalCompositeOperation = "destination-out";
        lc.globalAlpha = 0.8 * (1 - flash / 0.35);
        lc.drawImage(box.canvas, (boxAt as { x: number; y: number }).x, (boxAt as { x: number; y: number }).y);
        lc.globalAlpha = 1;
        // Put the light back where it spills out of the top.
        lc.globalCompositeOperation = "lighter";
        if (blown) glowAt(W / 2, base - BOX.h - 4, 44, "255,246,214", 0.75);
      }
      lc.globalCompositeOperation = "source-over";
      // Clear the air in front of the app so it can be read.
      front.style.opacity = phase === "open" ? String(1 - clamp01((opening.t - 250) / 900)) : "1";
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [opening, calm, aim]);

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
      <div ref={rigRef} className="absolute inset-0" style={{ transformOrigin: "50% 74%", willChange: "transform" }}>
        <canvas ref={ref} className="absolute left-0 top-0" style={{ imageRendering: "pixelated" }} />
        <canvas ref={lightRef} className="absolute left-0 top-0" style={{ mixBlendMode: "screen" }} />
      </div>
      {/* In front of the app once it's out, so the confetti falls past it. */}
      <canvas ref={frontRef} className="absolute left-0 top-0 z-20" style={{ imageRendering: "pixelated" }} />
    </div>
  );
}
