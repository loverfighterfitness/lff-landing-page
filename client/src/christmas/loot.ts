import { BAD, BLUE, BROWN, CREAM, INK, STONE, TAUPE } from "@/game/theme";
import type { Ctx } from "./art";

/** Little things that fly out of the crate and land on the gym floor. */
const ART: Record<string, string[]> = {
  plate: [
    "....kkkkk....", "..kkbbbbbkk..", ".kbbbbbbbbbk.", ".kbbcccccbbk.", "kbbcbbbbbcbbk", "kbbcbkkkbcbbk", "kbbcbkskbcbbk",
    "kbbcbkkkbcbbk", "kbbcbbbbbcbbk", ".kbbcccccbbk.", ".kbbbbbbbbbk.", "..kkbbbbbkk..", "....kkkkk....",
  ],
  dumbbell: ["kkkk......kkkk", "kttk......kttk", "kttkkkkkkkkttk", "kttsssssssottk", "kttkkkkkkkkttk", "kttk......kttk", "kkkk......kkkk"],
  cane: ["..kkkkk..", ".kccrrck.", "kcckkkrck", "krk...kck", "kkk...krk", "......kck", "......kck", "......krk", "......kck", "......kck", "......krk", "......kck", "......kkk"],
  star: [".....k.....", "....kyk....", "....kyk....", "kkkkyyykkkk", "kyyyyyyyyyk", ".kyyyyyyyk.", "..kyyyyyk..", "..kyyyyyk..", ".kyyykyyyk.", ".kyyk.kyyk.", ".kkk...kkk."],
  bauble: ["...kkk...", "...ksk...", ".kkkkkkk.", "kwwbbbbbk", "kwbbbbbbk", "kccccccck", "kbbbbbbbk", "kbbbbbbbk", ".kkkkkkk."].map((r) => r.replace(/b/g, "u")),
  sock: ["kkkkkkk..", "kcccccck.", "kbbbbbbk.", "kcccccck.", "kcccccck.", "kcccccckk", "kccccccck", ".kccccccck", "..kcccccck", "...kkkkkk."],
};
const KEY: Record<string, string> = { k: INK, b: BROWN, c: CREAM, s: STONE, o: STONE, t: TAUPE, r: BAD, y: "#FFE08A", u: BLUE, w: "#FFFFFF" };
export const LOOT = Object.keys(ART);

const cache = new Map<string, HTMLCanvasElement>();
export function lootArt(kind: string): HTMLCanvasElement {
  const hit = cache.get(kind);
  if (hit) return hit;
  const rows = ART[kind];
  const t = document.createElement("canvas");
  t.width = Math.max(...rows.map((r) => r.length));
  t.height = rows.length;
  const c = t.getContext("2d")! as Ctx;
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      if (!KEY[r[x]]) continue;
      c.fillStyle = KEY[r[x]];
      c.fillRect(x, y, 1, 1);
    }
  });
  cache.set(kind, t);
  return t;
}
