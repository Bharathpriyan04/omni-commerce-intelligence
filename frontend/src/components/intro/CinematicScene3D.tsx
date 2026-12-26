import React, { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";

/**
 * CinematicScene3D — realistic PBR product models (Khronos glTF Sample
 * Assets, streamed from the jsDelivr CDN) choreographed by scroll,
 * mirroring the reference showcase mechanics:
 *
 *   - one fixed WebGL stage behind the intro's editorial layers,
 *   - a damped scroll-progress ref (no React renders per scroll frame)
 *     driving a master timeline: hero -> five chapters -> finale,
 *   - each model enters from depth on alternating sides, rotates
 *     ~360 degrees through its chapter, then exits shrinking,
 *   - the finale lines all five products up while the camera dollies
 *     out,
 *   - pearl-white studio lighting (Lightformer environment, no
 *     external HDR fetch), soft radial floor shadow, ACES tone
 *     mapping.
 *
 * This module is lazy-loaded by CinematicIntro so three.js stays out
 * of the main bundle, and it is only mounted after WebGL detection.
 */

export interface ShowcaseProduct {
  id: string;
  modelUrl: string;
  /** Target visual height (world units) after bounding-box normalization. */
  targetHeight: number;
  /** Width cap (world units) so wide models (sofa, sunglasses) fit. */
  targetWidth: number;
  /** Initial rotation Y (radians) so the product faces the camera. */
  baseRotationY: number;
  baseTiltX?: number;
  baseTiltZ?: number;
  /** Side of the stage for this chapter's model focus (desktop). */
  chapterSide: "right" | "left";
  /** Final five-product lineup transform and scale multiplier. */
  lineupPosition: [number, number, number];
  lineupRotationY: number;
  lineupScale: number;
}

/** Master scroll timeline segments (0 -> 1), same as the reference. */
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Soft studio radial floor-shadow texture (zero shadow-map cost). */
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
      grad.addColorStop(0, "rgba(35, 42, 60, 0.20)");
      grad.addColorStop(0.45, "rgba(35, 42, 60, 0.07)");
      grad.addColorStop(1, "rgba(35, 42, 60, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);
}

/**
 * Loads one GLB product model and normalizes its pivot centre and
 * visual size with THREE.Box3, preserving the original PBR
 * materials/textures (same approach as the reference ProductModel).
 */
const ProductModel = React.forwardRef<
  THREE.Group,
  { product: ShowcaseProduct; onReady?: (id: string) => void }
>(function ProductModel({ product, onReady }, ref) {
  const { scene } = useGLTF(product.modelUrl);

  const normalization = useMemo(() => {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const scale = Math.min(
      product.targetHeight / Math.max(size.y, 0.001),
      product.targetWidth / Math.max(size.x, 0.001)
    );

    return {
      offset: [-center.x, -center.y, -center.z] as [number, number, number],
      scale,
    };
  }, [scene, product.targetHeight, product.targetWidth]);

  useEffect(() => {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.frustumCulled = false;
        const materials = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const mat of materials) {
          if (mat instanceof THREE.MeshStandardMaterial) {
            if (mat.map) mat.map.anisotropy = 4;
            if (mat.normalMap) mat.normalMap.anisotropy = 4;
            mat.envMapIntensity = 0.85;
            mat.needsUpdate = true;
          }
        }
      }
    });
    onReady?.(product.id);
  }, [scene, product.id, onReady]);

  return (
    <group ref={ref} name={`pivot-${product.id}`} visible={false}>
      <group
        scale={normalization.scale}
        rotation={[
          product.baseTiltX ?? 0,
          product.baseRotationY,
          product.baseTiltZ ?? 0,
        ]}
      >
        <group position={normalization.offset}>
          <primitive object={scene} />
        </group>
      </group>
    </group>
  );
});

function ProductScene({
  products,
  progressRef,
  reducedMotion,
  onHeroReady,
}: {
  products: ShowcaseProduct[];
  progressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
  onHeroReady: () => void;
}) {
  const { camera, size } = useThree();
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const smoothProgressRef = useRef(0);
  const shadowTex = useSoftShadowTexture();

  useEffect(() => {
    return () => {
      shadowTex.dispose();
    };
  }, [shadowTex]);

  const isMobile = size.width < 768;
  const isTablet = size.width >= 768 && size.width < 1120;

  const handleModelReady = (id: string) => {
    if (products[0] && id === products[0].id) onHeroReady();
  };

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

    // Responsive camera framing; finale dollies out for the lineup.
    const baseCamZ = isMobile ? 7.4 : isTablet ? 6.2 : 5.5;
    const finaleCamZ = isMobile ? 10.2 : isTablet ? 8.6 : 7.4;
    camera.position.z = THREE.MathUtils.damp(
      camera.position.z,
      THREE.MathUtils.lerp(baseCamZ, finaleCamZ, finaleT),
      6.0,
      dt
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      THREE.MathUtils.lerp(0.16, 0.3, finaleT),
      6.0,
      dt
    );
    camera.lookAt(0, 0, 0);

    for (let idx = 0; idx < products.length; idx++) {
      const grp = groupRefs.current[idx];
      if (!grp) continue;

      const product = products[idx];
      const ch = chapters[idx];
      const sideX = isMobile
        ? 0
        : product.chapterSide === "right"
          ? isTablet
            ? 0.95
            : 1.4
          : isTablet
            ? -0.95
            : -1.4;
      const baseY = isMobile ? 0.62 : 0.06;

      const idleFloat =
        idx === 0 && p < heroEnd
          ? Math.sin(elapsed * 1.1) * 0.05 * (1 - p / heroEnd)
          : 0;
      const idleYaw =
        idx === 0 && p < heroEnd
          ? Math.sin(elapsed * 0.6) * 0.13 * (1 - p / heroEnd)
          : 0;

      let soloScale = 0;
      let soloX = sideX;
      let soloY = baseY + idleFloat;
      let soloZ = 0;
      let soloRotY = idleYaw;

      if (idx === 0 && p <= ch.end + 0.065) {
        if (p <= heroEnd) {
          const heroT = smoothstep(0, heroEnd, p);
          soloScale = THREE.MathUtils.lerp(
            isMobile ? 0.86 : 1.04,
            isMobile ? 0.9 : 1.1,
            heroT
          );
          soloX = isMobile ? 0 : THREE.MathUtils.lerp(1.0, sideX, heroT);
          soloZ = THREE.MathUtils.lerp(-0.1, 0.25, heroT);
          soloRotY = idleYaw + heroT * 0.35;
        } else if (p <= ch.end) {
          const t = (p - ch.start) / (ch.end - ch.start);
          soloScale = isMobile ? 0.9 : 1.1 - Math.abs(t - 0.5) * 0.08;
          soloX = sideX;
          soloZ = 0.25 + Math.sin(t * Math.PI) * 0.42;
          soloRotY = 0.35 + t * Math.PI * 1.85;
        } else {
          const exitT = smoothstep(ch.end, ch.end + 0.065, p);
          soloScale = THREE.MathUtils.lerp(isMobile ? 0.9 : 1.06, 0.001, exitT);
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
            soloScale = THREE.MathUtils.lerp(0.001, isMobile ? 0.88 : 1.04, enterT);
            soloX = THREE.MathUtils.lerp(sideX * 0.35, sideX, enterT);
            soloY = THREE.MathUtils.lerp(baseY - 0.65, baseY, enterT);
            soloZ = THREE.MathUtils.lerp(-1.45, 0.15, enterT);
            soloRotY = THREE.MathUtils.lerp(-0.85, 0, enterT);
          } else if (p <= ch.end) {
            const t = (p - ch.start) / (ch.end - ch.start);
            soloScale = (isMobile ? 0.88 : 1.04) + Math.sin(t * Math.PI) * 0.06;
            soloX = sideX;
            soloY = baseY + Math.sin(t * Math.PI) * 0.07;
            soloZ = 0.15 + Math.sin(t * Math.PI) * 0.4;
            soloRotY = t * Math.PI * 1.95;
          } else if (idx < products.length - 1) {
            const exitT = smoothstep(ch.end, exitEnd, p);
            soloScale = THREE.MathUtils.lerp(isMobile ? 0.88 : 1.04, 0.001, exitT);
            soloX = THREE.MathUtils.lerp(sideX, sideX * 1.85, exitT);
            soloY = baseY + exitT * 0.5;
            soloZ = THREE.MathUtils.lerp(0.15, -1.5, exitT);
            soloRotY = Math.PI * 1.95 + exitT * 0.5;
          } else {
            soloScale = isMobile ? 0.88 : 1.04;
            soloX = sideX;
            soloY = baseY;
            soloZ = 0.15;
            soloRotY = Math.PI * 1.95;
          }
        }
      }

      const lineupFactor = isMobile ? 0.54 : isTablet ? 0.76 : 1.0;
      const finX = product.lineupPosition[0] * lineupFactor;
      const finY =
        product.lineupPosition[1] * (isMobile ? 0.65 : 1) +
        (isMobile ? 0.42 : -0.05);
      const finZ = product.lineupPosition[2] * lineupFactor;
      const finScale = product.lineupScale * lineupFactor;

      const x = THREE.MathUtils.lerp(soloX, finX, finaleT);
      const y = THREE.MathUtils.lerp(soloY, finY, finaleT);
      const z = THREE.MathUtils.lerp(soloZ, finZ, finaleT);
      const s = THREE.MathUtils.lerp(soloScale, finScale, finaleT);
      const rotY = THREE.MathUtils.lerp(soloRotY, product.lineupRotationY, finaleT);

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
      <fog attach="fog" args={["#F3F4F7", 11, 20]} />

      {/* Pearl-white studio lighting */}
      <ambientLight intensity={0.45} color="#FFFFFF" />
      <hemisphereLight args={["#FFFFFF", "#E2E5EE", 0.9]} />
      <directionalLight position={[4.5, 6.2, 5.5]} intensity={1.35} color="#FFFBF5" />
      <directionalLight position={[-5.2, 3.0, -3.5]} intensity={0.65} color="#DFE8FF" />

      <Environment resolution={128} frames={1} environmentIntensity={0.68}>
        <Lightformer
          form="rect"
          intensity={1.8}
          color="#FFFFFF"
          position={[0, 6, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[12, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#FFF7EE"
          position={[6, 2, 3]}
          rotation={[0, -Math.PI / 2.2, 0]}
          scale={[6, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#DCE7FF"
          position={[-6, 2.5, 1]}
          rotation={[0, Math.PI / 2.2, 0]}
          scale={[6, 5, 1]}
        />
      </Environment>

      {/* Soft radial floor shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.35, 0]}>
        <planeGeometry args={[13, 6]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.95} />
      </mesh>

      {/* Individual Suspense boundaries: the hero model renders as soon
          as it streams in, without waiting for the other four. */}
      {products.map((product, idx) => (
        <Suspense key={product.id} fallback={null}>
          <ProductModel
            product={product}
            onReady={handleModelReady}
            ref={(el) => {
              groupRefs.current[idx] = el;
            }}
          />
        </Suspense>
      ))}
    </>
  );
}

export default function CinematicScene3D({
  products,
  progressRef,
  reducedMotion,
  onHeroReady,
}: {
  products: ShowcaseProduct[];
  progressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
  onHeroReady: () => void;
}) {
  const isMobile =
    typeof window !== "undefined" && window.innerWidth < 768;

  // Stream the hero model first, then queue the remaining four.
  useEffect(() => {
    if (products[0]) useGLTF.preload(products[0].modelUrl);
    const timer = window.setTimeout(() => {
      for (let i = 1; i < products.length; i++) {
        useGLTF.preload(products[i].modelUrl);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [products]);

  return (
    <Canvas
      style={{ width: "100%", height: "100%", display: "block" }}
      dpr={isMobile ? [1, 1] : [1, 1.25]}
      camera={{ position: [0, 0.16, 5.5], fov: 36, near: 0.1, far: 45 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.0,
      }}
    >
      <ProductScene
        products={products}
        progressRef={progressRef}
        reducedMotion={reducedMotion}
        onHeroReady={onHeroReady}
      />
    </Canvas>
  );
}
