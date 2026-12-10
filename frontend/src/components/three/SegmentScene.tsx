import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { SegmentProfilePoint } from "../../types/api";
import { formatBRL, formatNumber, formatPercent } from "../../utils/formatters";
import { areaRadius, axisPosition, maxOf } from "./scale";

/** Heavy scene module. Always loaded through React.lazy so three.js stays out of the main bundle. */

const AXIS_LENGTH = 6;
const MAX_RADIUS = 1.1;

interface SegmentSceneProps {
  segments: SegmentProfilePoint[];
  colors: string[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  reducedMotion: boolean;
  resetSignal: number;
}

const AxisLabel: React.FC<{ position: [number, number, number]; text: string }> = ({ position, text }) => (
  <Html position={position} center style={{ pointerEvents: "none" }} zIndexRange={[10, 0]}>
    <span className="whitespace-nowrap rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-200">{text}</span>
  </Html>
);

const SceneContents: React.FC<SegmentSceneProps> = ({
  segments,
  colors,
  selectedId,
  onSelect,
  reducedMotion,
  resetSignal,
}) => {
  const [hoverId, setHoverId] = useState<number | null>(null);
  const controls = useRef<React.ElementRef<typeof OrbitControls>>(null);

  const sphere = useMemo(() => new THREE.SphereGeometry(1, 40, 28), []);
  useEffect(() => () => sphere.dispose(), [sphere]);

  const maxRecency = useMemo(() => maxOf(segments.map((s) => s.mean_recency_days)), [segments]);
  const maxMonetary = useMemo(() => maxOf(segments.map((s) => s.mean_monetary)), [segments]);
  const maxFrequency = useMemo(() => maxOf(segments.map((s) => s.mean_frequency)), [segments]);
  const maxCount = useMemo(() => maxOf(segments.map((s) => s.customer_count)), [segments]);

  useEffect(() => {
    controls.current?.reset();
  }, [resetSignal]);

  const active = segments.find((s) => s.cluster_id === (hoverId ?? selectedId)) ?? null;

  return (
    <>
      <color attach="background" args={["#0b1220"]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[8, 10, 6]} intensity={1.1} />
      {/* Center the axes box on the orbit target so nothing is cropped at the top. */}
      <group position={[-AXIS_LENGTH / 2, -AXIS_LENGTH / 2, -AXIS_LENGTH / 2]}>
        <gridHelper args={[AXIS_LENGTH, 6, "#1e293b", "#172033"]} position={[AXIS_LENGTH / 2, 0, AXIS_LENGTH / 2]} />
        <Line points={[[0, 0, 0], [AXIS_LENGTH, 0, 0]]} color="#94a3b8" lineWidth={1.2} />
        <Line points={[[0, 0, 0], [0, AXIS_LENGTH, 0]]} color="#94a3b8" lineWidth={1.2} />
        <Line points={[[0, 0, 0], [0, 0, AXIS_LENGTH]]} color="#94a3b8" lineWidth={1.2} />
        <AxisLabel
          position={[AXIS_LENGTH + 0.2, 0, 0]}
          text={`Recency (days since last order) 0 – ${formatNumber(maxRecency, 0)}`}
        />
        <AxisLabel position={[0, AXIS_LENGTH + 0.3, 0]} text={`Avg spend 0 – ${formatBRL(maxMonetary)}`} />
        <AxisLabel position={[0, 0, AXIS_LENGTH + 0.3]} text={`Frequency (orders) 0 – ${maxFrequency.toFixed(2)}`} />

        {segments.map((s, i) => {
          const r = areaRadius(s.customer_count, maxCount, MAX_RADIUS);
          const pos: [number, number, number] = [
            axisPosition(s.mean_recency_days, maxRecency, AXIS_LENGTH),
            axisPosition(s.mean_monetary, maxMonetary, AXIS_LENGTH),
            axisPosition(s.mean_frequency, maxFrequency, AXIS_LENGTH),
          ];
          const color = colors[i % colors.length];
          const isActive = s.cluster_id === hoverId || s.cluster_id === selectedId;
          return (
            <mesh
              key={s.cluster_id}
              geometry={sphere}
              position={pos}
              scale={Math.max(r, 1e-3)}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoverId(s.cluster_id);
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                setHoverId(null);
                document.body.style.cursor = "";
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(s.cluster_id === selectedId ? null : s.cluster_id);
              }}
            >
              <meshStandardMaterial
                color={color}
                transparent
                opacity={isActive ? 0.95 : 0.78}
                emissive={isActive ? color : "#000000"}
                emissiveIntensity={isActive ? 0.4 : 0}
                roughness={0.4}
              />
            </mesh>
          );
        })}

        {active && (
          <Html
            position={[
              axisPosition(active.mean_recency_days, maxRecency, AXIS_LENGTH),
              axisPosition(active.mean_monetary, maxMonetary, AXIS_LENGTH) +
                areaRadius(active.customer_count, maxCount, MAX_RADIUS) +
                0.5,
              axisPosition(active.mean_frequency, maxFrequency, AXIS_LENGTH),
            ]}
            center
            style={{ pointerEvents: "none" }}
            zIndexRange={[20, 0]}
          >
            <div className="whitespace-nowrap rounded-md bg-slate-900/95 px-2.5 py-1.5 text-[11px] text-white shadow-lg ring-1 ring-white/10">
              <div className="font-semibold">{active.segment_label}</div>
              <div className="text-slate-300">
                {formatNumber(active.customer_count)} customers ({formatPercent(active.customer_share_pct)})
              </div>
              <div className="text-slate-300">
                Recency {active.mean_recency_days.toFixed(1)} d · Spend {formatBRL(active.mean_monetary)} · Freq{" "}
                {active.mean_frequency.toFixed(2)}
              </div>
              <div className="text-slate-400">Revenue share {formatPercent(active.revenue_share_pct)}</div>
            </div>
          </Html>
        )}
      </group>
      <OrbitControls
        ref={controls}
        enableDamping={!reducedMotion}
        autoRotate={!reducedMotion && selectedId === null}
        autoRotateSpeed={0.5}
        maxPolarAngle={Math.PI / 1.9}
        minDistance={5}
        maxDistance={26}
      />
    </>
  );
};

const SegmentScene: React.FC<SegmentSceneProps> = (props) => (
  <Canvas
    frameloop={props.reducedMotion ? "demand" : "always"}
    dpr={[1, 1.75]}
    camera={{ position: [11, 6.5, 13.5], fov: 45, near: 0.1, far: 150 }}
    gl={{ antialias: true, powerPreference: "high-performance" }}
    onPointerMissed={() => props.onSelect(null)}
  >
    <SceneContents {...props} />
  </Canvas>
);

export default SegmentScene;
