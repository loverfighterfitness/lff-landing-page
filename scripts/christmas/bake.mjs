/**
 * Bakes the Christmas sprites: Levi's game poses with a Santa hat on, and a small present over the
 * scratchie in the handover pose. Run after changing art.ts or the game sprites:
 *   node scripts/christmas/bake.mjs   (needs Google Chrome and puppeteer-core)
 */
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(process.env.PUPPETEER_FROM ?? import.meta.url);
const puppeteer = require("puppeteer-core");

const root = path.resolve(import.meta.dirname, "../..");
const out = await build({
  entryPoints: [path.join(root, "client/src/christmas/art.ts")],
  bundle: true, write: false, format: "iife", globalName: "art",
  alias: { "@": path.join(root, "client/src") },
});
// pose: hat top-left in sprite pixels (negative y grows the canvas), and where the present goes.
const POSES = {
  handover: { hat: [27, -7], present: { cx: 13, bottom: 33, w: 24 } },
  stance: { hat: [34, -7] },
  flex: { hat: [35, -7] },
  victory: { hat: [36, 12] },
};
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage();
await page.addScriptTag({ content: out.outputFiles[0].text });
for (const [pose, spec] of Object.entries(POSES)) {
  const src = "data:image/png;base64," + readFileSync(path.join(root, `client/public/game/sprites/levi_${pose}.png`)).toString("base64");
  const url = await page.evaluate(async (src, spec) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const up = 14, side = 6;
    const c = document.createElement("canvas");
    c.width = img.width + side * 2;
    c.height = img.height + up;
    const x = c.getContext("2d");
    x.drawImage(img, side, up);
    art.drawHat(x, side + spec.hat[0], up + spec.hat[1]);
    if (spec.present) art.drawPresent(x, side + spec.present.cx, up + spec.present.bottom, spec.present.w);
    return c.toDataURL("image/png");
  }, src, spec);
  writeFileSync(path.join(root, `client/public/christmas/levi_${pose}.png`), Buffer.from(url.split(",")[1], "base64"));
}
await browser.close();
