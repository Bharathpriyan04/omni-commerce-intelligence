import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";

/**
 * CinematicScene3D — procedural 3D stage for the intro, modelled on the
 * reference showcase mechanics: one fixed full-viewport canvas behind the
 * scroll layers, a scrubbed progress ref (0 -> 1, no React renders per
 * frame), damped in useFrame. Each of the five delivery-journey objects
 * enters from depth/side, rotates through its chapter on alternating sides,
 * exits shrinking, and all five line up together for the finale while the
 * camera dollies out.
 *
 * No GLB assets and no new dependencies: every object is built from
 * primitives with standard materials, lit by an ambient + directional key
 * + ember point light over a soft radial shadow disc.
 */

export interface CinematicScene3DProps {
  progressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
  isMobile: boolean;
  onReady?: () => void;
}

/** Master scroll timeline, mirroring the reference showcase segments. */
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

/** Object side per chapter (card sits opposite), alternating like the reference. */
const CHAPTER_SIDES = [1, -1, 1, -1, 1] as const;

/** Finale lineup: journey order left -> right. */
const LINEUP: { position: [number, number, number]; rotationY: number; scale: number }[] = [
  { position: [-2.95, -0.12, -0.35], rotationY: 0.3, scale: 0.52 },
  { position: [-1.5, -0.18, 0.25], rotationY: 0.15, scale: 0.5 },
  { position: [0, -0.2, 0.45], rotationY: -0.1, scale: 0.52 },
  { position: [1.55, -0.14, 0.2], rotationY: -0.2, scale: 0.5 },
  { position: [2.95, -0.16, -0.3], rotationY: -0.35, scale: 0.54 },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Soft radial floor shadow texture generated in memory (no shadow maps). */
function useSoftShadowTexture() {
  return useMemo(() => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.04,
        size / 2,
        size / 2,
        size * 0.5
      );
      grad.addColorStop(0, "rgba(0, 0, 0, 0.55)");
      grad.addColorStop(0.45, "rgba(0, 0, 0, 0.22)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);
}

/* ------------------------------------------------------------------ */
/* Primitive helpers                                                   */
/* ------------------------------------------------------------------ */

interface BoxProps {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  rotation?: [number, number, number];
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

const Box: React.FC<BoxProps> = ({
  position,
  size,
  color,
  rotation,
  roughness = 0.72,
  metalness = 0.05,
  emissive,
  emissiveIntensity = 0,
}) => (
  <mesh position={position} rotation={rotation}>
    <boxGeometry args={size} />
    <meshStandardMaterial
      color={color}
      roughness={roughness}
      metalness={metalness}
      emissive={emissive ?? "#000000"}
      emissiveIntensity={emissiveIntensity}
    />
  </mesh>
);

interface WheelProps {
  position: [number, number, number];
  radius?: number;
  width?: number;
}

const Wheel: React.FC<WheelProps> = ({ position, radius = 0.17, width = 0.12 }) => (
  <group position={position}>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[radius, radius, width, 24]} />
      <meshStandardMaterial color="#17130f" roughness={0.9} metalness={0.05} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[radius * 0.45, radius * 0.45, width + 0.015, 18]} />
      <meshStandardMaterial color="#8a7a63" roughness={0.45} metalness={0.55} />
    </mesh>
  </group>
);

/** A cardboard parcel with a tape stripe and a pale shipping label. */
const Parcel: React.FC<{
  position: [number, number, number];
  size: [number, number, number];
  tone?: string;
  rotationY?: number;
}> = ({ position, size, tone = "#b07b45", rotationY = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <Box position={[0, 0, 0]} size={size} color={tone} roughness={0.88} />
    <Box
      position={[0, size[1] / 2 + 0.004, 0]}
      size={[size[0] * 0.22, 0.008, size[2] + 0.004]}
      color="#8a5a30"
      roughness={0.6}
    />
    <Box
      position={[size[0] * 0.18, 0, size[2] / 2 + 0.004]}
      size={[size[0] * 0.34, size[1] * 0.42, 0.008]}
      color="#f3e7d3"
      roughness={0.55}
    />
  </group>
);

const CARDBOARD_TONES = ["#b07b45", "#a06a38", "#c08a52", "#96622f", "#b9854e"];

/* ------------------------------------------------------------------ */
/* Chapter objects (each ~2.2 world units tall, centred on origin)     */
/* ------------------------------------------------------------------ */

/** 01 — Warehouse shelving unit stacked with parcels. */
const ShelvingUnit: React.FC = () => {
  const rows = useMemo(() => {
    const levels = [-0.82, -0.28, 0.26, 0.8];
    return levels.map((y, level) =>
      [-0.58, -0.2, 0.19, 0.57].map((x, i) => ({
        x: x + ((level + i) % 3) * 0.015,
        y: y + 0.19,
        w: 0.32 + ((level * 4 + i) % 3) * 0.035,
        h: 0.34 + ((level + i * 2) % 3) * 0.04,
        tone: CARDBOARD_TONES[(level * 4 + i) % CARDBOARD_TONES.length],
      }))
    );
  }, []);

  return (
    <group>
      {/* Uprights */}
      {[-0.88, 0.88].map((x) =>
        [-0.3, 0.3].map((z) => (
          <Box
            key={`${x}-${z}`}
            position={[x, 0, z]}
            size={[0.09, 2.3, 0.09]}
            color="#2e3a47"
            roughness={0.45}
            metalness={0.6}
          />
        ))
      )}
      {/* Ember shelf beams + decks */}
      {[-1.02, -0.48, 0.06, 0.6, 1.12].map((y) => (
        <group key={y}>
          <Box position={[0, y, 0.31]} size={[1.85, 0.09, 0.07]} color="#e85d04" roughness={0.5} metalness={0.35} />
          <Box position={[0, y, -0.31]} size={[1.85, 0.09, 0.07]} color="#c24e02" roughness={0.5} metalness={0.35} />
          <Box position={[0, y - 0.03, 0]} size={[1.8, 0.035, 0.62]} color="#4a3a28" roughness={0.8} />
        </group>
      ))}
      {/* Parcels on every level */}
      {rows.flatMap((row, level) =>
        row.map((box, i) => (
          <Parcel
            key={`${level}-${i}`}
            position={[box.x, box.y, (i % 2 === 0 ? 0.02 : -0.04)]}
            size={[box.w, box.h, 0.46]}
            tone={box.tone}
          />
        ))
      )}
    </group>
  );
};

/** 02 — Pallet stack beside a simplified orange forklift. */
const ForkliftScene: React.FC = () => (
  <group>
    {/* Pallet with stacked parcels (left) */}
    <group position={[-0.72, -1.02, 0.05]}>
      {[-0.34, -0.12, 0.12, 0.34].map((z) => (
        <Box key={z} position={[0, 0.03, z]} size={[0.95, 0.05, 0.13]} color="#8a6238" roughness={0.9} />
      ))}
      {[-0.4, 0, 0.4].map((x) => (
        <Box key={x} position={[x, -0.03, 0]} size={[0.12, 0.07, 0.8]} color="#75522c" roughness={0.9} />
      ))}
      <Parcel position={[-0.22, 0.3, 0]} size={[0.44, 0.42, 0.6]} tone="#b07b45" />
      <Parcel position={[0.26, 0.27, 0.04]} size={[0.4, 0.36, 0.55]} tone="#a06a38" rotationY={0.06} />
      <Parcel position={[0.02, 0.72, 0]} size={[0.52, 0.4, 0.58]} tone="#c08a52" rotationY={-0.05} />
      <Parcel position={[0.05, 1.1, 0.02]} size={[0.42, 0.34, 0.5]} tone="#96622f" />
    </group>

    {/* Forklift (right, forks reaching toward the pallet) */}
    <group position={[0.62, -0.62, 0]}>
      {/* Body + counterweight */}
      <Box position={[0.18, 0.05, 0]} size={[0.95, 0.52, 0.62]} color="#f06414" roughness={0.42} metalness={0.25} />
      <Box position={[0.62, 0.12, 0]} size={[0.28, 0.66, 0.6]} color="#d9540a" roughness={0.45} metalness={0.25} />
      <Box position={[0.18, 0.36, 0]} size={[0.7, 0.1, 0.56]} color="#2b2118" roughness={0.7} />
      {/* Seat + steering hint */}
      <Box position={[0.38, 0.52, 0]} size={[0.34, 0.09, 0.4]} color="#1d1712" roughness={0.85} />
      <Box position={[0.55, 0.72, 0]} size={[0.09, 0.42, 0.4]} color="#1d1712" roughness={0.85} />
      {/* Overhead guard */}
      {[
        [-0.12, -0.27],
        [-0.12, 0.27],
        [0.62, -0.27],
        [0.62, 0.27],
      ].map(([x, z]) => (
        <Box key={`${x}-${z}`} position={[x, 0.82, z]} size={[0.06, 0.95, 0.06]} color="#33261a" roughness={0.5} metalness={0.5} />
      ))}
      <Box position={[0.25, 1.32, 0]} size={[0.92, 0.07, 0.64]} color="#33261a" roughness={0.5} metalness={0.5} />
      {/* Mast + carriage + forks */}
      {[-0.26, 0.26].map((z) => (
        <Box key={z} position={[-0.38, 0.62, z]} size={[0.09, 1.85, 0.09]} color="#3a2c1e" roughness={0.45} metalness={0.6} />
      ))}
      <Box position={[-0.38, 1.52, 0]} size={[0.08, 0.1, 0.6]} color="#3a2c1e" roughness={0.45} metalness={0.6} />
      <Box position={[-0.42, 0.18, 0]} size={[0.07, 0.5, 0.58]} color="#57432c" roughness={0.5} metalness={0.55} />
      {[-0.19, 0.19].map((z) => (
        <Box key={z} position={[-0.78, -0.32, z]} size={[0.72, 0.045, 0.11]} color="#6b5638" roughness={0.4} metalness={0.65} />
      ))}
      {/* Wheels */}
      <Wheel position={[-0.18, -0.38, 0.34]} radius={0.21} />
      <Wheel position={[-0.18, -0.38, -0.34]} radius={0.21} />
      <Wheel position={[0.55, -0.42, 0.32]} radius={0.16} />
      <Wheel position={[0.55, -0.42, -0.32]} radius={0.16} />
      {/* Beacon */}
      <mesh position={[0.25, 1.42, 0]}>
        <sphereGeometry args={[0.055, 16, 16]} />
        <meshStandardMaterial color="#ffb020" emissive="#ff9500" emissiveIntensity={2.4} roughness={0.3} />
      </mesh>
    </group>
  </group>
);

/** 03 — Delivery van with ember stripe and glowing headlights. */
const DeliveryVan: React.FC = () => (
  <group>
    {/* Cargo body */}
    <Box position={[-0.42, 0.22, 0]} size={[1.65, 1.42, 1.08]} color="#e8ddcb" roughness={0.38} metalness={0.18} />
    <Box position={[-0.42, 0.02, 0.545]} size={[1.66, 0.2, 0.012]} color="#f06414" roughness={0.45} />
    <Box position={[-0.42, 0.02, -0.545]} size={[1.66, 0.2, 0.012]} color="#f06414" roughness={0.45} />
    <Box position={[-0.42, 0.62, 0.545]} size={[1.1, 0.34, 0.012]} color="#241a10" roughness={0.6} />
    <Box position={[-1.26, 0.22, 0]} size={[0.03, 1.3, 0.98]} color="#cfc0a6" roughness={0.5} />
    {/* Cab */}
    <Box position={[0.72, -0.08, 0]} size={[0.72, 0.82, 1.02]} color="#ded0b8" roughness={0.4} metalness={0.18} />
    <Box
      position={[0.86, 0.42, 0]}
      size={[0.62, 0.52, 0.96]}
      color="#1c2b38"
      roughness={0.16}
      metalness={0.65}
      rotation={[0, 0, -0.32]}
    />
    <Box position={[0.58, 0.52, 0]} size={[0.55, 0.09, 1.0]} color="#e8ddcb" roughness={0.4} />
    <Box position={[1.1, -0.32, 0]} size={[0.14, 0.34, 1.04]} color="#2b2118" roughness={0.65} />
    {/* Headlights */}
    {[-0.34, 0.34].map((z) => (
      <mesh key={z} position={[1.18, -0.18, z]}>
        <sphereGeometry args={[0.075, 16, 16]} />
        <meshStandardMaterial color="#ffe6b0" emissive="#ffc45e" emissiveIntensity={3.2} roughness={0.25} />
      </mesh>
    ))}
    {/* Wheels + arches */}
    <Wheel position={[-0.85, -0.72, 0.52]} radius={0.24} width={0.14} />
    <Wheel position={[-0.85, -0.72, -0.52]} radius={0.24} width={0.14} />
    <Wheel position={[0.78, -0.72, 0.52]} radius={0.24} width={0.14} />
    <Wheel position={[0.78, -0.72, -0.52]} radius={0.24} width={0.14} />
    {/* Parcels peeking at the rear doors */}
    <Parcel position={[-1.32, -0.62, 0.22]} size={[0.34, 0.34, 0.4]} tone="#b07b45" rotationY={0.2} />
  </group>
);

/** 04 — Dusk city block with lit windows, road and streetlights. */
const CityBlock: React.FC = () => {
  const buildings = useMemo(
    () =>
      [
        { x: -0.95, z: -0.45, w: 0.55, h: 1.9, d: 0.55, tone: "#232c38" },
        { x: -0.38, z: -0.55, w: 0.5, h: 2.35, d: 0.5, tone: "#1b232f" },
        { x: 0.22, z: -0.5, w: 0.58, h: 1.65, d: 0.55, tone: "#27313f" },
        { x: 0.82, z: -0.42, w: 0.52, h: 2.1, d: 0.5, tone: "#202936" },
        { x: -0.68, z: 0.08, w: 0.46, h: 1.25, d: 0.46, tone: "#2a3442" },
        { x: 0.55, z: 0.05, w: 0.48, h: 1.4, d: 0.46, tone: "#242e3c" },
      ].map((b, bi) => ({
        ...b,
        windows: Array.from({ length: 28 }, (_, i) => {
          const col = i % 4;
          const row = Math.floor(i / 4);
          const lit = (bi * 7 + i * 3) % 5 !== 0;
          return {
            x: b.x - b.w / 2 + 0.1 + col * ((b.w - 0.2) / 3),
            y: -0.95 + 0.22 + row * ((b.h - 0.4) / 6),
            lit,
            warm: (bi + i) % 3 !== 0,
          };
        }).filter((w) => w.y < -0.95 + b.h - 0.12),
      })),
    []
  );

  return (
    <group>
      {buildings.map((b, i) => (
        <group key={i}>
          <Box
            position={[b.x, -0.95 + b.h / 2, b.z]}
            size={[b.w, b.h, b.d]}
            color={b.tone}
            roughness={0.62}
            metalness={0.22}
          />
          {b.windows.map((w, wi) => (
            <Box
              key={wi}
              position={[w.x, w.y, b.z + b.d / 2 + 0.006]}
              size={[0.055, 0.075, 0.012]}
              color={w.lit ? (w.warm ? "#ffd9a0" : "#bcd6ff") : "#141a22"}
              emissive={w.lit ? (w.warm ? "#ffb84d" : "#7fb0ff") : "#000000"}
              emissiveIntensity={w.lit ? 1.7 : 0}
              roughness={0.35}
            />
          ))}
        </group>
      ))}
      {/* Road strip with centre dashes */}
      <Box position={[0, -1.0, 0.52]} size={[2.5, 0.07, 0.62]} color="#191411" roughness={0.92} />
      {[-1.0, -0.6, -0.2, 0.2, 0.6, 1.0].map((x) => (
        <Box
          key={x}
          position={[x, -0.958, 0.52]}
          size={[0.22, 0.012, 0.045]}
          color="#f5c86e"
          emissive="#f5a623"
          emissiveIntensity={0.55}
        />
      ))}
      {/* Streetlights */}
      {[-0.85, 0.85].map((x) => (
        <group key={x} position={[x, -0.96, 0.78]}>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 1.1, 10]} />
            <meshStandardMaterial color="#3a332a" roughness={0.5} metalness={0.6} />
          </mesh>
          <mesh position={[0, 1.13, 0]}>
            <sphereGeometry args={[0.065, 16, 16]} />
            <meshStandardMaterial color="#ffe2ae" emissive="#ffb84d" emissiveIntensity={3.4} roughness={0.25} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/** 05 — House facade with lit window and a parcel at the doorstep. */
const DoorstepHouse: React.FC = () => (
  <group>
    {/* Walls */}
    <Box position={[0, -0.28, 0]} size={[1.7, 1.45, 1.05]} color="#d9c6a8" roughness={0.82} />
    <Box position={[0, -0.95, 0.1]} size={[1.95, 0.14, 1.3]} color="#8a6a48" roughness={0.9} />
    {/* Pitched roof: two slanted slabs + ridge */}
    <Box
      position={[-0.47, 0.68, 0]}
      size={[1.12, 0.09, 1.28]}
      color="#7a3b1e"
      roughness={0.78}
      rotation={[0, 0, 0.62]}
    />
    <Box
      position={[0.47, 0.68, 0]}
      size={[1.12, 0.09, 1.28]}
      color="#8a4524"
      roughness={0.78}
      rotation={[0, 0, -0.62]}
    />
    <Box position={[0, 1.0, 0]} size={[0.16, 0.1, 1.3]} color="#5f2c14" roughness={0.8} />
    {/* Chimney */}
    <Box position={[0.52, 0.92, -0.25]} size={[0.2, 0.5, 0.2]} color="#9a5a40" roughness={0.85} />
    {/* Door + frame + knob */}
    <Box position={[-0.38, -0.5, 0.535]} size={[0.46, 0.95, 0.04]} color="#4a2c17" roughness={0.7} />
    <Box position={[-0.38, -0.5, 0.56]} size={[0.36, 0.85, 0.03]} color="#b34a12" roughness={0.55} />
    <mesh position={[-0.24, -0.5, 0.59]}>
      <sphereGeometry args={[0.035, 14, 14]} />
      <meshStandardMaterial color="#f5c86e" emissive="#f5a623" emissiveIntensity={0.7} roughness={0.3} metalness={0.6} />
    </mesh>
    {/* Lit window with cross frame */}
    <Box
      position={[0.42, -0.28, 0.535]}
      size={[0.52, 0.56, 0.04]}
      color="#ffd9a0"
      emissive="#ffb84d"
      emissiveIntensity={1.5}
      roughness={0.3}
    />
    <Box position={[0.42, -0.28, 0.56]} size={[0.045, 0.56, 0.02]} color="#4a2c17" />
    <Box position={[0.42, -0.28, 0.56]} size={[0.52, 0.045, 0.02]} color="#4a2c17" />
    {/* Porch light */}
    <mesh position={[-0.38, 0.12, 0.6]}>
      <sphereGeometry args={[0.05, 14, 14]} />
      <meshStandardMaterial color="#ffe2ae" emissive="#ffb84d" emissiveIntensity={3.2} roughness={0.25} />
    </mesh>
    {/* Doorstep + delivered parcel */}
    <Box position={[-0.38, -0.99, 0.72]} size={[0.7, 0.09, 0.42]} color="#6e5638" roughness={0.9} />
    <Parcel position={[-0.38, -0.76, 0.74]} size={[0.42, 0.36, 0.36]} tone="#c08a52" rotationY={0.12} />
    <Parcel position={[0.55, -0.83, 0.68]} size={[0.34, 0.28, 0.32]} tone="#a06a38" rotationY={-0.18} />
  </group>
);

const CHAPTER_OBJECTS: React.FC[] = [
  ShelvingUnit,
  ForkliftScene,
  DeliveryVan,
  CityBlock,
  DoorstepHouse,
];

/* ------------------------------------------------------------------ */
/* Choreography (mirrors the reference ProductScene)                   */
/* ------------------------------------------------------------------ */

const SceneContents: React.FC<{
  progressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}> = ({ progressRef, reducedMotion }) => {
  const { camera, size } = useThree();
  const groupRefs = useRef<(THREE.Group | null)[]>([null, null, null, null, null]);
  const smoothProgressRef = useRef(0);
  const shadowTex = useSoftShadowTexture();

  useEffect(() => {
    return () => {
      shadowTex.dispose();
    };
  }, [shadowTex]);

  const isMobile = size.width < 768;
  const isTablet = size.width >= 768 && size.width < 1120;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    smoothProgressRef.current = THREE.MathUtils.damp(
      smoothProgressRef.current,
      progressRef.current,
      reducedMotion ? 18 : 7.5,
      dt
    );
    const p = smoothProgressRef.current;
    const elapsed = reducedMotion ? 0 : state.clock.elapsedTime;

    const { heroEnd, chapters, finaleStart } = TIMELINE;
    const finaleT = smoothstep(finaleStart, 0.96, p);

    const baseCamZ = isMobile ? 7.4 : isTablet ? 6.2 : 5.45;
    const finaleCamZ = isMobile ? 10.2 : isTablet ? 8.8 : 7.6;
    camera.position.z = THREE.MathUtils.damp(
      camera.position.z,
      THREE.MathUtils.lerp(baseCamZ, finaleCamZ, finaleT),
      6,
      dt
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      THREE.MathUtils.lerp(0.16, 0.3, finaleT),
      6,
      dt
    );
    camera.lookAt(0, 0, 0);

    for (let idx = 0; idx < CHAPTER_OBJECTS.length; idx++) {
      const grp = groupRefs.current[idx];
      if (!grp) continue;

      const ch = chapters[idx];
      const side = CHAPTER_SIDES[idx];
      const sideX = isMobile ? 0 : side * (isTablet ? 0.95 : 1.42);
      const baseY = isMobile ? 0.62 : 0.08;

      const idleFloat =
        idx === 0 && p < heroEnd ? Math.sin(elapsed * 1.1) * 0.05 * (1 - p / heroEnd) : 0;
      const idleYaw =
        idx === 0 && p < heroEnd ? Math.sin(elapsed * 0.6) * 0.13 * (1 - p / heroEnd) : 0;

      let soloScale = 0;
      let soloX = sideX;
      let soloY = baseY + idleFloat;
      let soloZ = 0;
      let soloRotY = idleYaw;

      if (idx === 0 && p <= ch.end + 0.065) {
        if (p <= heroEnd) {
          const heroT = smoothstep(0, heroEnd, p);
          soloScale = THREE.MathUtils.lerp(isMobile ? 0.82 : 1.0, isMobile ? 0.86 : 1.06, heroT);
          soloX = isMobile ? 0 : THREE.MathUtils.lerp(1.0, sideX, heroT);
          soloZ = THREE.MathUtils.lerp(-0.1, 0.25, heroT);
          soloRotY = idleYaw + heroT * 0.35;
        } else if (p <= ch.end) {
          const t = (p - ch.start) / (ch.end - ch.start);
          soloScale = isMobile ? 0.86 : 1.06 - Math.abs(t - 0.5) * 0.08;
          soloX = sideX;
          soloZ = 0.25 + Math.sin(t * Math.PI) * 0.42;
          soloRotY = 0.35 + t * Math.PI * 1.85;
        } else {
          const exitT = smoothstep(ch.end, ch.end + 0.065, p);
          soloScale = THREE.MathUtils.lerp(isMobile ? 0.86 : 1.02, 0.001, exitT);
          soloX = THREE.MathUtils.lerp(sideX, sideX * 1.85, exitT);
          soloY = baseY + exitT * 0.55;
          soloZ = THREE.MathUtils.lerp(0.25, -1.5, exitT);
          soloRotY = 0.35 + Math.PI * 1.85 + exitT * 0.55;
        }
      } else {
        const enterStart = ch.start - 0.065;
        const exitEnd = ch.end + 0.065;
        if (p >= enterStart && p <= exitEnd) {
          if (p < ch.start) {
            const enterT = smoothstep(enterStart, ch.start, p);
            soloScale = THREE.MathUtils.lerp(0.001, isMobile ? 0.84 : 1.0, enterT);
            soloX = THREE.MathUtils.lerp(sideX * 0.35, sideX, enterT);
            soloY = THREE.MathUtils.lerp(baseY - 0.65, baseY, enterT);
            soloZ = THREE.MathUtils.lerp(-1.45, 0.15, enterT);
            soloRotY = THREE.MathUtils.lerp(-0.85, 0, enterT);
          } else if (p <= ch.end) {
            const t = (p - ch.start) / (ch.end - ch.start);
            soloScale = (isMobile ? 0.84 : 1.0) + Math.sin(t * Math.PI) * 0.06;
            soloX = sideX;
            soloY = baseY + Math.sin(t * Math.PI) * 0.07;
            soloZ = 0.15 + Math.sin(t * Math.PI) * 0.4;
            soloRotY = t * Math.PI * 1.95;
          } else if (idx < CHAPTER_OBJECTS.length - 1) {
            const exitT = smoothstep(ch.end, exitEnd, p);
            soloScale = THREE.MathUtils.lerp(isMobile ? 0.84 : 1.0, 0.001, exitT);
            soloX = THREE.MathUtils.lerp(sideX, sideX * 1.85, exitT);
            soloY = baseY + exitT * 0.5;
            soloZ = THREE.MathUtils.lerp(0.15, -1.5, exitT);
            soloRotY = Math.PI * 1.95 + exitT * 0.5;
          } else {
            soloScale = isMobile ? 0.84 : 1.0;
            soloX = sideX;
            soloY = baseY;
            soloZ = 0.15;
            soloRotY = Math.PI * 1.95;
          }
        }
      }

      const lineupFactor = isMobile ? 0.52 : isTablet ? 0.76 : 1;
      const fin = LINEUP[idx];
      const finX = fin.position[0] * lineupFactor;
      const finY = fin.position[1] * (isMobile ? 0.65 : 1) + (isMobile ? 0.55 : 0.05);
      const finZ = fin.position[2] * lineupFactor;
      const finScale = fin.scale * (isMobile ? 0.85 : 1);

      const x = THREE.MathUtils.lerp(soloX, finX, finaleT);
      const y = THREE.MathUtils.lerp(soloY, finY, finaleT);
      const z = THREE.MathUtils.lerp(soloZ, finZ, finaleT);
      const s = THREE.MathUtils.lerp(soloScale, finScale, finaleT);
      const rotY = THREE.MathUtils.lerp(soloRotY, fin.rotationY, finaleT);

      const visible = s > 0.015;
      grp.visible = visible;
      if (visible) {
        grp.position.set(x, y, z);
        grp.scale.setScalar(s);
        grp.rotation.y = rotY;
      }
    }
  });

  return (
    <>
      <color attach="background" args={["#0c0906"]} />
      <fog attach="fog" args={["#0c0906", 10, 19]} />

      {/* Ember studio lighting */}
      <ambientLight intensity={0.5} color="#ffe8d6" />
      <hemisphereLight args={["#ffe2c4", "#1a120a", 0.75]} />
      <directionalLight position={[4.5, 6.2, 5.5]} intensity={1.9} color="#fff3e0" />
      <directionalLight position={[-5.2, 3, -3.5]} intensity={0.55} color="#9db8e8" />
      <pointLight position={[0, -0.6, 3.4]} intensity={14} distance={11} color="#f97316" />
      <pointLight position={[-3.6, 1.8, 1.6]} intensity={7} distance={10} color="#f59e0b" />

      {/* Soft baked radial floor shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.32, 0]}>
        <planeGeometry args={[13, 6.5]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.95} />
      </mesh>

      {CHAPTER_OBJECTS.map((Object3D, idx) => (
        <group
          key={idx}
          ref={(el) => {
            groupRefs.current[idx] = el;
          }}
        >
          <Object3D />
        </group>
      ))}
    </>
  );
};

const CinematicScene3D: React.FC<CinematicScene3DProps> = ({
  progressRef,
  reducedMotion,
  isMobile,
  onReady,
}) => (
  <Canvas
    style={{ width: "100%", height: "100%", display: "block" }}
    dpr={isMobile ? [1, 1] : [1, 1.25]}
    camera={{ position: [0, 0.16, 5.45], fov: 36, near: 0.1, far: 45 }}
    gl={{
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
      alpha: false,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.05,
    }}
    onCreated={() => onReady?.()}
  >
    <SceneContents progressRef={progressRef} reducedMotion={reducedMotion} />
  </Canvas>
);

export default CinematicScene3D;
