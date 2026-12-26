import React, {
  Suspense,
  lazy,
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
} from "framer-motion";
import { ArrowDown, ArrowRight, ChevronDown, RotateCcw, Sparkles, X } from "lucide-react";

/**
 * CinematicIntro — full-screen 3D showcase shown once per session before
 * the dashboard, modelled on the reference showcase mechanics:
 *
 *   - one fixed full-viewport WebGL stage behind scrollable editorial
 *     layers (hero -> five chapters -> finale lineup),
 *   - scroll progress scrubbed into a ref (no React renders per frame),
 *     damped inside the 3D scene's useFrame,
 *   - frosted dark-glass chapter cards on alternating sides, floating
 *     callout pills near the model, Explore Details toggles,
 *   - frosted pill navigation (brand, chapter dots 01-05, skip),
 *   - thin scroll progress bar, loader overlay, WebGL fallback to the
 *     previous photographic scenes.
 *
 * Purely presentational: the dashboard renders underneath unchanged and
 * entering/skipping simply unmounts this overlay. The three.js scene is
 * lazy-loaded and only mounted after WebGL detection in an effect, so
 * non-WebGL environments (including tests) render the fallback and never
 * create a WebGL context.
 */

const CinematicScene3D = lazy(() => import("./CinematicScene3D"));

const UNSPLASH = "?q=80&w=1920&auto=format&fit=crop";

interface IntroChapter {
  id: string;
  indexLabel: string;
  eyebrow: string;
  name: string;
  lineOne: string;
  lineTwo: string;
  tagline: string;
  description: string;
  highlights: string[];
  details: string[];
  styleDirection: string;
  callouts: { label: string; top: string; sideOffset: string }[];
  /** Side the 3D object occupies; the card sits opposite. */
  objectSide: "right" | "left";
  image: string;
  alt: string;
}

const CHAPTERS: IntroChapter[] = [
  {
    id: "goods",
    indexLabel: "01",
    eyebrow: "01 // THE GOODS",
    name: "The Goods",
    lineOne: "Every order",
    lineTwo: "has a journey",
    tagline: "It begins in the aisles.",
    description:
      "Thousands of products wait on warehouse shelves for a name, a city and a doorstep. This is where every record in the dataset starts its story.",
    highlights: [
      "Marketplace catalogue at rest",
      "Categories waiting to be chosen",
      "Inventory as the first signal",
      "Every shelf a future data point",
    ],
    details: ["Shelf levels", "Parcel labels", "Category mix", "Stock depth"],
    styleDirection: "Industrial, patient, full of potential.",
    callouts: [
      { label: "Stacked inventory", top: "26%", sideOffset: "9%" },
      { label: "Ember shelf beams", top: "50%", sideOffset: "4%" },
      { label: "Labelled parcels", top: "70%", sideOffset: "11%" },
    ],
    objectSide: "right",
    image: `https://images.unsplash.com/photo-1553413077-190dd305871c${UNSPLASH}`,
    alt: "Long warehouse aisle stacked with goods on tall shelves",
  },
  {
    id: "fulfilment",
    indexLabel: "02",
    eyebrow: "02 // FULFILMENT",
    name: "Fulfilment",
    lineOne: "Picked. Packed.",
    lineTwo: "Dispatched.",
    tagline: "The clock starts ticking.",
    description:
      "Sellers confirm, boxes are sealed and labels are printed. From this moment, delivery time becomes a promise the data will judge.",
    highlights: [
      "Seller confirmation to dispatch",
      "Pallets built for the road",
      "Handling time under the microscope",
      "The first delay can start here",
    ],
    details: ["Forklift mast", "Pallet stack", "Sealed cartons", "Dispatch beacon"],
    styleDirection: "Urgent, mechanical, orange-lit.",
    callouts: [
      { label: "Overhead guard", top: "24%", sideOffset: "10%" },
      { label: "Forks at the pallet", top: "56%", sideOffset: "5%" },
      { label: "Stacked and sealed", top: "72%", sideOffset: "12%" },
    ],
    objectSide: "left",
    image: `https://images.unsplash.com/photo-1616401784845-180882ba9ba8${UNSPLASH}`,
    alt: "Orange forklift moving pallets inside a fulfilment warehouse",
  },
  {
    id: "last-mile",
    indexLabel: "03",
    eyebrow: "03 // LAST MILE",
    name: "Last Mile",
    lineOne: "Thousands of orders",
    lineTwo: "on the move",
    tagline: "Every parcel carries a deadline.",
    description:
      "Vans loaded floor to ceiling roll out across the country. Freight cost, distance and timing now decide whether the journey ends in a five-star review.",
    highlights: [
      "Freight in transit",
      "Delivery windows open",
      "Distance priced into every order",
      "Late arrivals leave a trace",
    ],
    details: ["Cargo body", "Ember stripe", "Headlight glow", "Parcels at the rear"],
    styleDirection: "Loaded, rolling, deadline-driven.",
    callouts: [
      { label: "Cargo hold", top: "30%", sideOffset: "9%" },
      { label: "Headlights on", top: "54%", sideOffset: "4%" },
      { label: "Rear-door parcels", top: "72%", sideOffset: "11%" },
    ],
    objectSide: "right",
    image: `https://images.unsplash.com/photo-1580674285054-bed31e145f59${UNSPLASH}`,
    alt: "Delivery van packed full of cardboard parcels",
  },
  {
    id: "delivery",
    indexLabel: "04",
    eyebrow: "04 // THE DELIVERY",
    name: "The Delivery",
    lineOne: "Across Brazil",
    lineTwo: "to every door",
    tagline: "Where trust is won or lost.",
    description:
      "Through dusk traffic and unfamiliar streets, the final stretch turns logistics into reputation — state by state, door by door.",
    highlights: [
      "City routes at dusk",
      "Regional demand patterns",
      "Doorsteps in every state",
      "Reviews written from this moment",
    ],
    details: ["Lit windows", "Road markings", "Streetlights", "Tower silhouettes"],
    styleDirection: "Nocturnal, dense, electric.",
    callouts: [
      { label: "Lit windows", top: "26%", sideOffset: "10%" },
      { label: "Streetlight glow", top: "52%", sideOffset: "5%" },
      { label: "Centre-line dashes", top: "74%", sideOffset: "12%" },
    ],
    objectSide: "left",
    image: `https://images.unsplash.com/photo-1519501025264-65ba15a82390${UNSPLASH}`,
    alt: "City street at dusk with glowing lights and traffic",
  },
  {
    id: "intelligence",
    indexLabel: "05",
    eyebrow: "05 // THE INTELLIGENCE",
    name: "The Intelligence",
    lineOne: "Delivered.",
    lineTwo: "Now decode it.",
    tagline: "The journey becomes evidence.",
    description:
      "The parcel lands, the porch light glows — and thirteen analytics modules with three machine-learning models are waiting to explain what just happened.",
    highlights: [
      "Revenue and customer signals",
      "Segmentation and forecasting",
      "Inactivity risk, honestly scored",
      "Signal over noise",
    ],
    details: ["Porch light", "Doorstep parcel", "Lit window", "Pitched roof"],
    styleDirection: "Warm, final, quietly triumphant.",
    callouts: [
      { label: "Porch light", top: "30%", sideOffset: "10%" },
      { label: "Lit window", top: "50%", sideOffset: "4%" },
      { label: "Parcel delivered", top: "72%", sideOffset: "11%" },
    ],
    objectSide: "right",
    image: `https://images.unsplash.com/photo-1566576721346-d4a3b4eaeb55${UNSPLASH}`,
    alt: "Courier handing a delivered parcel to a customer at the door",
  },
];

/** Timeline mirror of the 3D scene, for the active-chapter indicator. */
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

/* ------------------------------------------------------------------ */
/* Chapter card (mirrors the reference ProductChapter)                 */
/* ------------------------------------------------------------------ */

const ChapterSection: React.FC<{
  chapter: IntroChapter;
  index: number;
  showFallbackImage: boolean;
  sectionRef: (el: HTMLElement | null) => void;
}> = ({ chapter, index, showFallbackImage, sectionRef }) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const cardRight = chapter.objectSide === "left";

  return (
    <section
      ref={sectionRef}
      id={`intro-chapter-${chapter.id}`}
      data-chapter-index={index + 1}
      aria-label={chapter.eyebrow}
      className="relative flex min-h-full w-full items-end overflow-hidden px-5 pb-24 pt-28 sm:px-10 md:items-center md:pb-16 lg:px-14"
    >
      {showFallbackImage && (
        <>
          <img
            src={chapter.image}
            alt={chapter.alt}
            loading={index === 0 ? "eager" : "lazy"}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0c0906] via-[#0c0906]/55 to-[#0c0906]/25" />
        </>
      )}

      {/* Floating callout pills near the model side (desktop) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 hidden w-1/2 lg:block ${
          cardRight ? "left-0" : "right-0"
        }`}
      >
        {chapter.callouts.map((c) => (
          <div
            key={c.label}
            style={{ top: c.top, [cardRight ? "left" : "right"]: c.sideOffset }}
            className="absolute flex items-center gap-2 rounded-full border border-[#f7ead9]/25 bg-black/45 px-3 py-1.5 font-mono text-[11px] font-medium text-[#f7ead9]/90 shadow-[0_6px_18px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
            {c.label}
          </div>
        ))}
      </div>

      <div
        className={`relative z-10 mx-auto flex w-full max-w-6xl ${
          cardRight ? "md:justify-end" : "md:justify-start"
        }`}
      >
        <div className="w-full max-w-[460px] border border-[#f7ead9]/20 bg-[#140d07]/62 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-7">
          <div className="flex items-center gap-2.5">
            <span className="h-[2px] w-6 bg-orange-500" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.32em] text-orange-400">
              {chapter.eyebrow}
            </span>
          </div>

          <h2
            className="mt-4 text-4xl font-black uppercase leading-[0.95] tracking-tight text-[#f7ead9] sm:text-5xl"
            style={{ fontVariationSettings: '"wdth" 80' }}
          >
            <span className="block">{chapter.lineOne}</span>
            <span className="block bg-gradient-to-r from-orange-500 via-amber-400 to-orange-300 bg-clip-text text-transparent">
              {chapter.lineTwo}
            </span>
          </h2>

          <p className="mt-3 text-[13.5px] font-semibold text-amber-300">{chapter.tagline}</p>

          <p className="mt-3 text-[14px] leading-[1.65] text-[#e8dcc8]/85">
            {chapter.description}
          </p>

          <div className="mt-5 space-y-1.5 border-t border-[#f7ead9]/12 pt-4">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.24em] text-[#f7ead9]/55">
              Journey highlights
            </p>
            <ul className="space-y-1.5 text-[13px] text-[#f0e3cd]/90">
              {chapter.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 border-t border-[#f7ead9]/12 pt-3.5">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              aria-expanded={detailsOpen}
              className="flex w-full items-center justify-between px-2 py-1.5 text-left text-xs font-semibold text-[#f7ead9] transition hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-orange-400" />
                Explore Details
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#f7ead9]/60 transition-transform duration-200 ${
                  detailsOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {detailsOpen && (
              <div className="mt-2.5 space-y-2.5 border border-[#f7ead9]/15 bg-black/40 p-3.5 text-xs text-[#e8dcc8]/85">
                <div>
                  <span className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#f7ead9]/55">
                    Visible areas to inspect
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {chapter.details.map((d) => (
                      <span
                        key={d}
                        className="rounded-full border border-[#f7ead9]/20 bg-black/45 px-2.5 py-0.5 text-[11px] font-medium text-[#f7ead9]/90"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="border-t border-[#f7ead9]/12 pt-2 leading-relaxed">
                  <strong className="font-semibold text-[#f7ead9]">Style direction: </strong>
                  {chapter.styleDirection}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Intro shell                                                         */
/* ------------------------------------------------------------------ */

interface CinematicIntroProps {
  onEnter: () => void;
  onSkip: () => void;
}

export const CinematicIntro: React.FC<CinematicIntroProps> = ({ onEnter, onSkip }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const finaleRef = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();

  const [webglOk, setWebglOk] = useState<boolean | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [activeChapter, setActiveChapter] = useState(0);

  const { scrollYProgress } = useScroll({ container: containerRef });

  // Scrub progress into the ref the 3D scene damps toward — no re-renders.
  useMotionValueEvent(scrollYProgress, "change", (value) => {
    progressRef.current = value;
    let next = 0;
    if (value >= TIMELINE.finaleStart) {
      next = 6;
    } else {
      for (let i = 0; i < TIMELINE.chapters.length; i++) {
        const ch = TIMELINE.chapters[i];
        if (value >= ch.start && value < ch.end) {
          next = i + 1;
          break;
        }
      }
    }
    setActiveChapter((prev) => (prev === next ? prev : next));
  });

  // WebGL detection + viewport class, after mount only.
  useEffect(() => {
    setWebglOk(detectWebGL());
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile, { passive: true });
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Escape skips; lock the page behind the overlay while it is up.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onSkip();
    };
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    containerRef.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onSkip]);

  const jumpTo = useCallback(
    (idx: number) => {
      const behavior: ScrollBehavior = reduceMotion ? "auto" : "smooth";
      if (idx === 0) {
        containerRef.current?.scrollTo({ top: 0, behavior });
        return;
      }
      if (idx === 6) {
        finaleRef.current?.scrollIntoView({ behavior, block: "start" });
        return;
      }
      sectionRefs.current[idx - 1]?.scrollIntoView({ behavior, block: "start" });
    },
    [reduceMotion]
  );

  const showFallback = webglOk === false;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Project introduction"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.55, ease: "easeOut" }}
      className="fixed inset-0 z-[100] bg-[#0c0906] text-[#f7ead9]"
    >
      {/* Fixed full-viewport 3D stage behind the scroll layers */}
      {webglOk && (
        <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
          <Suspense fallback={null}>
            <CinematicScene3D
              progressRef={progressRef}
              reducedMotion={Boolean(reduceMotion)}
              isMobile={isMobile}
              onReady={() => setSceneReady(true)}
            />
          </Suspense>
          {/* Readability grade + ember glow + HUD grid over the stage */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0c0906]/85 via-transparent to-[#0c0906]/45" />
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 75% 55% at 50% 92%, rgba(249,115,22,0.20), rgba(249,115,22,0) 62%)",
            }}
          />
          <div
            className="absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(247,234,217,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(247,234,217,0.5) 1px, transparent 1px)",
              backgroundSize: "44px 44px",
            }}
          />
        </div>
      )}

      {/* Loader overlay until the 3D stage first renders */}
      {webglOk && !sceneReady && (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#0c0906]"
          aria-hidden="true"
        >
          <p className="animate-pulse font-mono text-[11px] font-semibold uppercase tracking-[0.42em] text-orange-400">
            Loading the journey
          </p>
        </div>
      )}

      {/* Thin scroll progress bar */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: scrollYProgress }}
        className="absolute inset-x-0 top-0 z-40 h-[2px] origin-left bg-gradient-to-r from-orange-600 via-orange-400 to-amber-300"
      />

      {/* Frosted pill navigation */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-center justify-between gap-2 px-3.5 py-3 sm:px-8 sm:py-5">
        <button
          type="button"
          onClick={() => jumpTo(0)}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#f7ead9]/25 bg-black/45 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[#f7ead9] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xl transition hover:border-orange-400/60 sm:px-4 sm:text-[11px] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
          Omni <span className="text-orange-400">//</span> Commerce
        </button>

        <nav
          aria-label="Intro chapters"
          className="pointer-events-auto hidden items-center gap-1.5 rounded-full border border-[#f7ead9]/25 bg-black/45 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xl md:flex"
        >
          {CHAPTERS.map((chapter, i) => {
            const chapterNum = i + 1;
            const active = activeChapter === chapterNum;
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => jumpTo(chapterNum)}
                aria-label={`Jump to chapter ${chapter.indexLabel}`}
                title={chapter.name}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10.5px] font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  active
                    ? "bg-orange-500 text-[#160b02]"
                    : "text-[#f7ead9]/65 hover:bg-white/10 hover:text-[#f7ead9]"
                }`}
              >
                {chapter.indexLabel}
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
          className="pointer-events-auto inline-flex shrink-0 items-center gap-2 rounded-full border border-[#f7ead9]/25 bg-black/45 px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#f7ead9] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xl transition hover:border-orange-400 hover:text-orange-300 sm:px-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          Skip intro
          <X className="h-3.5 w-3.5" />
        </button>
      </header>

      {/* Scrollable editorial layers */}
      <div
        ref={containerRef}
        tabIndex={-1}
        className="relative z-10 h-full overflow-y-auto outline-none"
      >
        {/* Hero */}
        <section
          aria-label="Introduction"
          className="relative flex min-h-full w-full items-end overflow-hidden px-5 pb-24 pt-28 sm:px-10 md:items-center md:pb-16 lg:px-14"
        >
          {showFallback && (
            <>
              <img
                src={CHAPTERS[0].image}
                alt={CHAPTERS[0].alt}
                loading="eager"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0c0906] via-[#0c0906]/55 to-[#0c0906]/25" />
            </>
          )}
          <div className="relative z-10 mx-auto w-full max-w-6xl">
            <div className="max-w-xl border border-[#f7ead9]/20 bg-[#140d07]/62 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-8 md:border-transparent md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.42em] text-orange-400">
                The journey // 2016–2018
              </span>
              <h1
                className="mt-4 text-5xl font-black uppercase leading-[0.92] tracking-tight text-[#f7ead9] sm:text-6xl lg:text-7xl"
                style={{ fontVariationSettings: '"wdth" 80' }}
              >
                <span className="block">Every order</span>
                <span className="block bg-gradient-to-r from-orange-500 via-amber-400 to-orange-300 bg-clip-text text-transparent">
                  has a journey.
                </span>
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#e8dcc8]/85 sm:text-base">
                Follow one parcel from warehouse shelf to doorstep — then step
                into the intelligence that decodes thousands more.
              </p>
              <button
                type="button"
                onClick={() => jumpTo(1)}
                className="mt-8 inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.3em] text-[#f7ead9] transition hover:text-orange-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                Scroll to explore
                <motion.span
                  animate={reduceMotion ? undefined : { y: [0, 6, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                >
                  <ArrowDown className="h-4 w-4 text-orange-400" />
                </motion.span>
              </button>
            </div>
          </div>
        </section>

        {/* Five chapters */}
        {CHAPTERS.map((chapter, index) => (
          <ChapterSection
            key={chapter.id}
            chapter={chapter}
            index={index}
            showFallbackImage={showFallback}
            sectionRef={(el) => {
              sectionRefs.current[index] = el;
            }}
          />
        ))}

        {/* Finale: all five objects line up behind this card */}
        <section
          ref={(el) => {
            finaleRef.current = el;
          }}
          aria-label="Complete journey"
          className="relative flex min-h-[115vh] w-full flex-col items-center justify-end overflow-hidden px-6 pb-16 pt-28 text-center sm:px-10 sm:pb-20"
        >
          {showFallback && (
            <>
              <img
                src={CHAPTERS[4].image}
                alt={CHAPTERS[4].alt}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0c0906] via-[#0c0906]/60 to-[#0c0906]/30" />
            </>
          )}
          <div className="relative z-10 w-full max-w-3xl border border-[#f7ead9]/20 bg-[#140d07]/62 px-6 py-8 shadow-[0_24px_70px_rgba(0,0,0,0.6)] backdrop-blur-2xl sm:px-10 sm:py-10">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.38em] text-orange-400">
              The complete journey
            </span>
            <h2
              className="mt-3 text-3xl font-black uppercase tracking-tight text-[#f7ead9] sm:text-4xl lg:text-5xl"
              style={{ fontVariationSettings: '"wdth" 80' }}
            >
              Five scenes.{" "}
              <span className="bg-gradient-to-r from-orange-500 via-amber-400 to-orange-300 bg-clip-text text-transparent">
                One journey.
              </span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#e8dcc8]/85 sm:text-[15.5px]">
              Goods, fulfilment, last mile, delivery, intelligence — now
              explore the analytics behind every step.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              {CHAPTERS.map((chapter) => (
                <span
                  key={chapter.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#f7ead9]/20 bg-black/45 px-3 py-1 font-mono text-[11px] font-medium text-[#f7ead9]/90"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                  {chapter.name}
                </span>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onEnter}
                className="group inline-flex items-center gap-3 bg-orange-500 px-8 py-4 font-mono text-sm font-bold uppercase tracking-[0.24em] text-[#160b02] shadow-[0_0_44px_rgba(249,115,22,0.45)] transition hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0906]"
              >
                Enter dashboard
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
              <button
                type="button"
                onClick={() => jumpTo(0)}
                className="inline-flex items-center gap-2 rounded-full border border-[#f7ead9]/25 bg-black/45 px-5 py-3.5 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#f7ead9] backdrop-blur-xl transition hover:border-orange-400 hover:text-orange-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Replay experience
              </button>
            </div>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.3em] text-[#f7ead9]/55">
              Press Esc to skip
            </p>
          </div>
        </section>
      </div>

      {/* Bottom scene counter */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-6 pb-5 font-mono text-[10px] font-semibold uppercase tracking-[0.34em] text-[#f7ead9]/65 sm:px-10 lg:px-14">
        <span>
          {activeChapter === 0
            ? "Prologue"
            : activeChapter === 6
              ? "Finale"
              : `Scene ${String(activeChapter).padStart(2, "0")} / 05`}
        </span>
        <span className="hidden sm:inline">Goods → Doorstep → Data</span>
      </div>
    </motion.div>
  );
};

export default CinematicIntro;
