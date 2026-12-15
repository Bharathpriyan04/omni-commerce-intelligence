import React, { lazy, useMemo, useState } from "react";
import { SceneShell } from "./SceneShell";
import { maxOf, sanitizeBars, type RawBar } from "./scale";

const BarsScene = lazy(() => import("./BarsScene"));

interface Bars3DPanelProps {
  title: string;
  subtitle?: string;
  rows: RawBar[];
  formatValue: (n: number) => string;
  valueLabel: string;
  layout?: "grid" | "line";
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

/** 3D bar chart where bar height is the real value (linear from zero), with an exact 2D table alternative. */
export const Bars3DPanel: React.FC<Bars3DPanelProps> = ({
  title,
  subtitle,
  rows,
  formatValue,
  valueLabel,
  layout = "grid",
  loading,
  error,
  onRetry,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { bars, excluded } = useMemo(() => sanitizeBars(rows), [rows]);
  const max = useMemo(() => maxOf(bars.map((b) => b.value)), [bars]);
  const selected = bars.find((b) => b.id === selectedId) ?? null;

  const scaleNote =
    `Bar height = ${valueLabel}, linear from zero (tallest bar = ${formatValue(max)}). ` +
    `Drag to rotate, scroll to zoom, click a bar to select it.` +
    (excluded > 0 ? ` ${excluded} row(s) without a valid value are not drawn.` : "");

  const fallback = (
    <div className="max-h-96 overflow-auto rounded-lg border border-slate-100">
      <table className="w-full text-left text-xs">
        <caption className="sr-only">{`${title}: ${valueLabel} per item`}</caption>
        <thead className="sticky top-0 bg-slate-50 text-slate-600">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Item
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {valueLabel}
            </th>
            <th scope="col" className="px-3 py-2 font-medium w-1/3">
              Relative to largest
            </th>
          </tr>
        </thead>
        <tbody>
          {bars.map((b) => (
            <tr key={b.id} className="border-t border-slate-100">
              <th scope="row" className="px-3 py-1.5 font-medium text-slate-800">
                {b.label}
              </th>
              <td className="px-3 py-1.5 text-right tabular-nums text-slate-700">{formatValue(b.value)}</td>
              <td className="px-3 py-1.5">
                <div className="h-2 rounded bg-slate-100" aria-hidden="true">
                  <div
                    className="h-2 rounded bg-blue-500"
                    style={{ width: `${max > 0 ? (b.value / max) * 100 : 0}%` }}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {excluded > 0 && (
        <p className="px-3 py-2 text-[11px] text-slate-500">{excluded} row(s) had no valid value and are omitted.</p>
      )}
    </div>
  );

  const below = (
    <div className="mt-3">
      <p className="mb-1.5 text-xs text-slate-600" aria-live="polite">
        {selected ? (
          <>
            <span className="font-semibold text-slate-900">{selected.label}</span>: {formatValue(selected.value)}
          </>
        ) : (
          "Select an item to read its exact value."
        )}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {bars.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={b.id === selectedId}
            onClick={() => setSelectedId(b.id === selectedId ? null : b.id)}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
              b.id === selectedId
                ? "border-amber-500 bg-amber-50 text-amber-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <SceneShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={!loading && !error && bars.length === 0}
      scaleNote={scaleNote}
      fallback={fallback}
      below={below}
      renderScene={({ reducedMotion, resetSignal }) => (
        <BarsScene
          bars={bars}
          layout={layout}
          selectedId={selectedId}
          onSelect={setSelectedId}
          formatValue={formatValue}
          reducedMotion={reducedMotion}
          resetSignal={resetSignal}
        />
      )}
    />
  );
};
