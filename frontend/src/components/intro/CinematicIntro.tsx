import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  ChevronDown,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { ShowcaseProduct } from "./CinematicScene3D";

/**
 * CinematicIntro — white-glass realistic 3D product showcase shown
 * before the dashboard (once per session, replayable with ?intro=1 or
 * the dashboard "3D Showcase" button), modelled on the reference
 * showcase:
 *
 *   - a fixed WebGL stage (CinematicScene3D, lazy-loaded) behind
 *     scrollable editorial layers: hero -> five product chapters ->
 *     finale lineup,
 *   - five realistic PBR product models (Khronos glTF Sample Assets)
 *     that enter, rotate ~360 degrees as each chapter scrolls, exit,
 *     and finally line up together — scroll-scrubbed, one after the
 *     other, exactly like the reference,
 *   - frosted white-glass chapter cards on alternating sides,
 *     floating callout pills, Explore Details toggles,
 *   - frosted pill navigation (brand, chapter dots 01-05, skip),
 *     thin scroll progress bar, loader until the hero model streams
 *     in, and a finale card with the Enter dashboard call to action.
 *
 * Purely presentational: the dashboard renders underneath unchanged
 * and entering/skipping simply unmounts this overlay. If WebGL is
 * unavailable the glass editorial layers still render with copy and
 * the Enter/Skip actions (no 2D photo scenes).
 */

const Scene3D = React.lazy(() => import("./CinematicScene3D"));

const MODEL_BASE =
  "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models";

interface IntroChapter extends ShowcaseProduct {
  indexLabel: string;
  eyebrow: string;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  details: string[];
  styleDirection: string;
  callouts: { label: string; top: string; sideOffset: string }[];
  accent: string;
}

const CHAPTERS: IntroChapter[] = [
  {
    id: "watch",
    indexLabel: "01",
    eyebrow: "01 / PRECISION",
    name: "Chronograph Watch",
    tagline: "Time, measured to the second.",
    description:
      "A precision chronograph is the perfect emblem for commerce intelligence: every order, dispatch and doorstep in the dataset is a timestamp waiting to be read.",
    highlights: [
      "Chronograph dial and sub-dials",
      "Polished case and crown detail",
      "Delivery windows, honestly timed",
      "Every second a data point",
    ],
    details: ["Watch face", "Sub-dials", "Case profile", "Strap and clasp"],
    styleDirection: "Precise, mechanical, quietly luxurious.",
    callouts: [
      { label: "Chronograph dial", top: "26%", sideOffset: "9%" },
      { label: "Polished case", top: "50%", sideOffset: "4%" },
      { label: "Strap detail", top: "72%", sideOffset: "10%" },
    ],
    accent: "#4F83F1",
    modelUrl: `${MODEL_BASE}/ChronographWatch/glTF-Binary/ChronographWatch.glb`,
    targetHeight: 2.15,
    targetWidth: 1.7,
    baseRotationY: -0.35,
    baseTiltX: 0.05,
    chapterSide: "right",
    lineupPosition: [-2.85, 0.05, -0.2],
    lineupRotationY: -0.3,
    lineupScale: 0.58,
  },
  {
    id: "sneaker",
    indexLabel: "02",
    eyebrow: "02 / SIGNATURE",
    name: "Signature Sneaker",
    tagline: "Every step makes a statement.",
    description:
      "Footwear is a marketplace favourite — and a forecasting challenge. Sizes, colours and seasons turn one product into hundreds of demand signals.",
    highlights: [
      "Sculpted sole and upper",
      "Material variants in one model",
      "Size curves behind every sale",
      "Seasonality you can forecast",
    ],
    details: ["Toe box", "Upper profile", "Midsole", "Heel counter"],
    styleDirection: "Urban, expressive, modern and versatile.",
    callouts: [
      { label: "Upper profile", top: "34%", sideOffset: "9%" },
      { label: "Lacing detail", top: "52%", sideOffset: "4%" },
      { label: "Shaped sole", top: "70%", sideOffset: "10%" },
    ],
    accent: "#20BDD6",
    modelUrl: `${MODEL_BASE}/MaterialsVariantsShoe/glTF-Binary/MaterialsVariantsShoe.glb`,
    targetHeight: 1.45,
    targetWidth: 2.7,
    baseRotationY: 0.5,
    baseTiltX: 0.04,
    chapterSide: "left",
    lineupPosition: [-1.45, -0.28, 0.35],
    lineupRotationY: 0.45,
    lineupScale: 0.62,
  },
  {
    id: "sunglasses",
    indexLabel: "03",
    eyebrow: "03 / VISION",
    name: "Designer Sunglasses",
    tagline: "See the market clearly.",
    description:
      "Accessories live and die by taste. Clear vision — segmenting who buys, who returns and who drifts away — is what turns browsing into loyalty.",
    highlights: [
      "Tinted lenses with real reflections",
      "Sculpted frame and temples",
      "Taste, segmented by behaviour",
      "Churn risk seen early",
    ],
    details: ["Lenses", "Bridge", "Temple arms", "Frame finish"],
    styleDirection: "Sharp, minimal, confident.",
    callouts: [
      { label: "Tinted lenses", top: "36%", sideOffset: "9%" },
      { label: "Sculpted bridge", top: "52%", sideOffset: "4%" },
      { label: "Temple arms", top: "68%", sideOffset: "10%" },
    ],
    accent: "#9272E8",
    modelUrl: `${MODEL_BASE}/SunglassesKhronos/glTF-Binary/SunglassesKhronos.glb`,
    targetHeight: 1.15,
    targetWidth: 2.8,
    baseRotationY: -0.25,
    baseTiltX: 0.14,
    chapterSide: "right",
    lineupPosition: [0, 0.18, 0.55],
    lineupRotationY: -0.15,
    lineupScale: 0.6,
  },
  {
    id: "sofa",
    indexLabel: "04",
    eyebrow: "04 / LIVING",
    name: "Velvet Sofa",
    tagline: "Big-ticket, bigger signals.",
    description:
      "Furniture orders are heavy, freight is expensive and reviews are unforgiving. One velvet sofa carries more logistics intelligence than a hundred small parcels.",
    highlights: [
      "Deep velvet upholstery",
      "Freight cost in every cushion",
      "High value, high expectations",
      "Delivery quality under review",
    ],
    details: ["Back cushions", "Armrest curve", "Velvet sheen", "Tapered legs"],
    styleDirection: "Plush, elegant, statement-making.",
    callouts: [
      { label: "Velvet sheen", top: "30%", sideOffset: "9%" },
      { label: "Cushion depth", top: "52%", sideOffset: "4%" },
      { label: "Tapered legs", top: "74%", sideOffset: "10%" },
    ],
    accent: "#35B9A1",
    modelUrl: `${MODEL_BASE}/GlamVelvetSofa/glTF-Binary/GlamVelvetSofa.glb`,
    targetHeight: 1.55,
    targetWidth: 3.1,
    baseRotationY: 0.3,
    chapterSide: "left",
    lineupPosition: [1.55, -0.18, -0.35],
    lineupRotationY: 0.25,
    lineupScale: 0.55,
  },
  {
    id: "chair",
    indexLabel: "05",
    eyebrow: "05 / COMFORT",
    name: "Sheen Accent Chair",
    tagline: "Comfort, delivered.",
    description:
      "The journey ends in someone's home. Thirteen analytics modules and three machine-learning models are waiting to explain how every product got there.",
    highlights: [
      "Sheen fabric with soft highlights",
      "Sculpted back and seat",
      "Revenue and customer signals",
      "Signal over noise",
    ],
    details: ["Curved back", "Seat cushion", "Fabric sheen", "Wooden legs"],
    styleDirection: "Warm, sculptural, inviting.",
    callouts: [
      { label: "Curved back", top: "26%", sideOffset: "9%" },
      { label: "Sheen fabric", top: "50%", sideOffset: "4%" },
      { label: "Wooden legs", top: "74%", sideOffset: "10%" },
    ],
    accent: "#E35D8F",
    modelUrl: `${MODEL_BASE}/SheenChair/glTF-Binary/SheenChair.glb`,
    targetHeight: 2.0,
    targetWidth: 1.9,
    baseRotationY: -0.4,
    chapterSide: "right",
    lineupPosition: [2.95, 0, -0.1],
    lineupRotationY: -0.35,
    lineupScale: 0.6,
  },
];

/** Scroll timeline for the active-chapter indicator. */
const TIMELINE = {
  heroEnd: 0.11,
  chapters: [
    { start: 0.11, end: 0.265 },
    { start: 0.265, end: 0.42 },
    { start: 0.42, end: 0.575 },
    { start: 0.575, end: 0.73 },
    { start: 0.73, end: 0.88 },
  ],
  finaleStart: 0.88,
} as const;

const GLASS_CARD =
  "rounded-[28px] border border-white/85 bg-white/62 shadow-[0_24px_64px_rgba(35,45,68,0.12)] backdrop-blur-2xl";
const GLASS_PILL =
  "pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/55 text-[#1F232C] shadow-[0_8px_24px_rgba(40,50,70,0.08)] backdrop-blur-xl transition hover:bg-white/85 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F83F1]";

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

/** Error boundary around the WebGL stage with a retry action. */
class SceneErrorBoundary extends React.Component<
  { children: React.ReactNode; onRetry: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="pointer-events-auto absolute bottom-24 left-1/2 z-30 -translate-x-1/2">
          <div className={`${GLASS_CARD} flex items-center gap-3 px-5 py-3.5`}>
            <p className="text-xs font-medium text-[#3F4756]">
              The 3D stage could not load.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ failed: false });
                this.props.onRetry();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1C2029] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2A303E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F83F1]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry 3D
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Scroll-linked reveal (opacity + rise) driven by the intro
 * container's scroll position — no IntersectionObserver, so it also
 * renders safely in non-browser environments.
 */
const RevealOnScroll: React.FC<{
  containerRef: React.RefObject<HTMLElement | null>;
  className?: string;
  children: React.ReactNode;
}> = ({ containerRef, className, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    container: containerRef as React.RefObject<HTMLElement>,
    target: ref,
    offset: ["start end", "center center"],
  });
  const opacity = useTransform(scrollYProgress, [0, 0.75], [0, 1]);
  const y = useTransform(
    scrollYProgress,
    [0, 0.75],
    reducedMotion ? [0, 0] : [44, 0]
  );
  return (
    <motion.div ref={ref} style={{ opacity, y }} className={className}>
      {children}
    </motion.div>
  );
};

/* ------------------------------------------------------------------ */
/* Chapter section — frosted glass card opposite the 3D model          */
/* ------------------------------------------------------------------ */

const ChapterSection: React.FC<{
  chapter: IntroChapter;
  containerRef: React.RefObject<HTMLElement | null>;
  sectionRef: (el: HTMLElement | null) => void;
}> = ({ chapter, containerRef, sectionRef }) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const modelRight = chapter.chapterSide === "right";

  return (
    <section
      ref={sectionRef}
      id={`intro-chapter-${chapter.id}`}
      aria-label={chapter.name}
      className="relative flex min-h-screen w-full items-end px-5 pb-16 pt-28 sm:px-10 md:items-center md:pb-0 md:pt-0 lg:px-16"
    >
      {/* Floating glass callout pills near the model (desktop) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 hidden w-1/2 lg:block ${
          modelRight ? "right-0" : "left-0"
        }`}
      >
        {chapter.callouts.map((c) => (
          <div
            key={c.label}
            style={{
              top: c.top,
              [modelRight ? "right" : "left"]: c.sideOffset,
            }}
            className="absolute flex items-center gap-2 rounded-full border border-white/80 bg-white/62 px-3 py-1.5 text-[11px] font-medium text-[#2A303E] shadow-[0_6px_18px_rgba(35,45,68,0.08)] backdrop-blur-md"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: chapter.accent }}
            />
            {c.label}
          </div>
        ))}
      </div>

      <div
        className={`mx-auto flex w-full max-w-6xl ${
          modelRight ? "md:justify-start" : "md:justify-end"
        }`}
      >
        <RevealOnScroll
          containerRef={containerRef}
          className={`${GLASS_CARD} w-full max-w-[440px] p-6 sm:p-7`}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="h-[2px] w-6 rounded-full"
              style={{ backgroundColor: chapter.accent }}
            />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.24em] text-[#5C6472]">
              {chapter.eyebrow}
            </span>
          </div>

          <h2 className="mt-3 text-3xl font-extrabold leading-[1.05] tracking-tight text-[#1C2029] lg:text-4xl">
            {chapter.name}
          </h2>

          <p
            className="mt-2 text-sm font-semibold"
            style={{ color: chapter.accent }}
          >
            {chapter.tagline}
          </p>

          <p className="mt-3.5 text-[14.5px] leading-relaxed text-[#3F4756]">
            {chapter.description}
          </p>

          <div className="mt-5 space-y-1.5 border-t border-[#1C2029]/[0.07] pt-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
              Product highlights
            </p>
            <ul className="space-y-1.5 text-sm text-[#303744]">
              {chapter.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: chapter.accent }}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 border-t border-[#1C2029]/[0.07] pt-3.5">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              aria-expanded={detailsOpen}
              className="flex w-full items-center justify-between rounded-2xl px-2 py-1.5 text-left text-xs font-semibold text-[#1C2029] transition hover:bg-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F83F1]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles
                  className="h-3.5 w-3.5"
                  style={{ color: chapter.accent }}
                />
                Explore Details
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#5C6472] transition-transform duration-200 ${
                  detailsOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {detailsOpen && (
              <div className="mt-2.5 space-y-2.5 rounded-3xl border border-white/85 bg-white/70 p-3.5 text-xs text-[#3F4756]">
                <div>
                  <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Visible on the model
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {chapter.details.map((d) => (
                      <span
                        key={d}
                        className="rounded-full border border-[#1F232C]/10 bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#303744]"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="border-t border-[#1C2029]/[0.07] pt-2 leading-relaxed">
                  <strong className="font-semibold text-[#1C2029]">
                    Style direction:{" "}
                  </strong>
                  {chapter.styleDirection}
                </p>
              </div>
            )}
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Intro overlay                                                       */
/* ------------------------------------------------------------------ */

export const CinematicIntro: React.FC<{
  onEnter: () => void;
  onSkip: () => void;
}> = ({ onEnter, onSkip }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const progressRef = useRef(0);
  const [activeChapter, setActiveChapter] = useState(0);
  const [webglOk, setWebglOk] = useState<boolean | null>(null);
  const [heroReady, setHeroReady] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const reducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({ container: scrollRef });

  useMotionValueEvent(scrollYProgress, "change", (p) => {
    progressRef.current = p;
    let next = 0;
    if (p >= TIMELINE.finaleStart) {
      next = 6;
    } else {
      for (let i = 0; i < TIMELINE.chapters.length; i++) {
        const ch = TIMELINE.chapters[i];
        if (p >= ch.start && p < ch.end) {
          next = i + 1;
          break;
        }
      }
    }
    setActiveChapter((prev) => (prev === next ? prev : next));
  });

  // Detect WebGL after mount so non-browser environments never try to
  // create a WebGL context.
  useEffect(() => {
    setWebglOk(detectWebGL());
  }, []);

  // Never let the loader linger if streaming is very slow.
  useEffect(() => {
    if (!webglOk || heroReady) return;
    const timer = window.setTimeout(() => setHeroReady(true), 15000);
    return () => window.clearTimeout(timer);
  }, [webglOk, heroReady]);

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

  const jumpTo = useCallback(
    (idx: number) => {
      const container = scrollRef.current;
      if (!container) return;
      const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
      if (idx === 0) {
        container.scrollTo({ top: 0, behavior });
        return;
      }
      sectionRefs.current[idx - 1]?.scrollIntoView({
        behavior,
        block: "start",
      });
    },
    [reducedMotion]
  );

  const replay = useCallback(() => jumpTo(0), [jumpTo]);
  const handleHeroReady = useCallback(() => setHeroReady(true), []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Project introduction"
      className="fixed inset-0 z-[100] bg-[#F3F4F7] text-[#1C2029]"
    >
      {/* Fixed pastel-mesh backdrop behind the WebGL stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-40 top-[-12%] h-[34rem] w-[34rem] rounded-full bg-[#9272E8]/25 blur-3xl" />
        <div className="absolute right-[-10%] top-[6%] h-[30rem] w-[30rem] rounded-full bg-[#4F83F1]/25 blur-3xl" />
        <div className="absolute bottom-[-18%] left-[32%] h-[28rem] w-[28rem] rounded-full bg-[#20BDD6]/20 blur-3xl" />
        <div className="absolute bottom-[8%] right-[14%] h-64 w-64 rounded-full bg-[#E35D8F]/15 blur-3xl" />
      </div>

      {/* Fixed realistic 3D stage */}
      {webglOk && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
        >
          <SceneErrorBoundary onRetry={() => setCanvasKey((k) => k + 1)}>
            <Suspense fallback={null}>
              <Scene3D
                key={canvasKey}
                products={CHAPTERS}
                progressRef={progressRef}
                reducedMotion={Boolean(reducedMotion)}
                onHeroReady={handleHeroReady}
              />
            </Suspense>
          </SceneErrorBoundary>
        </div>
      )}

      {/* Scroll progress bar */}
      <motion.div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 z-40 h-[3px] origin-left bg-gradient-to-r from-[#4F83F1] via-[#9272E8] to-[#20BDD6]"
        style={{ scaleX: scrollYProgress }}
      />

      {/* Frosted pill navigation */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-center justify-between gap-2 px-3.5 py-3 sm:px-8 sm:py-5">
        <button
          type="button"
          onClick={() => jumpTo(0)}
          className={`${GLASS_PILL} px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] sm:px-4 sm:text-[11px]`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#4F83F1] to-[#9272E8]" />
          Omni{" "}
          <span className="bg-gradient-to-r from-[#4F83F1] to-[#9272E8] bg-clip-text text-transparent">
            {"//"}
          </span>{" "}
          Commerce
        </button>

        <nav
          aria-label="Showcase chapters"
          className="pointer-events-auto hidden items-center gap-1.5 rounded-full border border-white/80 bg-white/50 px-3 py-2 shadow-[0_8px_24px_rgba(40,50,70,0.07)] backdrop-blur-xl md:flex"
        >
          {CHAPTERS.map((chapter, i) => {
            const chapterNum = i + 1;
            const active = activeChapter === chapterNum;
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => jumpTo(chapterNum)}
                aria-label={`Jump to ${chapter.name}`}
                title={chapter.name}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F83F1] ${
                  active
                    ? "bg-[#1C2029] text-white"
                    : "text-[#5C6472] hover:bg-white/70 hover:text-[#1C2029]"
                }`}
              >
                <span className="font-mono">{chapter.indexLabel}</span>
                {active && (
                  <span className="hidden whitespace-nowrap pr-0.5 tracking-wide lg:inline">
                    {chapter.name}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onSkip}
          className={`${GLASS_PILL} shrink-0 px-3.5 py-2 text-xs font-semibold sm:px-4`}
        >
          Skip intro
          <ArrowRight className="h-3.5 w-3.5 text-[#5C6472]" />
        </button>
      </header>

      {/* Scene counter */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-5 left-5 z-40 hidden items-center gap-3 rounded-full border border-white/80 bg-white/50 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-[#5C6472] shadow-[0_8px_24px_rgba(40,50,70,0.07)] backdrop-blur-xl sm:flex"
      >
        <span>
          Scene {String(Math.min(activeChapter, 5)).padStart(2, "0")} / 05
        </span>
        <span className="h-1 w-1 rounded-full bg-[#4F83F1]" />
        <span>Products → Intelligence</span>
      </div>

      {/* Non-blocking loader until the hero model streams in */}
      {webglOk && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-5 left-1/2 z-40 -translate-x-1/2 transition-opacity duration-700 ${
            heroReady ? "opacity-0" : "opacity-100"
          }`}
        >
          <div className="flex items-center gap-2.5 rounded-full border border-white/80 bg-white/62 px-4 py-2 text-[11px] font-semibold text-[#3F4756] shadow-[0_8px_24px_rgba(40,50,70,0.08)] backdrop-blur-xl">
            <Loader2
              className={`h-3.5 w-3.5 text-[#4F83F1] ${
                reducedMotion ? "" : "animate-spin"
              }`}
            />
            Loading realistic 3D models
          </div>
        </div>
      )}

      {/* Scrollable editorial layers */}
      <div
        ref={scrollRef}
        className="absolute inset-0 z-10 overflow-y-auto overflow-x-hidden"
      >
        {/* Hero — the chronograph floats on the right of the stage */}
        <section
          aria-label="Introduction"
          className="relative flex min-h-screen w-full items-end px-5 pb-16 pt-28 sm:px-10 md:items-center md:pb-0 md:pt-0 lg:px-16"
        >
          <div className="mx-auto w-full max-w-6xl">
            <motion.div
              initial={{ opacity: 0, y: 36 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.22, 0.8, 0.3, 1] }}
              className={`${GLASS_CARD} max-w-[480px] p-6 sm:p-9`}
            >
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.28em] text-[#5C6472]">
                The Collection
              </span>
              <h1 className="mt-4 text-5xl font-extrabold leading-[1.0] tracking-tight text-[#1C2029] sm:text-6xl">
                Crafted to
                <span className="block bg-gradient-to-r from-[#4F83F1] via-[#9272E8] to-[#20BDD6] bg-clip-text text-transparent">
                  stand out.
                </span>
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#4B5563]">
                Five real products, rendered in realistic 3D — scroll and
                watch each one turn, then step into the intelligence behind
                every order they represent.
              </p>
              {webglOk === false && (
                <p className="mt-4 rounded-2xl border border-white/85 bg-white/70 px-4 py-3 text-xs leading-relaxed text-[#3F4756]">
                  3D is unavailable in this browser, so the models cannot
                  render — you can still skip ahead or enter the dashboard
                  from the finale below.
                </p>
              )}
              <button
                type="button"
                onClick={() => jumpTo(1)}
                className="mt-8 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1C2029] transition hover:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F83F1]"
              >
                Scroll to explore
                <motion.span
                  animate={reducedMotion ? undefined : { y: [0, 5, 0] }}
                  transition={{
                    duration: 1.6,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <ArrowDown className="h-4 w-4 text-[#4F83F1]" />
                </motion.span>
              </button>
            </motion.div>
          </div>
        </section>

        {/* Five realistic 3D product chapters */}
        {CHAPTERS.map((chapter, i) => (
          <ChapterSection
            key={chapter.id}
            chapter={chapter}
            containerRef={scrollRef}
            sectionRef={(el) => {
              sectionRefs.current[i] = el;
            }}
          />
        ))}

        {/* Finale — all five products line up on the stage */}
        <section
          ref={(el) => {
            sectionRefs.current[5] = el;
          }}
          id="intro-finale"
          aria-label="Complete collection"
          className="relative flex min-h-[115vh] w-full flex-col items-center justify-end px-5 pb-16 pt-28 sm:px-10 sm:pb-20"
        >
          <RevealOnScroll
            containerRef={scrollRef}
            className={`${GLASS_CARD} w-full max-w-3xl px-6 py-8 text-center sm:px-10 sm:py-10`}
          >
            <span className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#5C6472]">
              The Complete Collection
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#1C2029] sm:text-4xl">
              Five products.{" "}
              <span className="bg-gradient-to-r from-[#4F83F1] to-[#9272E8] bg-clip-text text-transparent">
                One experience.
              </span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#4B5563] sm:text-[15.5px]">
              Explore the collection, then discover the intelligence behind
              the business — thirteen analytics modules and three
              machine-learning models, decoded live.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              {CHAPTERS.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#1F232C]/10 bg-white/75 px-3 py-1 text-[11px] font-medium text-[#303744]"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: c.accent }}
                  />
                  {c.name}
                </span>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onEnter}
                className="group inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#4F83F1] to-[#9272E8] px-7 py-3.5 text-sm font-semibold tracking-wide text-white shadow-[0_16px_36px_-12px_rgba(79,131,241,0.7)] transition hover:-translate-y-0.5 hover:shadow-[0_20px_42px_-12px_rgba(146,114,232,0.75)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F83F1] focus-visible:ring-offset-2"
              >
                Enter dashboard
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={replay}
                className="inline-flex items-center gap-2 rounded-full border border-[#1F232C]/15 bg-white/80 px-5 py-3.5 text-xs font-semibold text-[#303744] transition hover:bg-white active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F83F1]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Replay experience
              </button>
            </div>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.24em] text-[#8A93A5]">
              Press Esc to skip
            </p>
            <p className="mt-2 text-[10.5px] text-[#8A93A5]">
              Realistic 3D models: Khronos glTF Sample Assets
            </p>
          </RevealOnScroll>
        </section>
      </div>
    </div>
  );
};

export default CinematicIntro;
