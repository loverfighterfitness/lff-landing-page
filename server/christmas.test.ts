import { describe, expect, it } from "vitest";
import { BLOW_AT, BURST_MS, HUSH_AT, LAND_MS, Opening, REPS } from "@/christmas/opening";
import { cleanName, giftLink, giftTitle, readGift, shareText } from "@/christmas/gift";
import { platformOf } from "@/christmas/device";
import { matrix, project } from "@/christmas/box3d";
import { Spring } from "@/christmas/physics";
import { chargePattern } from "@/christmas/sound";

describe("opening the present", () => {
  const landed = () => {
    const o = new Opening();
    o.tap();
    o.tick(LAND_MS);
    return o;
  };

  it("is handed over on the first tap, then waits on the floor", () => {
    const o = new Opening();
    expect(o.phase).toBe("held");
    expect(o.tap()).toBe("taken");
    expect(o.phase).toBe("landing");
    expect(o.tick(LAND_MS - 1)).toBeNull();
    expect(o.tick(1)).toBe("landed");
    expect(o.phase).toBe("ready");
  });

  it("ignores taps while it is in the air", () => {
    const o = new Opening();
    o.tap();
    expect(o.tap()).toBeNull();
    expect(o.reps).toBe(0);
  });

  it("bursts on the last rep and opens once", () => {
    const o = landed();
    for (let i = 1; i < REPS; i++) expect(o.tap()).toBe("rep");
    expect(o.tap()).toBe("burst");
    expect(o.tap()).toBeNull();
    expect(o.tick(BLOW_AT - 1)).toBeNull();
    expect(o.tick(1)).toBe("blown");
    expect(o.tick(BURST_MS - BLOW_AT)).toBe("opened");
    expect(o.tick(1000)).toBeNull();
    expect(o.phase).toBe("open");
  });

  it("skips straight to open from anywhere, once", () => {
    const o = new Opening();
    expect(o.skip()).toBe("opened");
    expect(o.skip()).toBeNull();
  });

  it("starts again after a replay", () => {
    const o = landed();
    o.skip();
    o.reset();
    expect([o.phase, o.reps]).toEqual(["held", 0]);
  });
});

describe("how it moves and feels", () => {
  it("has a spring that settles where it should, even after a long frame", () => {
    const s = new Spring(0, 1, 190, 9);
    s.v = 20;
    for (let i = 0; i < 120; i++) s.step(i % 10 ? 16 : 50);
    expect(s.x).toBeCloseTo(1, 2);
  });

  it("turns the box without stretching it", () => {
    for (const yaw of [0, 0.7, 2.4, 5]) {
      const p = project(matrix({ yaw, pitch: 1.1, roll: 0.4 }), [3, 4, 12]);
      expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(13, 6);
    }
  });

  it("stops vibrating before the silence", () => {
    const p = chargePattern();
    expect(p.length).toBeGreaterThan(10);
    expect(p.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(HUSH_AT);
  });
});

describe("sending one to a friend", () => {
  it("round-trips names through the link, kept in the # part so no server or ad pixel sees them", () => {
    const link = giftLink("https://x.test", { to: "Kim", from: "Ruby & Zoë" });
    const url = new URL(link);
    expect(url.pathname).toBe("/christmas");
    expect(url.search).toBe("");
    expect(readGift(url.hash)).toEqual({ to: "Kim", from: "Ruby Zoë" });
  });

  it("cleans names: no markup, no links, short", () => {
    expect(cleanName("  <b>Kim</b> ")).toBe("bKimb");
    expect(cleanName("https://evil.test/x")).toBe("httpseviltestx");
    expect(cleanName("A".repeat(50))).toHaveLength(16);
    expect(cleanName("Mary-Jane O'Neil")).toBe("Mary-Jane O'Neil");
  });

  it("survives a broken or empty link", () => {
    expect(readGift("")).toEqual({ to: "", from: "" });
    expect(readGift("#to=%E0%A4%A")).toBeTruthy();
  });

  it("words the title for whoever is known", () => {
    expect(giftTitle({ to: "", from: "" })).toBe("Levi got you something");
    expect(giftTitle({ to: "Kim", from: "Ruby" })).toBe("Kim, Ruby got you something");
    expect(giftTitle({ to: "", from: "Ruby" })).toBe("Ruby got you something");
    expect(giftTitle({ to: "Kim", from: "" })).toBe("Kim, Levi got you something");
  });

  it("words the message", () => {
    expect(shareText({ to: "Kim", from: "Ruby" })).toBe("Kim, I got you something. Open it:");
    expect(shareText({ to: "", from: "" })).toBe("I got you something. Open it:");
  });
});

describe("which ending to show", () => {
  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Instagram 400.0", 5, "ios"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", 5, "ios"], // iPad
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", 0, "desktop"],
    ["Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/140 Mobile", 5, "android"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140", 10, "desktop"],
  ])("%s (%i touch points) is %s", (ua, touch, want) => {
    expect(platformOf(ua, touch)).toBe(want);
  });
});
