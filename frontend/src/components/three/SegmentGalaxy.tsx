import React, { useMemo, useState } from "react";
import { Html } from "@react-three/drei";
import { ThreeViewer } from "./ThreeViewer";
import type { SegmentProfilePoint } from "../../types/api";
import { formatBRL, formatNumber, formatPercent } from "../../utils/formatters";

const COLORS = ["#38bdf8", "#a78bfa", "#fbbf24", "#34d399", "#f472b6", "#fb923c"];

function normalize(values: number[], span = 3): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (!Number.isFinite(min) || max === min) return values.map(() => 0);
  return values.map((v) => ((v - min) / (max - min)) * 2 * span - span);
}

interface Props {
  segments: SegmentProfilePoint[];
  selectedId: number | null;
  onSelect: (clusterId: number | null) => void;
}

const SegmentSpheres: React.FC<Props> = ({ segments, selectedId, onSelect }) => {
  const [hovered, setHovered] = useState<number | null>(null);
  const layout = useMemo(() => {
    const xs = normalize(segments.map((s) => s.mean_recency_days));
    const ys = normalize(segments.map((s) => s.mean_monetary));
    const zs = normalize(segments.map((s) => s.mean_frequency));
    const maxCount = Math.max(...segments.map((s) => s.customer_count), 1);
    return segments.map((s, i) => ({
      s,
      pos: [xs[i], ys[i], zs[i]] as [number, number, number],
      radius: 0.35 + 0.9 * Math.sqrt(s.customer_count / maxCount),
      color: COLORS[i % COLORS.length],
    }));
  }, [segments]);

  return (
    <group>
      <gridHelper args={[8, 8, "#475569", "#334155"]} position={[0, -3.4, 0]} />
      {layout.map(({ s, pos, radius, color }) => {
        const active = hovered === s.cluster_id || selectedId === s.cluster_id;
        return (
          <mesh
            key={s.cluster_id}
            position={pos}
            scale={active ? 1.12 : 1}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHovered(s.cluster_id);
            }}
            onPointerOut={() => setHovered(null)}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(selectedId === s.cluster_id ? null : s.cluster_id);
            }}
          >
            <sphereGeometry args={[radius, 32, 32]} />
            <meshStandardMaterial color={color} roughness={0.35} metalness={0.2} emissive={color} emissiveIntensity={active ? 0.45 : 0.12} />
            {active && (
              <Html distanceFactor={9} position={[0, radius + 0.4, 0]} center>
                <div className="pointer-events-none whitespace-nowrap rounded-md bg-slate-950/90 px-2 py-1 text-[11px] text-white shadow">
                  <div className="font-semibold">{s.segment_label}</div>
                  <div>{formatNumber(s.customer_count)} customers ({formatPercent(s.customer_share_pct)})</div>
                  <div>{formatPercent(s.revenue_share_pct)} of revenue · avg {formatBRL(s.mean_monetary)}</div>
                </div>
              </Html>
            )}
          </mesh>
        );
      })}
    </group>
  );
};

/** Accessible 2D alternative (also used when WebGL is unavailable). */
export const SegmentTable: React.FC<{ segments: SegmentProfilePoint[] }> = ({ segments }) => (
  <table className="w-full text-xs">
    <caption className="sr-only">Customer segments with RFM averages</caption>
    <thead>
      <tr className="text-left text-slate-500">
        <th scope="col">Segment</th>
        <th scope="col" className="text-right">Customers</th>
        <th scope="col" className="text-right">Avg recency (d)</th>
        <th scope="col" className="text-right">Avg frequency</th>
        <th scope="col" className="text-right">Avg spend</th>
      </tr>
    </thead>
    <tbody>
      {segments.map((s) => (
        <tr key={s.cluster_id}>
          <th scope="row" className="text-left font-medium">{s.segment_label}</th>
          <td className="text-right">{formatNumber(s.customer_count)}</td>
          <td className="text-right">{s.mean_recency_days.toFixed(1)}</td>
          <td className="text-right">{s.mean_frequency.toFixed(2)}</td>
          <td className="text-right">{formatBRL(s.mean_monetary)}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const SegmentGalaxy: React.FC<Props> = (props) => (
  <div className="space-y-2">
    <ThreeViewer
      ariaLabel="3D customer segment space. X axis is average recency, Y axis is average spend, Z axis is average order frequency. Sphere size reflects customer count."
      fallback={<SegmentTable segments={props.segments} />}
    >
      <SegmentSpheres {...props} />
    </ThreeViewer>
    <p className="text-[11px] text-slate-500">
      Axes: X = mean recency (days), Y = mean spend (R$), Z = mean order frequency, each min-max scaled across
      segments. Sphere radius is proportional to the square root of customer count.
    </p>
  </div>
);

export default SegmentGalaxy;
