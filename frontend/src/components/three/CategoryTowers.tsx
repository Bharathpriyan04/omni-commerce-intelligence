import React, { useMemo, useState } from "react";
import { Html } from "@react-three/drei";
import { ThreeViewer } from "./ThreeViewer";
import type { CategoryRevenuePoint } from "../../types/api";
import { formatBRL, formatNumber } from "../../utils/formatters";

const MAX_HEIGHT = 5;

interface Props {
  categories: CategoryRevenuePoint[];
  topN?: number;
}

const Towers: React.FC<Required<Props>> = ({ categories, topN }) => {
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const items = useMemo(() => {
    const top = [...categories].sort((a, b) => b.revenue - a.revenue).slice(0, topN);
    const max = Math.max(...top.map((c) => c.revenue), 0);
    const cols = Math.ceil(Math.sqrt(top.length)) || 1;
    return top.map((c, i) => ({
      c,
      // Height is strictly linear in revenue so visual ratios match real ratios.
      height: max > 0 ? (c.revenue / max) * MAX_HEIGHT : 0,
      x: (i % cols) * 1.6 - ((cols - 1) * 1.6) / 2,
      z: Math.floor(i / cols) * 1.6 - ((Math.ceil(top.length / cols) - 1) * 1.6) / 2,
      rank: i + 1,
    }));
  }, [categories, topN]);

  return (
    <group position={[0, -2.2, 0]}>
      <gridHelper args={[10, 10, "#475569", "#334155"]} />
      {items.map(({ c, height, x, z, rank }) => {
        const active = hovered === c.category || selected === c.category;
        return (
          <mesh
            key={c.category}
            position={[x, Math.max(height, 0.02) / 2, z]}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHovered(c.category);
            }}
            onPointerOut={() => setHovered(null)}
            onClick={(e) => {
              e.stopPropagation();
              setSelected(selected === c.category ? null : c.category);
            }}
          >
            <boxGeometry args={[1.1, Math.max(height, 0.02), 1.1]} />
            <meshStandardMaterial
              color={active ? "#fbbf24" : "#38bdf8"}
              emissive={active ? "#fbbf24" : "#0ea5e9"}
              emissiveIntensity={active ? 0.4 : 0.1}
            />
            {active && (
              <Html distanceFactor={10} position={[0, height / 2 + 0.5, 0]} center>
                <div className="pointer-events-none whitespace-nowrap rounded-md bg-slate-950/90 px-2 py-1 text-[11px] text-white shadow">
                  <div className="font-semibold">#{rank} {c.category.replace(/_/g, " ")}</div>
                  <div>{formatBRL(c.revenue)}</div>
                  <div>{formatNumber(c.items_sold)} items · {formatNumber(c.orders_count)} orders</div>
                </div>
              </Html>
            )}
          </mesh>
        );
      })}
    </group>
  );
};

export const CategoryTable: React.FC<{ categories: CategoryRevenuePoint[]; topN: number }> = ({ categories, topN }) => (
  <table className="w-full text-xs">
    <caption className="sr-only">Top categories by revenue</caption>
    <thead>
      <tr className="text-left text-slate-500">
        <th scope="col">Category</th>
        <th scope="col" className="text-right">Revenue</th>
        <th scope="col" className="text-right">Items sold</th>
      </tr>
    </thead>
    <tbody>
      {[...categories].sort((a, b) => b.revenue - a.revenue).slice(0, topN).map((c) => (
        <tr key={c.category}>
          <th scope="row" className="text-left font-medium">{c.category.replace(/_/g, " ")}</th>
          <td className="text-right">{formatBRL(c.revenue)}</td>
          <td className="text-right">{formatNumber(c.items_sold)}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const CategoryTowers: React.FC<Props> = ({ categories, topN = 9 }) => (
  <div className="space-y-2">
    <ThreeViewer
      ariaLabel="3D bar chart of top product categories. Tower height is proportional to revenue."
      fallback={<CategoryTable categories={categories} topN={topN} />}
      cameraPosition={[8, 6, 10]}
    >
      <Towers categories={categories} topN={topN} />
    </ThreeViewer>
    <p className="text-[11px] text-slate-500">
      Tower height is linear in category revenue (tallest = highest revenue). Showing the top {topN} categories by revenue.
    </p>
  </div>
);

export default CategoryTowers;
