import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SegmentGalaxy from "../components/three/SegmentGalaxy";
import CategoryTowers from "../components/three/CategoryTowers";
import type { CategoryRevenuePoint, SegmentProfilePoint } from "../types/api";

const segments: SegmentProfilePoint[] = [
  {
    cluster_id: 0, segment_label: "Champions", customer_count: 1200, customer_share_pct: 12.5,
    mean_recency_days: 40, mean_frequency: 3.2, repeat_customer_pct: 80, mean_monetary: 410.5,
    total_revenue: 492600, revenue_share_pct: 30.1,
  },
  {
    cluster_id: 1, segment_label: "At Risk", customer_count: 4000, customer_share_pct: 41.7,
    mean_recency_days: 300, mean_frequency: 1.0, repeat_customer_pct: 0, mean_monetary: 95.2,
    total_revenue: 380800, revenue_share_pct: 23.3,
  },
];

const categories: CategoryRevenuePoint[] = [
  { category: "health_beauty", items_sold: 100, orders_count: 90, revenue: 5000, avg_price: 50 },
  { category: "toys", items_sold: 10, orders_count: 9, revenue: 1000, avg_price: 100 },
];

describe("3D components without WebGL (jsdom)", () => {
  it("renders the accessible segment table with real values", () => {
    render(<SegmentGalaxy segments={segments} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByRole("group", { name: /2D alternative/i })).toBeTruthy();
    expect(screen.getByText("Champions")).toBeTruthy();
    expect(screen.getByText("At Risk")).toBeTruthy();
    expect(screen.getByText("1,200")).toBeTruthy();
  });

  it("renders the category table sorted by revenue, never inventing values", () => {
    render(<CategoryTowers categories={categories} topN={5} />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0].textContent).toContain("health beauty");
    expect(rows[1].textContent).toContain("toys");
  });
});
