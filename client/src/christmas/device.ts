export type Platform = "ios" | "android" | "desktop";

/** iPads say they're a Mac, but Macs have no touch screen. */
export function platformOf(ua: string, touchPoints: number): Platform {
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return "ios";
  return "desktop";
}

/** Works in every country's store. */
export const APP_STORE_URL = "https://apps.apple.com/app/id6829430402";
