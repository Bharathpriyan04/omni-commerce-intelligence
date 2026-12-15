import React, { lazy, useState } from "react";
import type { SegmentProfilePoint } from "../../types/api";
import { formatBRL, formatNumber, formatPercent } from "../../utils/formatters";
import { SceneShell } from "./SceneShell";

const SegmentScene = lazy(() => import("./SegmentScene"));

interface Segments3DPanelProps {
  segments: SegmentProfilePoint[];
  colors: string[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

/** RFM segments as spheres: x = recency, y = average spend, z = frequency, sphere area = customer count. */
export const Segments3DPanel: React.FC<Segments3DPanelProps> = ({ segments, colors, loading, error, onRetry }) => {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = segments.find((s) => s.cluster_id === selectedId) ?? null;

  const scaleNote =
    "Axes start at zero: x = average recency (days), y = average spend (BRL), z = average order frequency. " +
    "Sphere area is proportional to the number of customers. Drag to rotate, scroll to zoom, click a sphere to select it.";

  const fallback = (
    <div className="overflow-auto rounded-lg border border-slate-100">
      <table className="w-full text-left text-xs">
        <caption className="sr-only">Customer segments with recency, spend, frequency and size</caption>
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Segment
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Customers
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Recency (d)
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Avg spend
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Frequency
            </th>
          </tr>
        </thead>
        <tbody>
          {segments.map((s, i) => (
            <tr key={s.cluster_id} className="border-t border-slate-100">
              <th scope="row" className="px-3 py-1.5 font-medium text-slate-800">
                <span
                  className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle"
                  style={{ backgroundColor: colors[i % colors.length] }}
                  aria-hidden="true"
                />
                {s.segment_label}
              </th>
              <td className="px-3 py-1.5 text-right tabular-nums">{formatNumber(s.customer_count)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{s.mean_recency_days.toFixed(1)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{formatBRL(s.mean_monetary)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{s.mean_frequency.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const below = (
    <div className="mt-3">
      <p className="mb-1.5 text-xs text-slate-600" aria-live="polite">
        {selected ? (
          <>
            <span className="font-semibold text-slate-900">{selected.segment_label}</span>:{" "}
            {formatNumber(selected.customer_count)} customers ({formatPercent(selected.customer_share_pct)}), revenue
            share {formatPercent(selected.revenue_share_pct)}
          </>
        ) : (
          "Select a segment to read its exact figures."
        )}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {segments.map((s, i) => (
          <button
            key={s.cluster_id}
            type="button"
            aria-pressed={s.cluster_id === selectedId}
            onClick={() => setSelectedId(s.cluster_id === selectedId ? null : s.cluster_id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
              s.cluster_id === selectedId
                ? "border-slate-700 bg-slate-100 text-slate-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colors[i % colors.length] }}
              aria-hidden="true"
            />
            {s.segment_label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <SceneShell
      title="Customer Segments in 3D (RFM space)"
      subtitle="Each sphere is one K-Means segment placed by its real average recency, spend and frequency"
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={!loading && !error && segments.length === 0}
      scaleNote={scaleNote}
      fallback={fallback}
      below={below}
      renderScene={({ reducedMotion, resetSignal }) => (
        <SegmentScene
          segments={segments}
          colors={colors}
          selectedId={selectedId}
          onSelect={setSelectedId}
          reducedMotion={reducedMotion}
          resetSignal={resetSignal}
        />
      )}
    />
  );
};
