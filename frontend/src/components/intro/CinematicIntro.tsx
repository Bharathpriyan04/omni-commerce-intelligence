import React, { useCallback, useEffect, useRef, useState } from "react";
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
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { FinaleLineup, PhotoPanel } from "./CinematicScene3D";

/**
 * CinematicIntro — white-glass 3D photo showcase shown before the
 * dashboard (once per session, replayable with ?intro=1 or the
 * dashboard "3D Showcase" button), modelled on the reference showcase:
 *
 *   - a fixed pastel-mesh stage behind scrollable editorial layers
 *     (hero -> five chapters -> finale lineup),
 *   - realistic delivery-journey photographs in large glass frames,
 *     rotating in 3D as each chapter scrolls (see CinematicScene3D),
 *   - frosted white-glass chapter cards on alternating sides, floating
 *     callout pills, Explore Details toggles,
 *   - frosted pill navigation (brand, chapter dots 01-05, skip),
 *   - thin scroll progress bar and a finale photo-card lineup with the
 *     Enter dashboard call to action.
 *
 * Purely presentational: the dashboard renders underneath unchanged and
 * entering/skipping simply unmounts this overlay.
 */

const UNSPLASH = "?q=80&w=1920&auto=format&fit=crop";
const HERO_IMAGE = `https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d${UNSPLASH}`;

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
  /** Side the photo panel occupies; the card sits opposite. */
  panelSide: "right" | "left";
  accent: string;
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
      { label: "Stacked inventory", top: "24%", sideOffset: "7%" },
      { label: "Steel shelf beams", top: "50%", sideOffset: "3%" },
      { label: "Labelled parcels", top: "72%", sideOffset: "9%" },
    ],
    panelSide: "right",
    accent: "#4F83F1",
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
    details: ["Forklift mast", "Pallet stack", "Sealed cartons", "Dispatch bay"],
    styleDirection: "Urgent, mechanical, in motion.",
    callouts: [
      { label: "Overhead guard", top: "22%", sideOffset: "8%" },
      { label: "Forks at the pallet", top: "56%", sideOffset: "3%" },
      { label: "Stacked and sealed", top: "74%", sideOffset: "10%" },
    ],
    panelSide: "left",
    accent: "#20BDD6",
    image: `https://images.unsplash.com/photo-1616401784845-180882ba9ba8${UNSPLASH}`,
    alt: "Forklift moving pallets inside a fulfilment warehouse",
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
    details: ["Cargo body", "Loaded shelves", "Rear doors", "Parcels stacked high"],
    styleDirection: "Loaded, rolling, deadline-driven.",
    callouts: [
      { label: "Cargo hold", top: "28%", sideOffset: "7%" },
      { label: "Floor to ceiling", top: "54%", sideOffset: "3%" },
      { label: "Rear-door parcels", top: "74%", sideOffset: "9%" },
    ],
    panelSide: "right",
    accent: "#9272E8",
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
    details: ["Lit windows", "Wet asphalt", "Streetlights", "Tower silhouettes"],
    styleDirection: "Nocturnal, dense, electric.",
    callouts: [
      { label: "Lit windows", top: "24%", sideOffset: "8%" },
      { label: "Streetlight glow", top: "52%", sideOffset: "3%" },
      { label: "Dusk traffic", top: "74%", sideOffset: "10%" },
    ],
    panelSide: "left",
    accent: "#35B9A1",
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
      "The parcel changes hands at the door — and thirteen analytics modules with three machine-learning models are waiting to explain what just happened.",
    highlights: [
      "Revenue and customer signals",
      "Segmentation and forecasting",
      "Inactivity risk, honestly scored",
      "Signal over noise",
    ],
    details: ["The handoff", "Sealed parcel", "Customer at the door", "Proof of delivery"],
    styleDirection: "Warm, final, quietly triumphant.",
    callouts: [
      { label: "The handoff", top: "28%", sideOffset: "8%" },
      { label: "Sealed parcel", top: "52%", sideOffset: "3%" },
      { label: "Parcel delivered", top: "74%", sideOffset: "9%" },
    ],
    panelSide: "right",
    accent: "#E35D8F",
    image: `https://images.unsplash.com/photo-1566576721346-d4a3b4eaeb55${UNSPLASH}`,
    alt: "Courier handing a delivered parcel to a customer at the door",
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


/**
 * Scroll-linked reveal (opacity + rise) driven by the intro container's
 * scroll position — no IntersectionObserver, so it also renders safely
 * in non-browser environments.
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
/* Chapter section — photo panel + frosted glass card                  */
/* ------------------------------------------------------------------ */

const ChapterSection: React.FC<{
  chapter: IntroChapter;
  containerRef: React.RefObject<HTMLElement | null>;
  sectionRef: (el: HTMLElement | null) => void;
}> = ({ chapter, containerRef, sectionRef }) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const panelRight = chapter.panelSide === "right";

  return (
    <section
      ref={sectionRef}
      id={`intro-chapter-${chapter.id}`}
      aria-label={chapter.name}
      className="relative flex min-h-screen w-full items-center px-5 py-28 sm:px-10 lg:px-16"
    >
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-2 lg:gap-14">
        <div className={panelRight ? "lg:order-2" : "lg:order-1"}>
          <PhotoPanel
            image={chapter.image}
            alt={chapter.alt}
            accent={chapter.accent}
            side={chapter.panelSide}
            callouts={chapter.callouts}
            containerRef={containerRef}
          />
        </div>

        <RevealOnScroll
          containerRef={containerRef}
          className={`${GLASS_CARD} p-6 sm:p-8 ${panelRight ? "lg:order-1" : "lg:order-2"}`}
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

          <h2 className="mt-4 text-4xl font-extrabold leading-[1.02] tracking-tight text-[#1C2029] sm:text-5xl">
            {chapter.lineOne}
            <span
              className="block bg-clip-text text-transparent"
              style={{
                backgroundImage: `linear-gradient(92deg, ${chapter.accent}, #9272E8)`,
              }}
            >
              {chapter.lineTwo}
            </span>
          </h2>

          <p
            className="mt-3 text-sm font-semibold"
            style={{ color: chapter.accent }}
          >
            {chapter.tagline}
          </p>

          <p className="mt-3.5 text-[15px] leading-relaxed text-[#3F4756]">
            {chapter.description}
          </p>

          <div className="mt-5 space-y-1.5 border-t border-[#1C2029]/[0.07] pt-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
              Journey highlights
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
                    Visible in this scene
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
  const [activeChapter, setActiveChapter] = useState(0);
  const reducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({ container: scrollRef });

  useMotionValueEvent(scrollYProgress, "change", (p) => {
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
      sectionRefs.current[idx - 1]?.scrollIntoView({ behavior, block: "start" });
    },
    [reducedMotion]
  );

  const replay = useCallback(() => jumpTo(0), [jumpTo]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Project introduction"
      className="fixed inset-0 z-[100] bg-[#F3F4F7] text-[#1C2029]"
    >
      {/* Fixed pastel-mesh stage behind the scroll layers */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 top-[-12%] h-[34rem] w-[34rem] rounded-full bg-[#9272E8]/25 blur-3xl" />
        <div className="absolute right-[-10%] top-[6%] h-[30rem] w-[30rem] rounded-full bg-[#4F83F1]/25 blur-3xl" />
        <div className="absolute bottom-[-18%] left-[32%] h-[28rem] w-[28rem] rounded-full bg-[#20BDD6]/20 blur-3xl" />
        <div className="absolute bottom-[8%] right-[14%] h-64 w-64 rounded-full bg-[#E35D8F]/15 blur-3xl" />
      </div>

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
        <span>Goods → Doorstep → Data</span>
      </div>

      {/* Scrollable editorial layers */}
      <div
        ref={scrollRef}
        className="absolute inset-0 z-10 overflow-y-auto overflow-x-hidden"
      >
        {/* Hero */}
        <section
          aria-label="Introduction"
          className="relative flex min-h-screen w-full items-center px-5 py-28 sm:px-10 lg:px-16"
        >
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-2 lg:gap-14">
            <motion.div
              initial={{ opacity: 0, y: 36 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.22, 0.8, 0.3, 1] }}
              className={`${GLASS_CARD} p-6 sm:p-9`}
            >
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.28em] text-[#5C6472]">
                The Journey
              </span>
              <h1 className="mt-4 text-5xl font-extrabold leading-[1.0] tracking-tight text-[#1C2029] sm:text-6xl">
                Crafted to
                <span className="block bg-gradient-to-r from-[#4F83F1] via-[#9272E8] to-[#20BDD6] bg-clip-text text-transparent">
                  stand out.
                </span>
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#4B5563]">
                Follow one order from warehouse shelf to doorstep — then step
                into the intelligence platform that decodes every mile of it.
              </p>
              <button
                type="button"
                onClick={() => jumpTo(1)}
                className="mt-8 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1C2029] transition hover:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F83F1]"
              >
                Scroll to explore
                <motion.span
                  animate={reducedMotion ? undefined : { y: [0, 5, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                >
                  <ArrowDown className="h-4 w-4 text-[#4F83F1]" />
                </motion.span>
              </button>
            </motion.div>

            <PhotoPanel
              image={HERO_IMAGE}
              alt="Warehouse fulfilment floor stacked with parcels ready to ship"
              accent="#4F83F1"
              side="right"
              eager
              containerRef={scrollRef}
            />
          </div>
        </section>

        {/* Five photographic chapters */}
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

        {/* Finale — all five scenes lined up in 3D */}
        <section
          ref={(el) => {
            sectionRefs.current[5] = el;
          }}
          id="intro-finale"
          aria-label="Complete journey"
          className="relative flex min-h-[115vh] w-full flex-col items-center justify-center px-5 py-28 sm:px-10"
        >
          <FinaleLineup
            progress={scrollYProgress}
            cards={CHAPTERS.map((c) => ({
              image: c.image,
              alt: c.alt,
              name: c.name,
              accent: c.accent,
            }))}
          />

          <RevealOnScroll
            containerRef={scrollRef}
            className={`${GLASS_CARD} mt-14 w-full max-w-3xl px-6 py-8 text-center sm:px-10 sm:py-10`}
          >
            <span className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#5C6472]">
              The Complete Journey
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#1C2029] sm:text-4xl">
              Five scenes.{" "}
              <span className="bg-gradient-to-r from-[#4F83F1] to-[#9272E8] bg-clip-text text-transparent">
                One journey.
              </span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#4B5563] sm:text-[15.5px]">
              Thirteen analytics modules and three machine-learning models are
              waiting behind this door — revenue, customers, delivery and
              risk, decoded live.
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
          </RevealOnScroll>
        </section>
      </div>
    </div>
  );
};

export default CinematicIntro;
