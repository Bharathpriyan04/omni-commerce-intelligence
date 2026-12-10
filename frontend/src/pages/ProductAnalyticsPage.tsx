import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Box, DollarSign, Package, Search } from "lucide-react";
import { cleanFilterParams, fetchProductsOverview } from "../api/client";
import { Bars3DPanel } from "../components/three/Bars3DPanel";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable, type ColumnDef } from "../components/ui/DataTable";
import { KpiCard } from "../components/ui/KpiCard";
import { ErrorBanner } from "../components/ui/StateNotice";
import { useGlobalFilters } from "../context/FilterContext";
import { useApiQuery } from "../hooks/useApiQuery";
import type { ProductPerformanceRow } from "../types/api";
import { formatBRL, formatBRLCompact, formatCategoryLabel, formatNumber } from "../utils/formatters";

export const ProductAnalyticsPage: React.FC = () => {
  const { filters } = useGlobalFilters();
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<"revenue" | "units" | "price" | "review">("revenue");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const pageSize = 15;

  const filterKey = JSON.stringify(cleanFilterParams(filters));
  const prodQ = useApiQuery(
    `products:${filterKey}:p${page}:s${pageSize}:${sortBy}:${appliedSearch}`,
    (sig) => fetchProductsOverview(filters, page, pageSize, sortBy, appliedSearch, sig)
  );
  const p = prodQ.data;

  const topCategories = useMemo(
    () =>
      (p?.category_performance || [])
        .slice(0, 12)
        .map((c) => ({ ...c, label: formatCategoryLabel(c.category) })),
    [p]
  );

  const columns: ColumnDef<ProductPerformanceRow>[] = [
    {
      key: "id",
      header: "Product ID",
      render: (r) => <span className="font-mono text-xs text-slate-700">{r.product_id.slice(0, 14)}…</span>,
    },
    { key: "cat", header: "Category", render: (r) => formatCategoryLabel(r.category) },
    { key: "units", header: "Units Sold", align: "right", render: (r) => formatNumber(r.units_sold) },
    { key: "orders", header: "Orders", align: "right", render: (r) => formatNumber(r.orders_count) },
    { key: "rev", header: "Item Revenue", align: "right", render: (r) => formatBRL(r.total_revenue) },
    { key: "price", header: "Avg Price", align: "right", render: (r) => formatBRL(r.avg_price) },
    {
      key: "review",
      header: "Avg Review",
      align: "right",
      render: (r) => (r.avg_review_score !== null ? `${r.avg_review_score.toFixed(2)} ★` : "—"),
    },
  ];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput);
  };

  return (
    <div className="space-y-6">
      {prodQ.error && <ErrorBanner message={prodQ.error} onRetry={prodQ.refetch} />}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Distinct Products Sold"
          value={p ? formatNumber(p.total_distinct_products) : "—"}
          icon={<Box className="h-5 w-5" />}
          accentColor="blue"
          loading={prodQ.loading}
        />
        <KpiCard
          title="Total Units Sold"
          value={p ? formatNumber(p.total_units_sold) : "—"}
          icon={<Package className="h-5 w-5" />}
          accentColor="indigo"
          loading={prodQ.loading}
        />
        <KpiCard
          title="Total Item Revenue"
          value={p ? formatBRL(p.total_product_revenue) : "—"}
          subtitle="Line-item price sum (excl. freight)"
          icon={<DollarSign className="h-5 w-5" />}
          accentColor="emerald"
          loading={prodQ.loading}
        />
      </div>

      <Bars3DPanel
        title="Category Revenue Towers (3D)"
        subtitle="Top 12 categories; tower height is the category's real revenue (BRL)"
        rows={topCategories.map((c) => ({
          id: c.category,
          label: c.label,
          value: c.revenue,
          detail: `${formatNumber(c.items_sold)} items · ${formatNumber(c.orders_count)} orders`,
        }))}
        formatValue={formatBRL}
        valueLabel="item revenue (BRL)"
        layout="grid"
        loading={prodQ.loading}
        error={prodQ.error}
        onRetry={prodQ.refetch}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Top 12 Categories by Revenue"
          subtitle="Product category revenue comparison (BRL)"
          loading={prodQ.loading}
          error={prodQ.error}
          isEmpty={!prodQ.loading && topCategories.length === 0}
          onRetry={prodQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topCategories} layout="vertical" margin={{ left: 16, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [formatBRL(v), "Revenue"]} />
              <Bar dataKey="revenue" fill="#2563eb" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Top 12 Categories by Units Sold"
          subtitle="Unit demand comparison across leading categories"
          loading={prodQ.loading}
          error={prodQ.error}
          isEmpty={!prodQ.loading && topCategories.length === 0}
          onRetry={prodQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topCategories} layout="vertical" margin={{ left: 16, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [formatNumber(v), "Units Sold"]} />
              <Bar dataKey="items_sold" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Product Performance Table</h3>
            <p className="text-xs text-slate-500">Sortable and paginated product catalog analytics</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="prod-sort" className="text-xs font-medium text-slate-600">
              Sort by
            </label>
            <select
              id="prod-sort"
              value={sortBy}
              onChange={(e) => {
                setPage(1);
                setSortBy(e.target.value as "revenue" | "units" | "price" | "review");
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="revenue">Total Revenue</option>
              <option value="units">Units Sold</option>
              <option value="price">Avg Price</option>
              <option value="review">Avg Review Score</option>
            </select>

            <form onSubmit={handleSearch} className="flex items-center gap-1.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Product ID or category..."
                  aria-label="Search products"
                  className="rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Search
              </button>
            </form>
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={p?.products || []}
          rowKey={(r) => r.product_id}
          loading={prodQ.loading}
          pagination={p?.pagination}
          onPageChange={setPage}
        />
      </section>
    </div>
  );
};
