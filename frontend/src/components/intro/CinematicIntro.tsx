import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Loader2, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

/**
 * CinematicIntro — full-screen goods-delivery video shown before the
 * dashboard (once per session on "/", replayable via ?intro=1 or the
 * dashboard "Watch Intro" button, which dispatches "omni:show-intro").
 *
 * The dashboard renders underneath this overlay, so entering it after
 * the video (or skipping) is instant. The video itself is embedded as
 * base64 in ./introVideoData and lazy-loaded on mount so it stays out
 * of the main bundle; the decoded Blob URL is cached for instant
 * revisits.
 */
export const CinematicIntro: React.FC<{
  onEnter: () => void;
  onSkip: () => void;
}> = ({ onEnter, onSkip }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);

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

  const tryPlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const result = video.play() as Promise<void> | undefined;
      if (result && typeof result.catch === "function") {
        result.catch(() => setPlaying(false));
      }
    } catch {
      setPlaying(false);
    }
  }, []);

  // Autoplay (muted) as soon as the source is attached.
  useEffect(() => {
    if (src) tryPlay();
  }, [src, tryPlay]);

  // Lock page scroll behind the overlay; Escape skips.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onSkip]);

  const toggleSound = useCallback(() => {
    const video = videoRef.current;
    setMuted((prev) => {
      const next = !prev;
      if (video) video.muted = next;
      return next;
    });
  }, []);

  const replay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    try {
      video.currentTime = 0;
    } catch {
      /* seeking unavailable; play from current position */
    }
    setEnded(false);
    setProgress(0);
    tryPlay();
  }, [tryPlay]);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.duration || Number.isNaN(video.duration)) return;
    setProgress(Math.min(1, Math.max(0, video.currentTime / video.duration)));
  }, []);

  const pillClass =
    "inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/55 px-4 py-2 text-xs font-semibold tracking-wide text-[#1C2029] shadow-[0_8px_24px_rgba(40,50,70,0.08)] backdrop-blur-xl transition hover:bg-white/85 active:scale-[0.98]";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Project introduction"
      className="fixed inset-0 z-[100] overflow-hidden bg-[#F7F3EC] text-[#1C2029]"
    >
      {/* Video stage */}
      {src && !loadError ? (
        <video
          ref={videoRef}
          src={src}
          className="absolute inset-0 h-full w-full object-cover [@media(max-aspect-ratio:3/4)]:object-contain"
          autoPlay
          muted={muted}
          playsInline
          preload="auto"
          onCanPlay={() => setReady(true)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={handleTimeUpdate}
          onEnded={() => {
            setEnded(true);
            setPlaying(false);
            setProgress(1);
          }}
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

      {/* Centre play button if autoplay was blocked */}
      {src && ready && !playing && !ended && !loadError ? (
        <button
          type="button"
          onClick={tryPlay}
          aria-label="Play intro video"
          className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-white/60 text-[#1C2029] shadow-[0_24px_70px_rgba(40,52,78,0.18)] backdrop-blur-2xl transition hover:bg-white/85 active:scale-[0.98]"
        >
          <Play className="h-8 w-8 fill-current" />
        </button>
      ) : null}

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-6">
        <span className={pillClass}>
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-[#4F83F1] to-[#9272E8]" />
          OMNI // COMMERCE
        </span>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={muted ? "Turn sound on" : "Turn sound off"}
            className={`${pillClass} px-3`}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={onSkip} className={pillClass}>
            Skip intro
          </button>
        </div>
      </div>

      {/* After completion: enter the dashboard (already loaded beneath) */}
      {ended && !loadError ? (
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
              Replay video
            </button>
          </div>
        </div>
      ) : null}

      {/* Progress bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 z-10 h-[3px] bg-[#1C2029]/10"
      >
        <div
          className="h-full origin-left bg-gradient-to-r from-[#4F83F1] to-[#9272E8]"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
    </div>
  );
};

export default CinematicIntro;
