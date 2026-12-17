/**
 * /christmas: an animated present that opens to the free LFF app.
 * Shared by link (Instagram, DMs). Friends can send each other one: see christmas/gift.ts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isMuted, setMuted } from "@/game/audio";
import { ArcadeTitle, CREAM, INK, PIXEL_FONT } from "@/game/screens/ui";
import { currentGift, giftTitle } from "@/christmas/gift";
import { Opening, promptFor, type OpeningEvent } from "@/christmas/opening";
import PresentScene from "@/christmas/PresentScene";
import Reveal from "@/christmas/Reveal";
import { hush, playFor, unlock, warm } from "@/christmas/sound";
import { platformOf } from "@/christmas/device";
import { track } from "@/lib/analytics";

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap";

const KEYFRAMES = `
@keyframes xmas-prompt { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-4px) } }
@keyframes xmas-pop { 0% { transform: scale(1.7) } 45% { transform: scale(0.94) } 100% { transform: none } }
@keyframes xmas-rise { 0% { transform: translateY(48vh) scale(0.12) rotateY(-560deg) rotateZ(-14deg); opacity: 0 } 12% { opacity: 1 } 52% { transform: translateY(-26px) scale(1.07) rotateY(22deg) rotateZ(3deg) } 72% { transform: translateY(7px) scale(0.985) rotateY(-9deg) rotateZ(-1deg) } 88% { transform: translateY(-2px) scale(1.004) rotateY(3deg) } 100% { transform: none; opacity: 1 } }
@keyframes xmas-land { 0% { transform: translateY(-70vh) } 55% { transform: none } 66% { transform: scale(1.12, 0.84) } 80% { transform: scale(0.96, 1.05) } 100% { transform: none } }
@keyframes xmas-shine { from { transform: translateX(-160%) skewX(-18deg) } to { transform: translateX(320%) skewX(-18deg) } }
@keyframes xmas-float { 0%, 100% { transform: translateY(0) rotateY(-3deg) } 50% { transform: translateY(-6px) rotateY(3deg) } }
@keyframes xmas-glow { 0%, 100% { opacity: 0.55; transform: scale(1) } 50% { opacity: 0.85; transform: scale(1.06) } }
@keyframes xmas-dim { from { opacity: 0 } to { opacity: 1 } }
@keyframes xmas-in { from { transform: translateY(14px); opacity: 0 } to { transform: none; opacity: 1 } }
@media (prefers-reduced-motion: reduce) { .xmas-anim { animation: none !important } }
`;

const calmNow = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function Christmas() {
  const opening = useMemo(() => new Opening(), []);
  const gift = useMemo(currentGift, []);
  const [calm] = useState(calmNow);
  const [step, setStep] = useState({ phase: opening.phase, reps: 0 });
  const [muted, setMutedState] = useState(isMuted);
  const opened = useRef(false);
  /** Where the last tap landed, -1 left to 1 right. The box kicks away from it. */
  const aim = useRef(0);
  const [iphone] = useState(() => platformOf(navigator.userAgent, navigator.maxTouchPoints) === "ios");

  useEffect(() => {
    document.title = `${giftTitle(gift)} | Lover Fighter Fitness`;
    document.documentElement.style.backgroundColor = "#120C07";
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONT_HREF;
    document.head.appendChild(link);
    // Unlisted: reachable by link only, kept out of search results.
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    if (gift.to || gift.from) track("xmas_friend_arrived");
    warm();
    return () => {
      hush();
      link.remove();
      robots.remove();
      document.documentElement.style.backgroundColor = "";
    };
  }, [gift]);

  const handle = useCallback((event: OpeningEvent | null) => {
    if (!event) return;
    playFor(event, opening.reps);
    setStep({ phase: opening.phase, reps: opening.reps });
    if (event === "opened" && !opened.current) {
      opened.current = true;
      track("xmas_opened");
    }
  }, [opening]);

  const tapAt = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    aim.current = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
    handle(opening.tap());
  };
  const prompt = promptFor(step.phase, step.reps);
  const isOpen = step.phase === "open";

  return (
    <main className="relative w-full overflow-hidden" style={{ height: "100dvh", backgroundColor: "#120C07", color: CREAM }}>
      <style>{KEYFRAMES}</style>
      <PresentScene opening={opening} calm={calm} onEvent={handle} aim={aim} />

      {!isOpen && (
        <>
          <button
            type="button"
            data-track="Christmas present tapped"
            aria-label={prompt || "Opening"}
            // Pointer down, so the present reacts the instant it's touched. Keyboards still click.
            onPointerDown={tapAt}
            onPointerUp={unlock}
            onClick={(e) => { if (e.detail === 0) { aim.current = 0; handle(opening.tap()); } }}
            className="absolute inset-0 w-full h-full focus:outline-none"
            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
          />
          {/* iPhones won't let a page vibrate, but their own switch control taps back when a finger
              flips it. So on iPhone an invisible one sits over the present. The button above is
              still the real control for keyboards and screen readers. */}
          {iphone && (
            <input
              type="checkbox"
              {...{ switch: "" }}
              aria-hidden="true"
              tabIndex={-1}
              onPointerDown={tapAt}
              onPointerUp={unlock}
              className="absolute inset-0 w-full h-full m-0"
              style={{ opacity: 0, touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
            />
          )}
          <div className="pointer-events-none absolute inset-x-0 px-6" style={{ top: "max(9dvh, 64px)", opacity: step.phase === "bursting" ? 0 : 1, transition: "opacity 250ms" }}>
            <ArcadeTitle size={17} style={{ fontFamily: PIXEL_FONT, lineHeight: 1.75, maxWidth: 420, margin: "0 auto" }}>
              {giftTitle(gift).toUpperCase()}
            </ArcadeTitle>
          </div>
          <p
            aria-live="polite"
            className="xmas-anim pointer-events-none absolute inset-x-0 text-center"
            style={{ bottom: "max(5.5dvh, 30px)", fontFamily: PIXEL_FONT, fontSize: 13, textShadow: `2px 2px 0 ${INK}`, animation: "xmas-prompt 1s steps(2) infinite" }}
          >
            <span key={prompt} className="xmas-anim inline-block" style={{ animation: "xmas-pop 0.32s ease-out" }}>{prompt.toUpperCase()}</span>
          </p>
          <CornerButton side="left" onClick={() => { setMuted(!muted); setMutedState(!muted); if (!muted) hush(); }}>
            {muted ? "Sound off" : "Sound on"}
          </CornerButton>
          <CornerButton side="right" onClick={() => handle(opening.skip())}>Skip</CornerButton>
        </>
      )}

      {isOpen && (
        <Reveal
          gift={gift}
          onReplay={() => {
            hush();
            opening.reset();
            setStep({ phase: "held", reps: 0 });
          }}
        />
      )}
    </main>
  );
}

function CornerButton({ side, onClick, children }: { side: "left" | "right"; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute text-[13px] font-medium px-4"
      style={{ [side]: 4, top: "max(env(safe-area-inset-top), 4px)", minHeight: 44, color: CREAM, opacity: 0.8, textShadow: `0 1px 3px ${INK}` }}
    >
      {children}
    </button>
  );
}
