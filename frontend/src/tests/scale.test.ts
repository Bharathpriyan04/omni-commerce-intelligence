import { describe, expect, it } from "vitest";
import {
  areaRadius,
  axisPosition,
  linearSizes,
  maxOf,
  placeBars,
  sanitizeBars,
} from "../components/three/scale";

describe("3D scale helpers never invent values", () => {
  it("maps the largest value to maxSize and scales the rest linearly", () => {
    const h = linearSizes([100, 50, 25], 4);
    expect(h[0]).toBeCloseTo(4);
    expect(h[1]).toBeCloseTo(2);
    expect(h[2]).toBeCloseTo(1);
  });

  it("keeps zero as zero height (no minimum bar) and handles all-zero input", () => {
    expect(linearSizes([10, 0], 5)).toEqual([5, 0]);
    expect(linearSizes([0, 0], 5)).toEqual([0, 0]);
    expect(linearSizes([], 5)).toEqual([]);
  });

  it("drops missing, non-finite and negative values instead of treating them as zero", () => {
    const { bars, excluded } = sanitizeBars([
      { id: "a", label: "A", value: 10 },
      { id: "b", label: "B", value: null },
      { id: "c", label: "C", value: undefined },
      { id: "d", label: "D", value: Number.NaN },
      { id: "e", label: "E", value: -3 },
      { id: "f", label: "F", value: 0 },
    ]);
    expect(bars.map((b) => b.id)).toEqual(["a", "f"]);
    expect(excluded).toBe(4);
  });

  it("places bars centered on the origin", () => {
    const line = placeBars(3, "line", 2);
    expect(line.map((p) => p.x)).toEqual([-2, 0, 2]);
    const grid = placeBars(4, "grid", 2);
    expect(grid).toHaveLength(4);
    const sumX = grid.reduce((a, p) => a + p.x, 0);
    const sumZ = grid.reduce((a, p) => a + p.z, 0);
    expect(sumX).toBeCloseTo(0);
    expect(sumZ).toBeCloseTo(0);
    expect(placeBars(0, "grid", 2)).toEqual([]);
  });

  it("axes start at zero and are proportional", () => {
    expect(axisPosition(0, 10, 6)).toBe(0);
    expect(axisPosition(5, 10, 6)).toBe(3);
    expect(axisPosition(5, 0, 6)).toBe(0);
  });

  it("sphere area tracks the count", () => {
    const big = areaRadius(400, 400, 2);
    const quarter = areaRadius(100, 400, 2);
    expect(big).toBe(2);
    expect(quarter).toBeCloseTo(1);
    expect(areaRadius(0, 400, 2)).toBe(0);
    expect(maxOf([3, 9, 2])).toBe(9);
  });
});
