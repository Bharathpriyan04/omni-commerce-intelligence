import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { linearSizes, maxOf, placeBars, type Bar } from "./scale";

/** Heavy scene module. Always loaded through React.lazy so three.js stays out of the main bundle. */

const MAX_HEIGHT = 5;
const BAR_SIZE = 0.62;
const LOW = new THREE.Color("#3b82f6");
const HIGH = new THREE.Color("#8b5cf6");
const SELECTED = new THREE.Color("#f59e0b");

interface BarsSceneProps {
  bars: Bar[];
  layout: "grid" | "line";
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  formatValue: (n: number) => string;
  reducedMotion: boolean;
  resetSignal: number;
}

interface BarMeshProps {
  bar: Bar;
  x: number;
  z: number;
  height: number;
  color: THREE.Color;
  active: boolean;
  geometry: THREE.BoxGeometry;
  reducedMotion: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  selected: boolean;
  formatValue: (n: number) => string;
}

const BarMesh: React.FC<BarMeshProps> = ({
  bar,
  x,
  z,
  height,
  color,
  active,
  geometry,
  reducedMotion,
  onHover,
  onSelect,
  selected,
  formatValue,
}) => {
  const ref = useRef<THREE.Mesh>(null);
  const grown = useRef(reducedMotion ? height : 0);

  useFrame((_, dt) => {
    const mesh = ref.current;
    if (!mesh || reducedMotion) return;
    grown.current += (height - grown.current) * Math.min(1, dt * 4);
    const h = Math.max(grown.current, 1e-4);
    mesh.scale.y = h;
    mesh.position.y = h / 2;
  });

  const h0 = Math.max(reducedMotion ? height : grown.current, 1e-4);

  return (
    <group>
      <mesh
        ref={ref}
        geometry={geometry}
        position={[x, h0 / 2, z]}
        scale={[1, h0, 1]}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(bar.id);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          onHover(null);
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(selected ? null : bar.id);
        }}
      >
        <meshStandardMaterial
          color={color}
          emissive={active ? color : "#000000"}
          emissiveIntensity={active ? 0.35 : 0}
          roughness={0.45}
          metalness={0.15}
        />
      </mesh>
      {active && (
        <Html position={[x, height + 0.45, z]} center style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
          <div className="whitespace-nowrap rounded-md bg-slate-900/95 px-2.5 py-1.5 text-[11px] text-white shadow-lg ring-1 ring-white/10">
            <div className="font-semibold">{bar.label}</div>
            <div className="text-slate-300">{formatValue(bar.value)}</div>
            {bar.detail && <div className="text-slate-400">{bar.detail}</div>}
          </div>
        </Html>
      )}
    </group>
  );
};

const SceneContents: React.FC<BarsSceneProps & { extent: number }> = ({
  bars,
  layout,
  selectedId,
  onSelect,
  formatValue,
  reducedMotion,
  resetSignal,
  extent,
}) => {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const controls = useRef<React.ElementRef<typeof OrbitControls>>(null);

  const geometry = useMemo(() => new THREE.BoxGeometry(BAR_SIZE, 1, BAR_SIZE), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const values = useMemo(() => bars.map((b) => b.value), [bars]);
  const heights = useMemo(() => linearSizes(values, MAX_HEIGHT), [values]);
  const places = useMemo(() => placeBars(bars.length, layout, layout === "line" ? 0.95 : 1.25), [bars.length, layout]);
  const max = useMemo(() => maxOf(values), [values]);

  useEffect(() => {
    controls.current?.reset();
  }, [resetSignal]);

  return (
    <>
      <color attach="background" args={["#0b1220"]} />
      <fog attach="fog" args={["#0b1220", extent * 1.4, extent * 4]} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[extent * 0.6, extent, extent * 0.6]} intensity={1.15} />
      {/* Shift the whole chart down so the orbit target sits at mid-height of the towers. */}
      <group position={[0, -MAX_HEIGHT / 2.2, 0]}>
      <gridHelper args={[extent * 1.6, 24, "#1e293b", "#172033"]} />
      {bars.map((bar, i) => {
        const share = max > 0 ? bar.value / max : 0;
        const selected = bar.id === selectedId;
        const color = selected ? SELECTED : LOW.clone().lerp(HIGH, share);
        return (
          <BarMesh
            key={bar.id}
            bar={bar}
            x={places[i].x}
            z={places[i].z}
            height={heights[i]}
            color={color}
            active={selected || bar.id === hoverId}
            geometry={geometry}
            reducedMotion={reducedMotion}
            onHover={setHoverId}
            onSelect={onSelect}
            selected={selected}
            formatValue={formatValue}
          />
        );
      })}
      </group>
      <OrbitControls
        ref={controls}
        enableDamping={!reducedMotion}
        maxPolarAngle={Math.PI / 2.05}
        minDistance={4}
        maxDistance={extent * 3.2}
      />
    </>
  );
};

const BarsScene: React.FC<BarsSceneProps> = (props) => {
  const extent = useMemo(() => {
    const spacing = props.layout === "line" ? 0.95 : 1.25;
    const cols = props.layout === "line" ? props.bars.length : Math.ceil(Math.sqrt(props.bars.length));
    return Math.max(8, cols * spacing + 3);
  }, [props.bars.length, props.layout]);

  return (
    <Canvas
      frameloop={props.reducedMotion ? "demand" : "always"}
      dpr={[1, 1.75]}
      camera={{
        position: props.layout === "line" ? [0, extent * 0.38, extent * 0.78] : [0, extent * 0.6, extent * 1.15],
        fov: 45,
        near: 0.1,
        far: 300,
      }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onPointerMissed={() => props.onSelect(null)}
    >
      <SceneContents {...props} extent={extent} />
    </Canvas>
  );
};

export default BarsScene;
