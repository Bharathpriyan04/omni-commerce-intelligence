/**
 * Pure scaling helpers for the 3D visualizations.
 *
 * Rules (so a 3D scene can never invent or exaggerate business numbers):
 *  - Geometry is a linear function of the real value. The largest value maps to `maxSize`.
 *  - A value of zero maps to zero size. There is no minimum visible height.
 *  - Missing / non-finite / negative values are excluded, never silently turned into zero.
 */

export interface RawBar {
  id: string;
  label: string;
  value: number | null | undefined;
  detail?: string;
}

export interface Bar {
  id: string;
  label: string;
  value: number;
  detail?: string;
}

export interface SanitizedBars {
  bars: Bar[];
  /** How many input rows were dropped because the value was missing, non-finite or negative. */
  excluded: number;
}

export function sanitizeBars(rows: RawBar[]): SanitizedBars {
  const bars: Bar[] = [];
  let excluded = 0;
  for (const row of rows) {
    const v = row.value;
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
      bars.push({ id: row.id, label: row.label, value: v, detail: row.detail });
    } else {
      excluded += 1;
    }
  }
  return { bars, excluded };
}

export function maxOf(values: number[]): number {
  let m = 0;
  for (const v of values) if (v > m) m = v;
  return m;
}

/** Linear heights: tallest = maxSize, zero stays zero, all-zero input stays all zero. */
export function linearSizes(values: number[], maxSize: number): number[] {
  const max = maxOf(values);
  if (max <= 0) return values.map(() => 0);
  return values.map((v) => (v / max) * maxSize);
}

export interface Placement {
  x: number;
  z: number;
}

/** Centered positions on a square-ish grid (`grid`) or along a single row (`line`). */
export function placeBars(count: number, layout: "grid" | "line", spacing: number): Placement[] {
  if (count <= 0) return [];
  if (layout === "line") {
    const start = -((count - 1) * spacing) / 2;
    return Array.from({ length: count }, (_, i) => ({ x: start + i * spacing, z: 0 }));
  }
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const startX = -((cols - 1) * spacing) / 2;
  const startZ = -((rows - 1) * spacing) / 2;
  return Array.from({ length: count }, (_, i) => ({
    x: startX + (i % cols) * spacing,
    z: startZ + Math.floor(i / cols) * spacing,
  }));
}

/** Position along an axis that always starts at 0 (no truncated axes). */
export function axisPosition(value: number, axisMax: number, axisLength: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(axisMax) || axisMax <= 0) return 0;
  return (value / axisMax) * axisLength;
}

/** Sphere radius proportional to sqrt(count) so sphere AREA tracks the customer count. */
export function areaRadius(count: number, maxCount: number, maxRadius: number): number {
  if (!Number.isFinite(count) || !Number.isFinite(maxCount) || maxCount <= 0 || count <= 0) return 0;
  return maxRadius * Math.sqrt(count / maxCount);
}
