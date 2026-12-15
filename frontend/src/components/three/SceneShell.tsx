import React, { Suspense, useEffect, useMemo, useState } from "react";
import { Box, RotateCcw, Table2 } from "lucide-react";
import { ChartSkeleton, EmptyState, ErrorBanner } from "../ui/StateNotice";
import { hasWebGL, prefersReducedMotion } from "./webgl";

/**
 * Shared frame for every 3D visualization.
 *
 * - Lazy: the heavy three.js scene is only imported when it is rendered (see the *Panel files).
 * - Safe: no WebGL, or a runtime WebGL failure, falls back to the accessible 2D view.
 * - Honest: always shows a scale note, and the 2D view carries the exact values.
 * - Calm: respects prefers-reduced-motion (no autoplay motion, render on demand).
 */

export interface SceneContext {
  reducedMotion: boolean;
  resetSignal: number;
}

interface SceneShellProps {
  title: string;
  subtitle?: string;
  loading?: boolean;
  error?: string | null;
  isEmpty?: boolean;
  onRetry?: () => void;
  scaleNote: string;
  canvasHeightClass?: string;
  /** Accessible 2D alternative with the exact values. */
  fallback: React.ReactNode;
  /** Extra controls rendered under the canvas (e.g. selectable chips). */
  below?: React.ReactNode;
  renderScene: (ctx: SceneContext) => React.ReactNode;
}

class SceneErrorBoundary extends React.Component<
  { onError: () => void; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export const SceneShell: React.FC<SceneShellProps> = ({
  title,
  subtitle,
  loading = false,
  error = null,
  isEmpty = false,
  onRetry,
  scaleNote,
  canvasHeightClass = "h-80 sm:h-96",
  fallback,
  below,
  renderScene,
}) => {
  const webgl = useMemo(() => hasWebGL(), []);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const [mode, setMode] = useState<"3d" | "2d">(webgl ? "3d" : "2d");
  const [failed, setFailed] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    if (!webgl) setMode("2d");
  }, [webgl]);

  const show3d = mode === "3d" && webgl && !failed;

  return (
    <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {!loading && !error && !isEmpty && (
          <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="View options">
            <button
              type="button"
              onClick={() => setMode("3d")}
              disabled={!webgl || failed}
              aria-pressed={show3d}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                show3d
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Box className="h-3.5 w-3.5" /> 3D
            </button>
            <button
              type="button"
              onClick={() => setMode("2d")}
              aria-pressed={!show3d}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                !show3d
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> 2D table
            </button>
            {show3d && (
              <button
                type="button"
                onClick={() => setResetSignal((n) => n + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset camera
              </button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <ChartSkeleton heightClass={canvasHeightClass} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={onRetry} />
      ) : isEmpty ? (
        <EmptyState />
      ) : (
        <>
          {!webgl && (
            <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              3D is not available in this browser, so the 2D view is shown instead.
            </p>
          )}
          {failed && (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              The 3D view could not start on this device, so the 2D view is shown instead.
            </p>
          )}
          {show3d ? (
            <>
              <div
                className={`relative w-full overflow-hidden rounded-lg bg-slate-950 ${canvasHeightClass}`}
                role="img"
                aria-label={`${title}. Interactive 3D chart. Drag to rotate, scroll to zoom. Switch to the 2D table for exact values.`}
              >
                <SceneErrorBoundary onError={() => setFailed(true)}>
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-xs text-slate-400">
                        Loading 3D scene…
                      </div>
                    }
                  >
                    {renderScene({ reducedMotion, resetSignal })}
                  </Suspense>
                </SceneErrorBoundary>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">{scaleNote}</p>
              {below}
            </>
          ) : (
            fallback
          )}
        </>
      )}
    </section>
  );
};
