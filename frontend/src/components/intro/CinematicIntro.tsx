import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowRight, ChevronDown, X } from "lucide-react";

/**
 * CinematicIntro — a full-screen, scroll-driven prelude shown once per
 * session before the dashboard. It is purely presentational: the dashboard
 * renders underneath it unchanged, and entering/skipping simply unmounts
 * this overlay.
 */

interface IntroScene {
  eyebrow: string;
  lineOne: string;
  lineTwo: string;
  subcopy: string;
  chips: string[];
  image: string;
  alt: string;
}

const UNSPLASH = "?q=80&w=1920&auto=format&fit=crop";

const SCENES: IntroScene[] = [
  {
    eyebrow: "01 // THE GOODS",
    lineOne: "Every order",
    lineTwo: "has a journey",
    subcopy:
      "It begins in the aisles — thousands of products waiting for a name, a city, a doorstep.",
    chips: ["Olist marketplace", "Brazil // 2016–2018"],
    image: `https://images.unsplash.com/photo-1553413077-190dd305871c${UNSPLASH}`,
    alt: "Long warehouse aisle stacked with goods on tall shelves",
  },
  {
    eyebrow: "02 // FULFILMENT",
    lineOne: "Picked. Packed.",
    lineTwo: "Dispatched.",
    subcopy:
      "Sellers confirm, boxes are sealed, labels are printed — the clock starts ticking.",
    chips: ["Seller network", "Order confirmed"],
    image: `https://images.unsplash.com/photo-1616401784845-180882ba9ba8${UNSPLASH}`,
    alt: "Orange forklift moving pallets inside a fulfilment warehouse",
  },
  {
    eyebrow: "03 // LAST MILE",
    lineOne: "Thousands of orders",
    lineTwo: "on the move",
    subcopy:
      "Vans loaded floor to ceiling, every parcel carrying a promise and a deadline.",
    chips: ["Freight in transit", "Delivery window open"],
    image: `https://images.unsplash.com/photo-1580674285054-bed31e145f59${UNSPLASH}`,
    alt: "Delivery van packed full of cardboard parcels",
  },
  {
    eyebrow: "04 // THE DELIVERY",
    lineOne: "Across Brazil",
    lineTwo: "to every door",
    subcopy:
      "Through dusk traffic and unfamiliar streets, the last mile is where trust is won or lost.",
    chips: ["City routes", "Doorstep bound"],
    image: `https://images.unsplash.com/photo-1519501025264-65ba15a82390${UNSPLASH}`,
    alt: "City street at dusk with glowing lights and traffic",
  },
  {
    eyebrow: "05 // THE INTELLIGENCE",
    lineOne: "Delivered.",
    lineTwo: "Now decode it.",
    subcopy:
      "Thirteen analytics modules and three machine-learning models are waiting on the other side.",
    chips: ["Revenue // Customers // ML", "Signal over noise"],
    image: `https://images.unsplash.com/photo-1566576721346-d4a3b4eaeb55${UNSPLASH}`,
    alt: "Courier handing a delivered parcel to a customer at the door",
  },
];

interface SceneProps {
  scene: IntroScene;
  index: number;
  containerRef: React.RefObject<HTMLDivElement>;
  isLast: boolean;
  onEnter: () => void;
}

const Scene: React.FC<SceneProps> = ({ scene, index, containerRef, isLast, onEnter }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    container: containerRef,
    offset: ["start end", "end start"],
  });

  // Scroll-driven parallax: the photograph slowly settles from a push-in
  // while drifting against the scroll, and the copy fades at the edges.
  const imageScale = useTransform(scrollYProgress, [0, 1], [1.18, 1.02]);
  const imageY = useTransform(scrollYProgress, [0, 1], ["-5%", "5%"]);
  const copyY = useTransform(scrollYProgress, [0, 1], [70, -70]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.28, 0.72, 1], [0, 1, 1, 0]);
  const glowOpacity = useTransform(scrollYProgress, [0, 0.5, 1], [0.15, 0.55, 0.15]);

  // Mouse-move 3D tilt on the headline block.
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(useTransform(tiltY, [-0.5, 0.5], [7, -7]), {
    stiffness: 140,
    damping: 18,
  });
  const rotateY = useSpring(useTransform(tiltX, [-0.5, 0.5], [-9, 9]), {
    stiffness: 140,
    damping: 18,
  });

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      if (reduceMotion) return;
      const rect = event.currentTarget.getBoundingClientRect();
      tiltX.set((event.clientX - rect.left) / rect.width - 0.5);
      tiltY.set((event.clientY - rect.top) / rect.height - 0.5);
    },
    [reduceMotion, tiltX, tiltY]
  );

  const handleMouseLeave = useCallback(() => {
    tiltX.set(0);
    tiltY.set(0);
  }, [tiltX, tiltY]);

  return (
    <section
      ref={sectionRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex h-full min-h-full snap-start items-end overflow-hidden"
      aria-label={scene.eyebrow}
    >
      {/* Full-bleed photograph with parallax */}
      <motion.img
        src={scene.image}
        alt={scene.alt}
        loading={index === 0 ? "eager" : "lazy"}
        style={reduceMotion ? undefined : { scale: imageScale, y: imageY }}
        className="absolute inset-0 h-[112%] w-full object-cover will-change-transform"
      />

      {/* Cinematic grade: dark falloff, ember glow, fine HUD grid */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0c0906] via-[#0c0906]/45 to-[#0c0906]/20" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0c0906]/80 via-transparent to-transparent" />
      <motion.div
        style={{ opacity: glowOpacity }}
        className="absolute inset-0"
        aria-hidden="true"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 22% 88%, rgba(249,115,22,0.38), rgba(249,115,22,0) 62%)",
          }}
        />
      </motion.div>
      <div
        className="absolute inset-0 opacity-[0.13]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(247,234,217,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(247,234,217,0.5) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
        aria-hidden="true"
      />

      {/* Giant scene numeral */}
      <span
        className="pointer-events-none absolute right-4 top-20 select-none font-mono text-[26vw] font-bold leading-none text-transparent lg:right-10 lg:text-[19rem]"
        style={{ WebkitTextStroke: "1px rgba(247,234,217,0.22)" }}
        aria-hidden="true"
      >
        {String(index + 1).padStart(2, "0")}
      </span>

      {/* Copy block */}
      <motion.div
        style={reduceMotion ? undefined : { y: copyY, opacity: copyOpacity }}
        className="relative z-10 w-full px-6 pb-28 pt-32 sm:px-10 lg:px-16"
      >
        <div style={{ perspective: 1100 }}>
          <motion.div
            style={
              reduceMotion
                ? undefined
                : { rotateX, rotateY, transformStyle: "preserve-3d" }
            }
            className="max-w-5xl will-change-transform"
          >
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.42em] text-orange-400">
              {scene.eyebrow}
            </p>
            <h2
              className="mt-5 text-[13.5vw] font-black uppercase leading-[0.88] tracking-tight text-[#f7ead9] sm:text-7xl lg:text-8xl xl:text-9xl"
              style={{ fontVariationSettings: '"wdth" 80' }}
            >
              <span className="block">{scene.lineOne}</span>
              <span className="block bg-gradient-to-r from-orange-500 via-amber-400 to-orange-300 bg-clip-text text-transparent">
                {scene.lineTwo}
              </span>
            </h2>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#e8dcc8]/85 sm:text-lg">
              {scene.subcopy}
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              {scene.chips.map((chip) => (
                <span
                  key={chip}
                  className="border border-[#f7ead9]/25 bg-black/45 px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-[#f7ead9]/90 backdrop-blur-sm"
                >
                  {chip}
                </span>
              ))}
            </div>

            {isLast && (
              <div className="mt-10 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={onEnter}
                  className="group inline-flex items-center gap-3 bg-orange-500 px-9 py-4 font-mono text-sm font-bold uppercase tracking-[0.24em] text-[#160b02] shadow-[0_0_44px_rgba(249,115,22,0.45)] transition-colors hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0906]"
                >
                  Enter dashboard
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </button>
                <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#f7ead9]/60">
                  Press Esc to skip
                </span>
              </div>
            )}
          </motion.div>
        </div>
      </motion.div>

      {/* Scroll cue on the opening scene */}
      {index === 0 && (
        <div className="absolute bottom-24 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.42em] text-[#f7ead9]/75">
            Scroll
          </span>
          <motion.span
            animate={reduceMotion ? undefined : { y: [0, 9, 0], opacity: [0.45, 1, 0.45] }}
            transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
          >
            <ChevronDown className="h-5 w-5 text-orange-400" />
          </motion.span>
        </div>
      )}
    </section>
  );
};

interface CinematicIntroProps {
  onEnter: () => void;
  onSkip: () => void;
}

export const CinematicIntro: React.FC<CinematicIntroProps> = ({ onEnter, onSkip }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [sceneNumber, setSceneNumber] = useState(1);

  const { scrollYProgress } = useScroll({ container: containerRef });
  const progressScaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 26 });

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    const next = Math.min(SCENES.length, Math.max(1, Math.round(value * (SCENES.length - 1)) + 1));
    setSceneNumber((current) => (current === next ? current : next));
  });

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
      {/* Scrollable scene reel */}
      <div
        ref={containerRef}
        tabIndex={-1}
        className="h-full snap-y snap-mandatory overflow-y-auto scroll-smooth outline-none"
      >
        {SCENES.map((scene, index) => (
          <Scene
            key={scene.eyebrow}
            scene={scene}
            index={index}
            containerRef={containerRef}
            isLast={index === SCENES.length - 1}
            onEnter={onEnter}
          />
        ))}
      </div>

      {/* Fixed HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-6 py-5 sm:px-10 lg:px-16">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.38em] text-[#f7ead9]">
          Omni <span className="text-orange-400">//</span> Commerce
        </p>
        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto inline-flex items-center gap-2 border border-[#f7ead9]/30 bg-black/45 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.26em] text-[#f7ead9] backdrop-blur-sm transition-colors hover:border-orange-400 hover:text-orange-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          Skip intro
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-6 pb-6 sm:px-10 lg:px-16">
        <div className="mb-3 flex items-end justify-between font-mono text-[10px] font-semibold uppercase tracking-[0.34em] text-[#f7ead9]/70">
          <span>
            Scene {String(sceneNumber).padStart(2, "0")} / {String(SCENES.length).padStart(2, "0")}
          </span>
          <span className="hidden sm:inline">Goods → Doorstep → Data</span>
        </div>
        <div className="h-[3px] w-full bg-[#f7ead9]/15">
          <motion.div
            style={{ scaleX: progressScaleX }}
            className="h-full origin-left bg-gradient-to-r from-orange-600 via-orange-400 to-amber-300"
          />
        </div>
      </div>
    </motion.div>
  );
};

export default CinematicIntro;
