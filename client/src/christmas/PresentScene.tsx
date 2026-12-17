import { useEffect, useRef } from "react";
import { BAD, BLUE, BROWN, CREAM, gameAsset, STONE } from "@/game/theme";
import { drawBody, drawBow, drawLid, drawLights, drawPresent, drawTree, presentSize, type Ctx } from "./art";
import { LAND_MS, REPS, type Opening, type OpeningEvent } from "./opening";

export const spriteUrl = (pose: "handover" | "stance" | "victory") => `/christmas/levi_${pose}.png?v=1`;
const SPRITE_UP = 14;
/** Where the present sits in the handover sprite: centre and bottom, from the sprite's top-left. */
const HAND = { x: 19, y: 47, w: 24 };
const BOX_W = 92;
/** The lid leaves this far into the burst. */
const BLOW_AT = 420;

type Bit = { x: number; y: number; vx: number; vy: number; w: number; h: number; colour: string; spin: number; drag: number; back?: boolean };

const clamp = (u: number) => Math.max(0, Math.min(1, u));

function load(src: string) {
  const img = new Image();
  img.src = src;
  return img;
}

/**
 * The gym, Levi and the present, on one small canvas scaled up in whole pixels. The Opening decides
 * what's happening; this only draws it and reports timed events back.
 */
export default function PresentScene({ opening, calm, onEvent }: { opening: Opening; calm: boolean; onEvent: (e: OpeningEvent) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  /** The burst's confetti has its own canvas, so it falls in front of the app. Later bits drift behind it. */
  const frontRef = useRef<HTMLCanvasElement>(null);
  const report = useRef(onEvent);
  report.current = onEvent;

  useEffect(() => {
    const cv = ref.current!;
    const c = cv.getContext("2d")! as Ctx;
    const front = frontRef.current!;
    const fc = front.getContext("2d")! as Ctx;
    const bg = load(gameAsset("gym_bg_plain.png"));
    const sprites = { handover: load(spriteUrl("handover")), stance: load(spriteUrl("stance")), victory: load(spriteUrl("victory")) };
    // The box is drawn here first, then leaned over row by row so its edges stay on the pixel grid.
    const box = document.createElement("canvas");
    box.width = BOX_W + 60;
    box.height = 150;
    const bc = box.getContext("2d")! as Ctx;

    let W = 200;
    let H = 420;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const vw = cv.parentElement!.clientWidth * dpr;
      const vh = cv.parentElement!.clientHeight * dpr;
      // The background is 480 tall: pick the smallest whole scale that covers the height with it.
      let k = Math.max(1, Math.ceil(vh / 480));
      if (vh / k < 360) k = vh / 400;
      W = Math.ceil(vw / k);
      H = Math.ceil(vh / k);
      for (const el of [cv, front]) {
        el.width = W;
        el.height = H;
        el.style.width = `${(W * k) / dpr}px`;
        el.style.height = `${(H * k) / dpr}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv.parentElement!);

    let bits: Bit[] = [];
    let phase = opening.phase;
    let reps = opening.reps;
    let blown = false;
    let shake = 0;
    const floorY = () => Math.round(H * 0.645);
    const boxBottom = () => Math.round(H * 0.85);

    const spray = (n: number, x: number, y: number, power: number, colours: string[], spread = 1, big = 2) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * spread;
        const v = power * (0.35 + Math.random() * 0.85);
        bits.push({
          x: x + (Math.random() - 0.5) * 40, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          w: big + Math.floor(Math.random() * 3), h: big + Math.floor(Math.random() * 2),
          colour: colours[Math.floor(Math.random() * colours.length)], spin: Math.random() * 6, drag: 0.975 + Math.random() * 0.015,
        });
      }
    };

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
      // Warm pool of light where Levi stands, darker towards the edges.
      const g = c.createRadialGradient(W / 2, H * 0.5, 20, W / 2, H * 0.5, Math.max(W * 0.75, H * 0.55));
      g.addColorStop(0, "rgba(255,214,150,0.16)");
      g.addColorStop(0.45, "rgba(42,31,21,0.12)");
      g.addColorStop(1, "rgba(12,8,5,0.78)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    };

    const shadow = (x: number, y: number, rx: number) => {
      c.save();
      c.globalAlpha = 0.45;
      c.fillStyle = "#0A0603";
      for (let j = -4; j <= 4; j++) {
        const hw = Math.round(rx * Math.sqrt(1 - (j * j) / 20));
        c.fillRect(x - hw, y + j, hw * 2, 1);
      }
      c.restore();
    };

    const drawLevi = (pose: keyof typeof sprites, dy = 0) => {
      const img = sprites[pose];
      if (!img.naturalWidth) return { x: 0, y: 0 };
      const x = Math.round(W / 2 - img.naturalWidth / 2 + (pose === "handover" ? 4 : 0));
      const y = floorY() - img.naturalHeight + dy;
      shadow(Math.round(W / 2), floorY() - 4, 46);
      c.drawImage(img, x, y);
      return { x, y };
    };

    /** The big box on the floor, leaning `lean` px at the top, with the lid lifted `lift` px. */
    const drawBox = (o: { lean: number; lift: number; bow: number | null; squash: number; lid: boolean; open: boolean; glow: number }) => {
      const s = presentSize(BOX_W);
      bc.clearRect(0, 0, box.width, box.height);
      const bx = 30;
      const by = box.height - s.body - 1;
      drawBody(bc, bx, by, BOX_W, o.open);
      if (o.glow > 0 && !o.open) {
        bc.fillStyle = `rgba(255,243,208,${o.glow})`;
        bc.fillRect(bx, by - o.lift, BOX_W, o.lift + 1);
      }
      if (o.lid) {
        const ly = by - s.lid - o.lift;
        drawLid(bc, bx - s.over, ly, BOX_W);
        if (o.bow !== null) drawBow(bc, bx + BOX_W / 2, ly, BOX_W, o.bow);
      }
      const bottom = boxBottom();
      shadow(Math.round(W / 2), bottom, Math.round(BOX_W * 0.6));
      const squashed = Math.round(box.height * (1 - o.squash));
      for (let j = 0; j < squashed; j++) {
        const src = Math.min(box.height - 1, Math.round((j / squashed) * box.height));
        const up = (box.height - src) / 90;
        c.drawImage(box, 0, src, box.width, 1, Math.round(W / 2 - box.width / 2 + o.lean * up), bottom - squashed + j + 1, box.width, 1);
      }
    };

    const beams = (strength: number, t: number) => {
      const y = boxBottom() - presentSize(BOX_W).body;
      c.save();
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + ((i - 4) / 4) * 0.95 + Math.sin(t / 900 + i) * 0.05;
        const len = H * 1.1;
        c.fillStyle = `rgba(255,232,178,${(i % 2 ? 0.1 : 0.17) * strength})`;
        c.beginPath();
        c.moveTo(W / 2 - 14, y);
        c.lineTo(W / 2 + Math.cos(a - 0.07) * len, y + Math.sin(a - 0.07) * len);
        c.lineTo(W / 2 + Math.cos(a + 0.07) * len, y + Math.sin(a + 0.07) * len);
        c.lineTo(W / 2 + 14, y);
        c.fill();
      }
      c.restore();
    };

    const CONFETTI = [CREAM, CREAM, BLUE, STONE, BAD, "#FFE9B0"];
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // Cap the step so coming back to the tab doesn't jump the story ahead.
      const dt = Math.min(50, now - last);
      last = now;
      const timed = opening.tick(dt);
      if (timed) report.current(timed);

      // React to taps since the last frame.
      if (opening.phase !== phase || opening.reps !== reps) {
        if (opening.phase === "held") { bits = []; blown = false; }
        if (opening.phase === "ready" && phase === "landing" && !calm) { spray(14, W / 2, boxBottom(), 1.6, ["#6B5642", "#8A7060"], 1.1); shake = 5; }
        if (opening.reps > reps && !calm) {
          shake = 2 + opening.reps * 2;
          spray(6 + opening.reps * 6, W / 2, boxBottom() - 78, 2 + opening.reps * 0.5, [BROWN, "#7A6049", CREAM, "#FFE9B0"], 1);
        }
        phase = opening.phase;
        reps = opening.reps;
      }
      const { t } = opening;

      c.save();
      c.imageSmoothingEnabled = false;
      if (shake > 0.3) {
        c.translate(Math.round((Math.random() - 0.5) * shake), Math.round((Math.random() - 0.5) * shake));
        shake *= 0.86 ** (dt / 16);
      }
      drawBg();
      drawLights(c, W, Math.round(H * 0.035), calm ? 0 : now);
      drawTree(c, Math.round(W / 2 - Math.min(W * 0.4, 150)), floorY() - 14, Math.round(H * 0.36), calm ? 0 : now);

      const bob = calm ? 0 : Math.floor(now / 550) % 2;
      if (phase === "held") {
        drawLevi("handover", bob);
      } else if (phase === "landing") {
        const { y } = drawLevi("stance");
        const u = clamp(t / LAND_MS);
        const x0 = W / 2 - 39 + HAND.x;
        const y0 = y + SPRITE_UP - 14 + HAND.y;
        const w = Math.round(HAND.w + (BOX_W - HAND.w) * u ** 1.6);
        const hop = Math.sin(u * Math.PI) * 60;
        drawPresent(c, Math.round(x0 + (W / 2 - x0) * u), Math.round(y0 + (boxBottom() - y0) * u * u - hop), w);
      } else if (phase === "ready") {
        drawLevi("stance", bob);
        // A quick, decaying rattle after each tap; a small nudge every couple of seconds while it waits.
        const s = opening.sinceTap;
        const hit = reps > 0 && s < 650 ? Math.sin(s / 24) * (5 + reps * 5) * (1 - s / 650) : 0;
        const idle = now % 2100 < 260 ? Math.sin(now / 22) * (2 + reps * 1.5) : 0;
        const landing = reps === 0 && t < 260 ? 0.14 * (1 - t / 260) : 0;
        drawBox({
          lean: calm ? 0 : hit || idle,
          lift: reps >= REPS - 1 ? 5 + (calm ? 0 : Math.round(Math.sin(now / 180))) : 0,
          bow: reps === 0 ? 0 : reps === 1 ? 1 : null,
          squash: calm ? 0 : landing,
          lid: true, open: false, glow: reps >= REPS - 1 ? 0.9 : 0,
        });
        if (reps >= REPS - 1) beams(0.35 + Math.sin(now / 160) * 0.1, now);
      } else {
        // Bursting, then open.
        const b = phase === "open" ? 10_000 + t : t;
        if (b < BLOW_AT && !calm) {
          const u = b / BLOW_AT;
          drawLevi("stance");
          drawBox({ lean: Math.sin(b / 13) * 5 * u, lift: 5, bow: null, squash: 0.26 * u, lid: true, open: false, glow: 1 });
          beams(0.4 + u * 0.5, now);
          shake = Math.max(shake, 5 * u);
        } else {
          if (!blown) {
            blown = true;
            if (!calm) {
              shake = 12;
              spray(Math.min(420, 200 + Math.round(W / 3)), W / 2, boxBottom() - 60, 10, CONFETTI, W > 400 ? 0.9 : 0.55, 3);
            }
          }
          if (phase !== "open") drawLevi("victory", b % 300 < 150 ? -6 : 0);
          beams(phase === "open" ? 0.5 : 1, now);
          drawBox({ lean: 0, lift: 0, bow: null, squash: 0, lid: false, open: true, glow: 1 });
          // The lid, spinning off the top of the screen.
          const f = (b - BLOW_AT) / 1000;
          if (f < 1.2 && !calm) {
            const s = presentSize(BOX_W);
            c.save();
            c.translate(Math.round(W / 2 + f * 90), Math.round(boxBottom() - s.body - 8 - f * 760 + f * f * 330));
            c.rotate(f * 7);
            drawLid(c, -BOX_W / 2 - s.over, -s.lid / 2, BOX_W);
            c.restore();
          }
          if (phase === "open" && !calm && bits.length < 34 && Math.random() < 0.3) {
            bits.push({ x: Math.random() * W, y: -4, vx: 0, vy: 0.4, w: 2, h: 3, colour: CONFETTI[Math.floor(Math.random() * CONFETTI.length)], spin: Math.random() * 6, drag: 0.97, back: true });
          }
        }
      }

      const step = dt / 16;
      fc.clearRect(0, 0, W, H);
      bits = bits.filter((p) => p.y < H + 8);
      for (const p of bits) {
        p.vy = p.vy * p.drag ** step + 0.07 * step;
        p.vx *= p.drag ** step;
        if (p.vy > 1.1 && p.drag > 0.96) p.vy = 1.1 + (p.vy - 1.1) * 0.9;
        p.x += (p.vx + Math.sin(now / 300 + p.spin) * 0.25) * step;
        p.y += p.vy * step;
        // Paper turning over: it narrows and widens as it falls.
        const w = Math.max(1, Math.round(p.w * Math.abs(Math.sin(now / 140 + p.spin))));
        const on = p.back ? c : fc;
        on.fillStyle = p.colour;
        on.fillRect(Math.round(p.x), Math.round(p.y), w, p.h);
      }
      if (phase === "bursting" && !calm && t > BLOW_AT && t < BLOW_AT + 260) {
        c.fillStyle = `rgba(255,248,226,${0.9 * (1 - (t - BLOW_AT) / 260)})`;
        c.fillRect(-20, -20, W + 40, H + 40);
      }
      c.restore();
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [opening, calm]);

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
      <canvas ref={ref} style={{ display: "block", imageRendering: "pixelated" }} />
      <canvas ref={frontRef} className="absolute left-0 top-0 z-20" style={{ imageRendering: "pixelated" }} />
    </div>
  );
}
