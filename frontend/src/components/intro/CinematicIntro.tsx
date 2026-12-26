import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, Loader2, RotateCcw } from "lucide-react";

/**
 * CinematicIntro — scroll-driven goods-delivery video shown before the
 * dashboard (once per session on "/", replayable via ?intro=1 or the
 * dashboard "Watch Intro" button, which dispatches "omni:show-intro").
 *
 * The video does NOT autoplay: a tall scroll track inside the overlay
 * maps scroll progress to video.currentTime, so scrolling down plays
 * the delivery journey forward and scrolling up reverses it — like the
 * reference logistics site. The dashboard renders underneath this
 * overlay, so entering it at the end (or skipping) is instant. The
 * video itself is embedded as base64 in ./introVideoData and
 * lazy-loaded on mount so it stays out of the main bundle; the
 * decoded Blob URL is cached for instant revisits.
 */
export const CinematicIntro: React.FC<{
  onEnter: () => void;
  onSkip: () => void;
}> = ({ onEnter, onSkip }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const targetTimeRef = useRef(0);
  const displayedTimeRef = useRef(0);
  const [src, setSrc] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [ready, setReady] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Lazy-load the embedded video data, then decode it to a Blob URL.
  useEffect(() => {
    let cancelled = false;
    import("./introVideoData")
      .then((mod) => {
        if (cancelled) return;
        const url = mod.getIntroVideoUrl();
        if (url) {
          setSrc(url);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Lock page scroll behind the overlay; Escape skips.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKey);
    try {
      setReducedMotion(
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    } catch {
      /* matchMedia unavailable; keep animations on */
    }
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onSkip]);

  // Smooth scrub loop: ease the displayed frame toward the scroll
  // target so motion stays buttery even with coarse wheel steps.
  useEffect(() => {
    if (typeof requestAnimationFrame !== "function") return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const video = videoRef.current;
      if (!video) return;
      const duration = video.duration;
      if (!duration || Number.isNaN(duration)) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const target = targetTimeRef.current;
      const displayed = displayedTimeRef.current;
      const next = displayed + (target - displayed) * Math.min(1, dt * 4.5);
      displayedTimeRef.current = next;
      try {
        if (!video.paused) video.pause();
        if (Math.abs(video.currentTime - next) > 1 / 60) {
          video.currentTime = next;
        }
      } catch {
        /* seeking unavailable in this environment */
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const max = container.scrollHeight - container.clientHeight;
    const progress =
      max > 0 ? Math.min(1, Math.max(0, container.scrollTop / max)) : 0;
    const video = videoRef.current;
    const duration = video?.duration;
    if (duration && !Number.isNaN(duration)) {
      targetTimeRef.current = progress * Math.max(0, duration - 0.05);
    }
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${progress})`;
    }
    setHasScrolled((prev) => prev || progress > 0.01);
    setAtEnd(progress >= 0.985);
  }, []);

  const replay = useCallback(() => {
    const container = containerRef.current;
    targetTimeRef.current = 0;
    setAtEnd(false);
    try {
      container?.scrollTo({
        top: 0,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    } catch {
      if (container) container.scrollTop = 0;
    }
  }, [reducedMotion]);

  const pillClass =
    "inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/55 px-4 py-2 text-xs font-semibold tracking-wide text-[#1C2029] shadow-[0_8px_24px_rgba(40,50,70,0.08)] backdrop-blur-xl transition hover:bg-white/85 active:scale-[0.98]";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Project introduction"
      className="fixed inset-0 z-[100] overflow-hidden bg-[#F7F3EC] text-[#1C2029]"
    >
      {/* Scroll track: scrolling drives the video timeline */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]"
      >
        <div className="relative h-[1000vh]">
          {/* Sticky stage pinned while the track scrolls */}
          <div className="sticky top-0 h-screen overflow-hidden">
            {src && !loadError ? (
              <video
                ref={videoRef}
                src={src}
                className="absolute inset-0 h-full w-full object-cover [@media(max-aspect-ratio:3/4)]:object-contain"
                muted
                playsInline
                preload="auto"
                onLoadedMetadata={() => {
                  // Paint the first frame without playing.
                  try {
                    const video = videoRef.current;
                    if (video) {
                      video.pause();
                      video.currentTime = 0.001;
                    }
                  } catch {
                    /* seeking unavailable in this environment */
                  }
                }}
                onCanPlay={() => setReady(true)}
                onError={() => setLoadError(true)}
              />
            ) : null}

            {/* Loading state while the embedded video prepares */}
            {!ready && !loadError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-[#4F83F1]" />
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.28em] text-[#5C6472]">
                  Loading the journey
                </p>
              </div>
            ) : null}

            {/* Fallback if the video cannot load in this environment */}
            {loadError ? (
              <div className="absolute inset-0 flex items-center justify-center px-6">
                <div className="w-full max-w-md rounded-[28px] border border-white/70 bg-white/60 p-8 text-center shadow-[0_24px_70px_rgba(40,52,78,0.12)] backdrop-blur-2xl">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9272E8]">
                    OMNI // COMMERCE
                  </p>
                  <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
                    Every order. Delivered.
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                    The intro video could not load here, but the intelligence
                    behind every delivery is ready.
                  </p>
                  <button
                    type="button"
                    onClick={onEnter}
                    className="mt-6 inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#4F83F1] to-[#9272E8] px-7 py-3.5 text-sm font-semibold tracking-wide text-white shadow-[0_14px_30px_-10px_rgba(79,131,241,0.65)] transition hover:-translate-y-0.5 active:scale-[0.98]"
                  >
                    Enter dashboard
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* Scroll hint, fades once scrolling starts */}
            {ready && !loadError && !atEnd ? (
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 bottom-10 z-10 flex justify-center transition-opacity duration-500 ${
                  hasScrolled ? "opacity-0" : "opacity-100"
                }`}
              >
                <span className={pillClass}>
                  Scroll to play
                  <ChevronDown
                    className={`h-4 w-4 ${reducedMotion ? "" : "animate-bounce"}`}
                  />
                </span>
              </div>
            ) : null}

            {/* End of the journey: enter the dashboard (loaded beneath) */}
            {atEnd && !loadError ? (
              <div className="absolute inset-x-0 bottom-16 z-10 flex justify-center px-6 sm:bottom-20">
                <div className="flex flex-wrap items-center justify-center gap-3.5 rounded-[28px] border border-white/70 bg-white/60 px-6 py-5 shadow-[0_24px_70px_rgba(40,52,78,0.14)] backdrop-blur-2xl sm:px-8">
                  <button
                    type="button"
                    onClick={onEnter}
                    className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#4F83F1] to-[#9272E8] px-7 py-3.5 text-sm font-semibold tracking-wide text-white shadow-[0_14px_30px_-10px_rgba(79,131,241,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-10px_rgba(146,114,232,0.7)] active:scale-[0.98]"
                  >
                    Enter dashboard
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={replay} className={pillClass}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Replay
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-6">
        <span className={pillClass}>
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-[#4F83F1] to-[#9272E8]" />
          OMNI // COMMERCE
        </span>
        <button
          type="button"
          onClick={onSkip}
          className={`${pillClass} pointer-events-auto`}
        >
          Skip intro
        </button>
      </div>

      {/* Scroll progress bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 z-20 h-[3px] bg-[#1C2029]/10"
      >
        <div
          ref={progressBarRef}
          className="h-full origin-left bg-gradient-to-r from-[#4F83F1] to-[#9272E8]"
          style={{ transform: "scaleX(0)" }}
        />
      </div>
    </div>
  );
};

export default CinematicIntro;
