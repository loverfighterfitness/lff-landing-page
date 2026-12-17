/**
 * "Send one to a friend": the two first names travel in the link's # part
 * (/christmas#to=Kim&from=Ruby). Browsers never send that part to a server, and captureGift()
 * takes it out of the address bar before analytics or the Meta Pixel read the URL.
 */
export type Gift = { to: string; from: string };

const KEY = "lff-xmas-gift";
const MAX = 16;

// Built from a string: the project's TypeScript target rejects the /u flag on a literal.
const NOT_NAME = new RegExp("[^\\p{L}\\p{M} '’-]", "gu");

/** Letters, spaces, hyphens and apostrophes only. */
export function cleanName(raw: string): string {
  return raw
    .replace(NOT_NAME, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX)
    .trim();
}

export function readGift(hash: string): Gift {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return { to: cleanName(params.get("to") ?? ""), from: cleanName(params.get("from") ?? "") };
}

export function giftLink(origin: string, gift: Gift): string {
  const params = new URLSearchParams();
  const to = cleanName(gift.to);
  const from = cleanName(gift.from);
  if (to) params.set("to", to);
  if (from) params.set("from", from);
  const hash = params.toString().replace(/\+/g, "%20");
  return `${origin}/christmas${hash ? `#${hash}` : ""}`;
}

export function giftTitle({ to, from }: Gift): string {
  const line = `${from || "Levi"} got you something`;
  return to ? `${to}, ${line}` : line;
}

export function shareText({ to }: Gift): string {
  const name = cleanName(to);
  return `${name ? `${name}, ` : ""}I got you something. Open it:`;
}

/** Call before analytics starts: remembers the names for this tab and cleans the address bar. */
export function captureGift() {
  if (typeof window === "undefined" || window.location.pathname.replace(/\/+$/, "") !== "/christmas") return;
  if (!/[#&](to|from)=/.test(window.location.hash)) return;
  const gift = readGift(window.location.hash);
  current = gift;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(gift));
  } catch {
    /* storage blocked: kept in memory */
  }
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

let current: Gift | null = null;

export function currentGift(): Gift {
  if (current) return current;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (saved) return { to: cleanName(String(saved.to ?? "")), from: cleanName(String(saved.from ?? "")) };
  } catch {
    /* storage blocked */
  }
  return { to: "", from: "" };
}
