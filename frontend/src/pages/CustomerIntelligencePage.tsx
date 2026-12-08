import React, { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Repeat, Search, UserCheck, Users, Wallet } from "lucide-react";
import { cleanFilterParams, fetchCustomersOverview } from "../api/client";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable, type ColumnDef } from "../components/ui/DataTable";
import { KpiCard } from "../components/ui/KpiCard";
import { ErrorBanner } from "../components/ui/StateNotice";
import { useGlobalFilters } from "../context/FilterContext";
import { useApiQuery } from "../hooks/useApiQuery";
import type { CustomerSummaryRow } from "../types/api";
import { formatBRL, formatNumber, formatPercent, formatShortDate } from "../utils/formatters";

export const CustomerIntelligencePage: React.FC = () => {
  const { filters } = useGlobalFilters();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const pageSize = 15;

  const filterKey = JSON.stringify(cleanFilterParams(filters));
  const custQ = useApiQuery(
    `customers:${filterKey}:p${page}:s${pageSize}:${appliedSearch}`,
    (sig) => fetchCustomersOverview(filters, page, pageSize, appliedSearch, sig)
  );
  const c = custQ.data;

  const columns: ColumnDef<CustomerSummaryRow>[] = [
    {
      key: "id",
      header: "Customer Unique ID",
      render: (r) => <span className="font-mono text-xs text-slate-700">{r.customer_unique_id.slice(0, 14)}…</span>,
    },
    {
      key: "location",
      header: "City / State",
      render: (r) => (
        <span className="capitalize">
          {r.customer_city}, <strong>{r.customer_state}</strong>
        </span>
      ),
    },
    { key: "orders", header: "Orders", align: "right", render: (r) => formatNumber(r.orders_count) },
    { key: "spend", header: "Total Spend", align: "right", render: (r) => formatBRL(r.total_spend) },
    { key: "aov", header: "Avg Order", align: "right", render: (r) => formatBRL(r.avg_order_value) },
    { key: "last", header: "Last Purchase", align: "right", render: (r) => formatShortDate(r.last_purchase_at) },
  ];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput);
  };

  return (
    <div className="space-y-6">
      {custQ.error && <ErrorBanner message={custQ.error} onRetry={custQ.refetch} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Total Unique Customers"
          value={c ? formatNumber(c.total_customers) : "—"}
          subtitle={c ? `Avg ${c.avg_purchase_frequency.toFixed(3)} orders/customer` : undefined}
          icon={<Users className="h-5 w-5" />}
          accentColor="blue"
          loading={custQ.loading}
        />
        <KpiCard
          title="Repeat Customers"
          value={c ? formatNumber(c.repeat_customers) : "—"}
          subtitle={c ? `${formatPercent(c.repeat_customer_pct)} repeat rate` : undefined}
          icon={<Repeat className="h-5 w-5" />}
          accentColor="emerald"
          loading={custQ.loading}
        />
        <KpiCard
          title="One-Time Customers"
          value={c ? formatNumber(c.one_time_customers) : "—"}
          subtitle="Single delivered order"
          icon={<UserCheck className="h-5 w-5" />}
          accentColor="slate"
          loading={custQ.loading}
        />
        <KpiCard
          title="Avg / Median Customer Spend"
          value={c ? formatBRL(c.avg_customer_spend) : "—"}
          subtitle={c ? `Median: ${formatBRL(c.median_customer_spend)}` : undefined}
          icon={<Wallet className="h-5 w-5" />}
          accentColor="indigo"
          loading={custQ.loading}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Purchase Frequency Distribution"
          subtitle="Number of delivered orders placed per customer_unique_id"
          loading={custQ.loading}
          error={custQ.error}
          isEmpty={!custQ.loading && (c?.purchase_frequency_distribution.length ?? 0) === 0}
          onRetry={custQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(c?.purchase_frequency_distribution || []).slice(0, 8)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="orders_placed" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [formatNumber(v), "Customers"]} />
              <Bar dataKey="customers_count" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Customer Distribution by State (Top 12)"
          subtitle="Unique customers per Brazilian state"
          loading={custQ.loading}
          error={custQ.error}
          isEmpty={!custQ.loading && (c?.state_distribution.length ?? 0) === 0}
          onRetry={custQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(c?.state_distribution || []).slice(0, 12)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="state" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [formatNumber(v), "Unique Customers"]} />
              <Bar dataKey="unique_customers" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Paginated Customer Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Top Customers by Observed Spend</h3>
            <p className="text-xs text-slate-500">Paginated ledger grouped at customer_unique_id level</p>
          </div>
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search ID or city..."
                aria-label="Search customers by ID or city"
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

        <DataTable
          columns={columns}
          rows={c?.customers || []}
          rowKey={(r) => r.customer_unique_id}
          loading={custQ.loading}
          pagination={c?.pagination}
          onPageChange={setPage}
        />
      </section>
    </div>
  );
};
