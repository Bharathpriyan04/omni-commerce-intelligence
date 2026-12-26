import React, { useRef } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";

/**
 * CinematicScene3D — the photographic 3D stage for the intro.
 *
 * Realistic delivery-journey photographs are presented as large
 * glass-framed panels with genuine 3D motion (CSS perspective +
 * framer-motion), mirroring the reference showcase choreography:
 *
 *   - each panel enters rotating on the Y axis from its chapter side,
 *     settles flat while the inner photograph parallaxes (scale +
 *     translate), then rotates away as the chapter exits,
 *   - mouse-move tilt (spring rotateX/rotateY) on every panel,
 *   - floating glass callout pills over the photograph,
 *   - a finale lineup where all five photo cards fan out in 3D
 *     perspective.
 *
 * No WebGL / three.js: the imagery itself is photographic, so it reads
 * as a cinematic film still rather than a rendered object.
 */

export interface PhotoCallout {
  label: string;
  top: string;
  sideOffset: string;
}

interface PhotoPanelProps {
  image: string;
  alt: string;
  accent: string;
  /** Side of the stage the panel occupies; it rotates in from that side. */
  side: "right" | "left";
  callouts?: PhotoCallout[];
  eager?: boolean;
  /** The intro's own scroll container, for scroll-linked transforms. */
  containerRef: React.RefObject<HTMLElement | null>;
  className?: string;
}

export const PhotoPanel: React.FC<PhotoPanelProps> = ({
  image,
  alt,
  accent,
  side,
  callouts = [],
  eager = false,
  containerRef,
  className = "",
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const dir = side === "right" ? 1 : -1;

  // Scroll choreography: rotate in -> settle -> rotate out, while the
  // photograph inside parallaxes against the frame.
  const { scrollYProgress } = useScroll({
    container: containerRef as React.RefObject<HTMLElement>,
    target: panelRef,
    offset: ["start end", "end start"],
  });
  const rotateY = useTransform(
    scrollYProgress,
    [0, 0.38, 0.62, 1],
    reducedMotion ? [0, 0, 0, 0] : [dir * 34, 0, 0, dir * -22]
  );
  const rotateX = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    reducedMotion ? [0, 0, 0] : [7, 0, -5]
  );
  const x = useTransform(
    scrollYProgress,
    [0, 0.38, 0.62, 1],
    reducedMotion ? [0, 0, 0, 0] : [dir * 90, 0, 0, dir * -60]
  );
  const scale = useTransform(
    scrollYProgress,
    [0, 0.38, 0.62, 1],
    reducedMotion ? [1, 1, 1, 1] : [0.86, 1, 1, 0.92]
  );
  const opacity = useTransform(scrollYProgress, [0, 0.16, 0.84, 1], [0.25, 1, 1, 0.35]);
  const imgScale = useTransform(
    scrollYProgress,
    [0, 1],
    reducedMotion ? [1.04, 1.04] : [1.28, 1.04]
  );
  const imgY = useTransform(
    scrollYProgress,
    [0, 1],
    reducedMotion ? ["0%", "0%"] : ["-4%", "4%"]
  );

  // Mouse-move 3D tilt on an inner layer, so it composes with the
  // scroll-driven rotation on the outer layer.
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const springX = useSpring(tiltX, { stiffness: 160, damping: 18, mass: 0.6 });
  const springY = useSpring(tiltY, { stiffness: 160, damping: 18, mass: 0.6 });

  const onMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    tiltY.set(px * 14);
    tiltX.set(py * -10);
  };
  const onMouseLeave = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  return (
    <div
      ref={panelRef}
      className={`relative ${className}`}
      style={{ perspective: 1400 }}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    >
      {/* Accent aura behind the glass frame */}
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-[40px] opacity-45 blur-3xl"
        style={{
          background: `radial-gradient(60% 60% at 50% 45%, ${accent}55, transparent 70%)`,
        }}
      />
      <motion.div
        style={{ rotateY, rotateX, x, scale, opacity, transformStyle: "preserve-3d" }}
        className="relative"
      >
        <motion.div
          style={{
            rotateX: springX,
            rotateY: springY,
            transformStyle: "preserve-3d",
          }}
          className="relative overflow-hidden rounded-[28px] border border-white/85 bg-white/40 p-2 shadow-[0_36px_90px_-24px_rgba(35,45,68,0.45)] backdrop-blur-xl"
        >
          <div className="relative overflow-hidden rounded-[22px]">
            <motion.img
              src={image}
              alt={alt}
              loading={eager ? "eager" : "lazy"}
              style={{ scale: imgScale, y: imgY }}
              className="aspect-[4/3] w-full object-cover will-change-transform sm:aspect-[16/11]"
              draggable={false}
            />
            {/* Cinematic grade + glass sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1C2029]/35 via-transparent to-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/25 via-transparent to-transparent"
            />
            <span
              aria-hidden="true"
              className="absolute bottom-4 left-4 h-1.5 w-14 rounded-full"
              style={{ backgroundColor: accent, transform: "translateZ(40px)" }}
            />
          </div>

          {/* Floating glass callouts, lifted toward the viewer */}
          {callouts.map((c) => (
            <span
              key={c.label}
              aria-hidden="true"
              className="pointer-events-none absolute hidden items-center gap-2 rounded-full border border-white/85 bg-white/62 px-3 py-1.5 text-[11px] font-medium text-[#2A303E] shadow-[0_10px_28px_rgba(35,45,68,0.18)] backdrop-blur-md lg:inline-flex"
              style={{
                top: c.top,
                [side === "right" ? "left" : "right"]: c.sideOffset,
                transform: "translateZ(70px)",
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: accent }}
              />
              {c.label}
            </span>
          ))}
        </motion.div>
      </motion.div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Finale lineup — all five photo cards fanned in 3D perspective      */
/* ------------------------------------------------------------------ */

export interface LineupCard {
  image: string;
  alt: string;
  name: string;
  accent: string;
}

const LINEUP_POSE = [
  { rotateY: 38, rotateZ: -5, x: -46, y: 26, z: -120 },
  { rotateY: 19, rotateZ: -2.5, x: -22, y: 8, z: -50 },
  { rotateY: 0, rotateZ: 0, x: 0, y: -10, z: 40 },
  { rotateY: -19, rotateZ: 2.5, x: 22, y: 8, z: -50 },
  { rotateY: -38, rotateZ: 5, x: 46, y: 26, z: -120 },
];

export const FinaleLineup: React.FC<{
  cards: LineupCard[];
  progress: MotionValue<number>;
}> = ({ cards, progress }) => {
  const reducedMotion = useReducedMotion();
  // The fan opens as the finale scrolls into view (progress 0.8 -> 0.97).
  const spread = useTransform(progress, [0.8, 0.97], [0.25, 1]);
  const groupRotateY = useTransform(
    progress,
    [0.8, 0.97],
    reducedMotion ? [0, 0] : [-10, 0]
  );

  return (
    <div
      className="relative mx-auto flex w-full max-w-6xl items-center justify-center"
      style={{ perspective: 1600 }}
      aria-hidden="true"
    >
      <motion.div
        className="flex items-center justify-center"
        style={{ rotateY: groupRotateY, transformStyle: "preserve-3d" }}
      >
        {cards.map((card, i) => (
          <LineupCardView
            key={card.name}
            card={card}
            pose={LINEUP_POSE[i] ?? LINEUP_POSE[2]}
            spread={spread}
            index={i}
            reducedMotion={Boolean(reducedMotion)}
          />
        ))}
      </motion.div>
    </div>
  );
};

const LineupCardView: React.FC<{
  card: LineupCard;
  pose: (typeof LINEUP_POSE)[number];
  spread: MotionValue<number>;
  index: number;
  reducedMotion: boolean;
}> = ({ card, pose, spread, index, reducedMotion }) => {
  const x = useTransform(spread, (s) => (reducedMotion ? 0 : pose.x * s));
  const y = useTransform(spread, (s) => (reducedMotion ? 0 : pose.y * s));
  const rotateY = useTransform(spread, (s) => (reducedMotion ? 0 : pose.rotateY * s));
  const rotateZ = useTransform(spread, (s) => (reducedMotion ? 0 : pose.rotateZ * s));

  return (
    <motion.figure
      style={{
        x,
        y,
        rotateY,
        rotateZ,
        z: pose.z,
        transformStyle: "preserve-3d",
        zIndex: index === 2 ? 30 : 20 - Math.abs(index - 2),
      }}
      whileHover={reducedMotion ? undefined : { y: -22, scale: 1.05, zIndex: 40 }}
      transition={{ type: "spring", stiffness: 220, damping: 20 }}
      className={`relative w-[31vw] max-w-[240px] shrink-0 overflow-hidden rounded-[24px] border border-white/85 bg-white/45 p-1.5 shadow-[0_30px_70px_-20px_rgba(35,45,68,0.5)] backdrop-blur-xl sm:w-[19vw] ${
        index > 0 ? "-ml-[7vw] sm:-ml-[3.5vw]" : ""
      }`}
    >
      <img
        src={card.image}
        alt=""
        loading="lazy"
        draggable={false}
        className="aspect-[3/4] w-full rounded-[19px] object-cover"
      />
      <figcaption className="flex items-center gap-1.5 px-2 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#2A303E] sm:text-[11px]">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: card.accent }}
        />
        <span className="truncate">{card.name}</span>
      </figcaption>
    </motion.figure>
  );
};
