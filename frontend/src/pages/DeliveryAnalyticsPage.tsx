import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, CalendarClock, Clock, Truck } from "lucide-react";
import { cleanFilterParams, fetchDeliveryOverview } from "../api/client";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable, type ColumnDef } from "../components/ui/DataTable";
import { KpiCard } from "../components/ui/KpiCard";
import { ErrorBanner } from "../components/ui/StateNotice";
import { useGlobalFilters } from "../context/FilterContext";
import { useApiQuery } from "../hooks/useApiQuery";
import type { StateDeliveryRow } from "../types/api";
import { formatNumber, formatPercent } from "../utils/formatters";

export const DeliveryAnalyticsPage: React.FC = () => {
  const { filters } = useGlobalFilters();
  const filterKey = JSON.stringify(cleanFilterParams(filters));
  const delivQ = useApiQuery(`delivery:${filterKey}`, (sig) => fetchDeliveryOverview(filters, sig));
  const d = delivQ.data;

  const columns: ColumnDef<StateDeliveryRow>[] = [
    { key: "state", header: "State", render: (r) => <strong>{r.state}</strong> },
    { key: "orders", header: "Orders", align: "right", render: (r) => formatNumber(r.orders_count) },
    {
      key: "actual",
      header: "Avg Actual (Days)",
      align: "right",
      render: (r) => (r.avg_delivery_days !== null ? r.avg_delivery_days.toFixed(2) : "—"),
    },
    {
      key: "est",
      header: "Avg Estimated (Days)",
      align: "right",
      render: (r) => (r.avg_estimated_days !== null ? r.avg_estimated_days.toFixed(2) : "—"),
    },
    {
      key: "late",
      header: "Late Delivery %",
      align: "right",
      render: (r) => formatPercent(r.late_delivery_pct),
    },
  ];

  return (
    <div className="space-y-6">
      {delivQ.error && <ErrorBanner message={delivQ.error} onRetry={delivQ.refetch} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Avg Actual Delivery"
          value={d?.summary.avg_delivery_days != null ? `${d.summary.avg_delivery_days.toFixed(2)} days` : "—"}
          subtitle={d?.summary.median_delivery_days != null ? `Median: ${d.summary.median_delivery_days.toFixed(2)} days` : undefined}
          icon={<Truck className="h-5 w-5" />}
          accentColor="blue"
          loading={delivQ.loading}
        />
        <KpiCard
          title="Avg Estimated Window"
          value={d?.summary.avg_estimated_days != null ? `${d.summary.avg_estimated_days.toFixed(2)} days` : "—"}
          subtitle={
            d?.estimated_vs_actual_avg_diff_days != null
              ? `Avg diff: ${d.estimated_vs_actual_avg_diff_days.toFixed(2)} days`
              : undefined
          }
          icon={<CalendarClock className="h-5 w-5" />}
          accentColor="indigo"
          loading={delivQ.loading}
        />
        <KpiCard
          title="Late Delivery Rate"
          value={d ? formatPercent(d.summary.late_delivery_pct) : "—"}
          subtitle={d ? `${formatNumber(d.summary.late_orders_count)} late orders` : undefined}
          icon={<AlertCircle className="h-5 w-5" />}
          accentColor="rose"
          loading={delivQ.loading}
        />
        <KpiCard
          title="Evaluated Orders"
          value={d ? formatNumber(d.summary.evaluated_orders) : "—"}
          subtitle="Orders with actual delivery timestamp"
          icon={<Clock className="h-5 w-5" />}
          accentColor="emerald"
          loading={delivQ.loading}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Actual vs Estimated Delivery Days (Top 15 States)"
          subtitle="Comparing customer-experienced transit days against estimated window"
          loading={delivQ.loading}
          error={delivQ.error}
          isEmpty={!delivQ.loading && (d?.state_performance.length ?? 0) === 0}
          onRetry={delivQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(d?.state_performance || []).slice(0, 15)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="state" tick={{ fontSize: 11 }} />
              <YAxis unit="d" tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => `${v.toFixed(2)} days`} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="avg_delivery_days" name="Actual Days" fill="#2563eb" radius={[4, 4, 0, 0]} />
              <Bar dataKey="avg_estimated_days" name="Estimated Days" fill="#94a3b8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Delivery Timeliness Distribution"
          subtitle="Orders bucketed by days early or late relative to estimated date"
          loading={delivQ.loading}
          error={delivQ.error}
          isEmpty={!delivQ.loading && (d?.delay_distribution.length ?? 0) === 0}
          onRetry={delivQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d?.delay_distribution || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="delay_bucket" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={55} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [formatNumber(v), "Orders"]} />
              <Bar dataKey="orders_count" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">State-Level Delivery Performance</h3>
        <DataTable
          columns={columns}
          rows={d?.state_performance || []}
          rowKey={(r) => r.state}
          loading={delivQ.loading}
        />
      </section>
    </div>
  );
};
