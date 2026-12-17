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
import { playFor } from "@/christmas/sound";
import { track } from "@/lib/analytics";

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap";

const KEYFRAMES = `
@keyframes xmas-prompt { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-4px) } }
@keyframes xmas-rise { 0% { transform: translateY(45vh) scale(0.25); opacity: 0 } 25% { opacity: 1 } 70% { transform: translateY(-10px) scale(1.03) } 100% { transform: none; opacity: 1 } }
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
    return () => {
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

  const prompt = promptFor(step.phase, step.reps);
  const isOpen = step.phase === "open";

  return (
    <main className="relative w-full overflow-hidden" style={{ height: "100dvh", backgroundColor: "#120C07", color: CREAM }}>
      <style>{KEYFRAMES}</style>
      <PresentScene opening={opening} calm={calm} onEvent={handle} />

      {!isOpen && (
        <>
          <button
            type="button"
            data-track="Christmas present tapped"
            aria-label={prompt || "Opening"}
            // Pointer down, so the present reacts the instant it's touched. Keyboards still click.
            onPointerDown={(e) => { if (e.button === 0) handle(opening.tap()); }}
            onClick={(e) => { if (e.detail === 0) handle(opening.tap()); }}
            className="absolute inset-0 w-full h-full focus:outline-none"
            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
          />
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
            {prompt.toUpperCase()}
          </p>
          <CornerButton side="left" onClick={() => { setMuted(!muted); setMutedState(!muted); }}>
            {muted ? "Sound off" : "Sound on"}
          </CornerButton>
          <CornerButton side="right" onClick={() => handle(opening.skip())}>Skip</CornerButton>
        </>
      )}

      {isOpen && (
        <Reveal
          gift={gift}
          onReplay={() => {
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
