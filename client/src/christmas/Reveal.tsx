import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { track } from "@/lib/analytics";
import { ArcadeTitle, BLUE, BROWN, CREAM, INK, PIXEL_FONT, PixelButton } from "@/game/screens/ui";
import { APP_STORE_URL, platformOf, type Platform } from "./device";
import { cleanName, giftLink, shareText, type Gift } from "./gift";
import { spriteUrl } from "./PresentScene";

const inputStyle = { backgroundColor: CREAM, color: INK, border: `3px solid ${INK}`, fontSize: 16 } as const;
const inputClass = "w-full px-3 font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#A9D4F5]";

/** What was in the box: the app, with the program already in it. */
export default function Reveal({ gift, onReplay }: { gift: Gift; onReplay: () => void }) {
  const [platform] = useState<Platform>(() => platformOf(navigator.userAgent, navigator.maxTouchPoints));
  const [sending, setSending] = useState(false);
  const title = useRef<HTMLDivElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  return (
    <div className="absolute inset-0 z-10 overflow-y-auto">
      <div className="xmas-anim fixed inset-0" style={{ background: "linear-gradient(rgba(18,12,7,0.58), rgba(18,12,7,0.8) 45%, rgba(18,12,7,0.93))", animation: "xmas-dim 0.6s ease-out both" }} />
      <div className="relative min-h-full w-full max-w-[940px] mx-auto px-5 py-5 grid content-center gap-x-14 gap-y-4 md:grid-cols-2 md:items-center">
        {/* The gift, rising out of the box. */}
        <div className="relative flex items-end justify-center md:order-2" style={{ perspective: 1100 }}>
          <div aria-hidden="true" className="xmas-anim absolute inset-[-12%]" style={{ background: "radial-gradient(closest-side, rgba(255,226,160,0.5), rgba(255,226,160,0.16) 55%, transparent)", animation: "xmas-glow 3.4s ease-in-out infinite" }} />
          <img
            src={spriteUrl("victory")}
            alt="Pixel art Levi in a Santa hat with a fist in the air"
            className="xmas-anim relative z-10"
            style={{ height: "clamp(150px, 33dvh, 380px)", width: "auto", imageRendering: "pixelated", marginRight: "clamp(-26px, -3dvh, -14px)", transformOrigin: "50% 100%", animation: "xmas-land 0.6s cubic-bezier(0.5,0,0.8,1) 0.25s both" }}
          />
          <div className="xmas-anim" style={{ animation: "xmas-rise 1.15s cubic-bezier(0.25,0.7,0.35,1) both" }}>
          <div
            className="xmas-anim relative overflow-hidden"
            style={{ height: "clamp(190px, 40dvh, 500px)", aspectRatio: "414 / 760", borderRadius: 26, border: `5px solid ${INK}`, boxShadow: `0 0 0 2px ${BROWN}, 0 0 60px rgba(255,232,178,0.35)`, animation: "xmas-float 4.5s ease-in-out 1.2s infinite" }}
          >
            <img src="/app-screens/today.png" alt="The LFF Coaching app, open on The Hypertrophy Meta: Upper 1, with its exercises and a Start button" className="w-full block" />
            <div aria-hidden="true" className="xmas-anim absolute inset-y-0 left-0 w-2/5" style={{ transform: "translateX(-160%)", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)", animation: "xmas-shine 0.9s ease-in-out 1s both" }} />
          </div>
          </div>
        </div>

        <div className="xmas-anim flex flex-col items-center md:items-start gap-4 text-center md:text-left" style={{ animation: "xmas-in 0.5s ease-out 0.7s both" }}>
          <div ref={title} tabIndex={-1} className="outline-none w-full">
            <ArcadeTitle size={16} style={{ fontFamily: PIXEL_FONT, lineHeight: 1.6, textAlign: "inherit" }}>
              MERRY CHRISTMAS{gift.to ? `, ${gift.to.toUpperCase()}` : ""}
            </ArcadeTitle>
          </div>
          <div className="max-w-sm">
            <p className="text-[21px] leading-snug font-semibold text-balance">The program I sell for $60. Yours free, in the app.</p>
            <p className="text-[15px] leading-relaxed mt-2 text-balance" style={{ color: "rgba(234,230,210,0.82)" }}>
              The Hypertrophy Meta: four sessions, every exercise picked for you, and the weight to beat waiting on each set.
            </p>
          </div>

          <div className="w-full max-w-sm flex flex-col gap-3">
            {platform === "ios" && <AppButton />}
            {platform === "desktop" && <ScanMe />}
            {platform === "android" && <AndroidList />}
            {sending ? (
              <SendOne from={gift.to} onClose={() => setSending(false)} />
            ) : (
              <PixelButton variant="ghost" onClick={() => setSending(true)}>SEND ONE TO A FRIEND</PixelButton>
            )}
            <button type="button" onClick={onReplay} className="text-[14px] underline underline-offset-4 self-center md:self-start px-3" style={{ minHeight: 44, color: "rgba(234,230,210,0.82)" }}>
              Open it again
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A real link, not a JS redirect: Instagram's in-app browser blocks those. */
function AppButton() {
  return (
    <a
      href={APP_STORE_URL}
      onClick={() => track("xmas_app_tapped")}
      className="block w-full text-center px-4 py-4 active:translate-y-0.5"
      style={{ fontFamily: PIXEL_FONT, fontSize: 14, backgroundColor: CREAM, color: INK, border: `3px solid ${INK}`, boxShadow: `4px 4px 0 ${BLUE}` }}
    >
      GET THE APP
      <span className="block mt-2 font-sans font-medium text-[13px]" style={{ fontFamily: "Outfit, system-ui, sans-serif" }}>Free on the App Store</span>
    </a>
  );
}

function ScanMe() {
  return (
    <div className="flex items-center gap-4 text-left">
      <img src="/christmas/app-qr.svg" alt="QR code for LFF Coaching on the App Store" width={132} height={132} style={{ border: `3px solid ${INK}`, boxShadow: `4px 4px 0 ${BLUE}` }} />
      <p className="text-[15px] leading-relaxed">
        Scan it with your iPhone camera.
        <br />
        <a href={APP_STORE_URL} onClick={() => track("xmas_app_tapped")} className="underline underline-offset-4">Or see it on the App Store</a>
      </p>
    </div>
  );
}

function AndroidList() {
  const [email, setEmail] = useState("");
  const join = trpc.leads.joinAndroidList.useMutation({ onSuccess: () => track("xmas_android_joined") });
  if (join.isSuccess) {
    return <p role="status" className="text-[16px] font-medium py-3">Done. I'll email you when it's on Android.</p>;
  }
  return (
    <form
      className="flex flex-col gap-2 text-left"
      onSubmit={(e) => {
        e.preventDefault();
        if (!join.isPending) join.mutate({ email });
      }}
    >
      <label htmlFor="xmas-email" className="text-[15px] leading-relaxed">
        It's only on iPhone for now. Leave your email and I'll send you one message when it's on Android.
      </label>
      <input id="xmas-email" type="email" required maxLength={254} autoComplete="email" inputMode="email" placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} style={{ ...inputStyle, height: 48 }} />
      {join.isError && (
        <p role="alert" className="text-[14px]" style={{ color: "#F2B8A8" }}>
          {join.error.data?.code === "TOO_MANY_REQUESTS"
            ? join.error.message
            : join.error.data?.code === "BAD_REQUEST"
              ? "That email doesn't look right. Check it and try again."
              : "That didn't save. Try again in a minute."}
        </p>
      )}
      <PixelButton type="submit" variant="gold" disabled={join.isPending}>{join.isPending ? "SAVING..." : "LET ME KNOW"}</PixelButton>
    </form>
  );
}

/** Two first names in, a personal link out. */
function SendOne({ from: initialFrom, onClose }: { from: string; onClose: () => void }) {
  const [to, setTo] = useState("");
  const [from, setFrom] = useState(initialFrom);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);

  const send = async () => {
    const gift = { to, from };
    const url = giftLink(window.location.origin, gift);
    const text = shareText(gift);
    setLink(url);
    setCopied(false);
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        track("xmas_sent:share");
        return;
      } catch (err) {
        // Closing the share sheet is a choice, not a failure.
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      track("xmas_sent:copy");
    } catch {
      /* clipboard blocked: the link is on screen to copy by hand */
    }
  };

  const name = cleanName(to);
  return (
    <form
      className="w-full p-4 flex flex-col gap-3 text-left"
      style={{ backgroundColor: "rgba(42,31,21,0.95)", border: `3px solid ${CREAM}` }}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <label className="text-[14px] font-medium flex flex-col gap-1">
        Who's it for?
        <input ref={first} required maxLength={16} autoComplete="off" placeholder="Their first name" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} style={{ ...inputStyle, height: 46 }} />
      </label>
      <label className="text-[14px] font-medium flex flex-col gap-1">
        Who's it from?
        <input required maxLength={16} autoComplete="given-name" placeholder="Your first name" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} style={{ ...inputStyle, height: 46 }} />
      </label>
      <PixelButton type="submit" variant="gold">SEND IT</PixelButton>
      {link && (
        <div role="status" className="text-[14px] leading-relaxed">
          {copied ? `Copied. Paste it to ${name || "them"}.` : "Or copy the link yourself:"}
          <input readOnly aria-label="Link to the present" value={link} onFocus={(e) => e.currentTarget.select()} className={`${inputClass} mt-1`} style={{ ...inputStyle, height: 42, fontSize: 13 }} />
        </div>
      )}
      <button type="button" onClick={onClose} className="text-[14px] underline underline-offset-4 self-center px-3" style={{ minHeight: 40 }}>Close</button>
    </form>
  );
}
