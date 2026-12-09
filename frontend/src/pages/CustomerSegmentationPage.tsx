import React, { Suspense, lazy, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Layers, PieChart as PieIcon, Users } from "lucide-react";
import { fetchSegmentationSummary } from "../api/client";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable, type ColumnDef } from "../components/ui/DataTable";
import { KpiCard } from "../components/ui/KpiCard";
import { ErrorBanner, InfoCallout } from "../components/ui/StateNotice";
import { useApiQuery } from "../hooks/useApiQuery";
import type { SegmentProfilePoint } from "../types/api";
import { formatBRL, formatNumber, formatPercent, formatShortDate } from "../utils/formatters";

const SegmentGalaxy = lazy(() => import("../components/three/SegmentGalaxy"));

const SEGMENT_COLORS = ["#2563eb", "#0ea5e9", "#f59e0b", "#10b981"];

export const CustomerSegmentationPage: React.FC = () => {
  const segQ = useApiQuery("segmentation:summary", (sig) => fetchSegmentationSummary(sig));
  const data = segQ.data;
  const [selectedCluster, setSelectedCluster] = useState<number | null>(null);
  const selected = data?.segments.find((x) => x.cluster_id === selectedCluster) ?? null;

  const columns: ColumnDef<SegmentProfilePoint>[] = [
    {
      key: "label",
      header: "Segment Label",
      render: (r) => <span className="font-semibold text-slate-900">{r.segment_label}</span>,
    },
    { key: "count", header: "Customers", align: "right", render: (r) => formatNumber(r.customer_count) },
    { key: "share", header: "Customer %", align: "right", render: (r) => formatPercent(r.customer_share_pct) },
    { key: "recency", header: "Avg Recency (d)", align: "right", render: (r) => r.mean_recency_days.toFixed(1) },
    { key: "freq", header: "Avg Freq", align: "right", render: (r) => r.mean_frequency.toFixed(2) },
    { key: "rep", header: "Repeat %", align: "right", render: (r) => formatPercent(r.repeat_customer_pct, 1) },
    { key: "monetary", header: "Avg Spend", align: "right", render: (r) => formatBRL(r.mean_monetary) },
    { key: "rev", header: "Total Revenue", align: "right", render: (r) => formatBRL(r.total_revenue) },
    { key: "rev_share", header: "Revenue %", align: "right", render: (r) => formatPercent(r.revenue_share_pct) },
  ];

  return (
    <div className="space-y-6">
      {segQ.error && <ErrorBanner message={segQ.error} onRetry={segQ.refetch} />}

      {data && (
        <InfoCallout title="RFM + K-Means Segmentation Model" tone="emerald">
          Generated from saved model <strong>{data.model_type}</strong> (v{data.model_version}) using
          reference date {formatShortDate(data.reference_date)}. Silhouette Score:{" "}
          <strong>{String(data.evaluation_metrics.silhouette_score ?? "—")}</strong> | Davies-Bouldin:{" "}
          <strong>{String(data.evaluation_metrics.davies_bouldin_score ?? "—")}</strong>.
        </InfoCallout>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Customers Clustered"
          value={data ? formatNumber(data.customers_clustered) : "—"}
          subtitle="Delivered unique customers"
          icon={<Users className="h-5 w-5" />}
          accentColor="blue"
          loading={segQ.loading}
        />
        <KpiCard
          title="Optimal Clusters (k)"
          value={data ? String(data.optimal_k) : "—"}
          subtitle={data?.model_type || "KMeans"}
          icon={<Layers className="h-5 w-5" />}
          accentColor="indigo"
          loading={segQ.loading}
        />
        <KpiCard
          title="Silhouette Score"
          value={data ? String(data.evaluation_metrics.silhouette_score ?? "—") : "—"}
          subtitle="Selected across k=3..6"
          icon={<PieIcon className="h-5 w-5" />}
          accentColor="emerald"
          loading={segQ.loading}
        />
      </div>

      <ChartCard
        title="3D Customer Segment Space"
        subtitle="Interactive view of RFM segment centroids from the saved K-Means model"
        loading={segQ.loading}
        error={segQ.error}
        isEmpty={!segQ.loading && (data?.segments.length ?? 0) === 0}
        onRetry={segQ.refetch}
        heightClass="h-auto"
      >
        <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-slate-200" />}>
          <SegmentGalaxy segments={data?.segments || []} selectedId={selectedCluster} onSelect={setSelectedCluster} />
        </Suspense>
        {selected && (
          <p className="mt-2 text-xs text-slate-700" aria-live="polite">
            Selected <strong>{selected.segment_label}</strong>: {formatNumber(selected.customer_count)} customers,
            {" "}{formatPercent(selected.revenue_share_pct)} of revenue, average spend {formatBRL(selected.mean_monetary)}.
          </p>
        )}
      </ChartCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Customer Segment Distribution (Donut)"
          subtitle="Share of clustered customers per segment"
          loading={segQ.loading}
          error={segQ.error}
          isEmpty={!segQ.loading && (data?.segments.length ?? 0) === 0}
          onRetry={segQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data?.segments || []}
                dataKey="customer_count"
                nameKey="segment_label"
                cx="50%"
                cy="48%"
                innerRadius={58}
                outerRadius={92}
                paddingAngle={2}
              >
                {(data?.segments || []).map((_, idx) => (
                  <Cell key={idx} fill={SEGMENT_COLORS[idx % SEGMENT_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(val: number) => formatNumber(val)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Customer Share vs Revenue Contribution (%)"
          subtitle="Comparing segment headcount share against revenue share"
          loading={segQ.loading}
          error={segQ.error}
          isEmpty={!segQ.loading && (data?.segments.length ?? 0) === 0}
          onRetry={segQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.segments || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="segment_label" tick={{ fontSize: 10 }} interval={0} angle={-12} textAnchor="end" height={54} />
              <YAxis unit="%" tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => `${v.toFixed(2)}%`} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="customer_share_pct" name="Customer Share %" fill="#64748b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="revenue_share_pct" name="Revenue Share %" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900 mb-1">Segment RFM Characteristics</h3>
        <p className="text-xs text-slate-500 mb-4">
          Actual cluster profiles computed from PostgreSQL delivered orders and scored via the saved K-Means pipeline.
        </p>
        <DataTable
          columns={columns}
          rows={data?.segments || []}
          rowKey={(r) => String(r.cluster_id)}
          loading={segQ.loading}
        />
      </section>
    </div>
  );
};
