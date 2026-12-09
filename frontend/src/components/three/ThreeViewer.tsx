import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { RotateCcw } from "lucide-react";

export const MotionContext = React.createContext<{ reducedMotion: boolean }>({ reducedMotion: false });

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return reduced;
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

interface ThreeViewerProps {
  ariaLabel: string;
  /** Shown when WebGL is unavailable. Should be an accessible 2D alternative. */
  fallback: React.ReactNode;
  cameraPosition?: [number, number, number];
  heightClass?: string;
  children: React.ReactNode;
}

/**
 * Responsive, lazy-friendly R3F canvas with reset-camera control, reduced-motion
 * support and a WebGL fallback. Scene content is passed as children and must be
 * driven by real API data only.
 */
export const ThreeViewer: React.FC<ThreeViewerProps> = ({
  ariaLabel,
  fallback,
  cameraPosition = [7, 5, 9],
  heightClass = "h-96",
  children,
}) => {
  const reducedMotion = useReducedMotion();
  const [webgl] = useState<boolean>(() => isWebGLAvailable());
  const controlsRef = useRef<{ reset: () => void } | null>(null);
  const reset = useCallback(() => controlsRef.current?.reset(), []);

  if (!webgl) {
    return <div role="group" aria-label={`${ariaLabel} (2D alternative)`}>{fallback}</div>;
  }

  return (
    <div className="space-y-3">
      <div
        className={`relative w-full ${heightClass} rounded-lg overflow-hidden bg-gradient-to-b from-slate-900 to-slate-800`}
        role="img"
        aria-label={ariaLabel}
      >
        <MotionContext.Provider value={{ reducedMotion }}>
          <Canvas camera={{ position: cameraPosition, fov: 45 }} dpr={[1, 1.75]} gl={{ antialias: true }}>
            <ambientLight intensity={0.7} />
            <directionalLight position={[6, 10, 6]} intensity={1.1} />
            <Suspense fallback={null}>{children}</Suspense>
            <OrbitControls
              ref={controlsRef as never}
              enableDamping={!reducedMotion}
              autoRotate={!reducedMotion}
              autoRotateSpeed={0.6}
              minDistance={4}
              maxDistance={22}
            />
          </Canvas>
        </MotionContext.Provider>
        <button
          type="button"
          onClick={reset}
          className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-xs text-white hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-sky-400"
        >
          <RotateCcw className="h-3 w-3" /> Reset camera
        </button>
        <p className="absolute bottom-2 left-3 text-[10px] text-slate-300 pointer-events-none">
          Drag to rotate · scroll to zoom · right-drag to pan · click to select
        </p>
      </div>
    </div>
  );
};
