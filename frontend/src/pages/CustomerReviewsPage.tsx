import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MessageSquareText, Star, ThumbsDown, ThumbsUp } from "lucide-react";
import { cleanFilterParams, fetchReviewsOverview } from "../api/client";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable, type ColumnDef } from "../components/ui/DataTable";
import { KpiCard } from "../components/ui/KpiCard";
import { ErrorBanner, InfoCallout } from "../components/ui/StateNotice";
import { useGlobalFilters } from "../context/FilterContext";
import { useApiQuery } from "../hooks/useApiQuery";
import type { CategoryReviewPoint } from "../types/api";
import { formatCategoryLabel, formatNumber, formatPercent } from "../utils/formatters";

const SCORE_COLORS: Record<number, string> = {
  1: "#dc2626",
  2: "#f97316",
  3: "#eab308",
  4: "#3b82f6",
  5: "#10b981",
};

export const CustomerReviewsPage: React.FC = () => {
  const { filters } = useGlobalFilters();
  const filterKey = JSON.stringify(cleanFilterParams(filters));
  const revQ = useApiQuery(`reviews:${filterKey}`, (sig) => fetchReviewsOverview(filters, sig));
  const r = revQ.data;

  const fiveStarShare = useMemo(() => {
    const item = r?.review_distribution.find((d) => d.review_score === 5);
    return item ? item.share_pct : null;
  }, [r]);

  const oneStarShare = useMemo(() => {
    const item = r?.review_distribution.find((d) => d.review_score === 1);
    return item ? item.share_pct : null;
  }, [r]);

  const delayImpactText = useMemo(() => {
    if (!r || r.delay_vs_review.length < 2) return null;
    const early = r.delay_vs_review[0];
    const veryLate = r.delay_vs_review[r.delay_vs_review.length - 1];
    return `Orders arriving ${early.delivery_bucket.replace(/^\d+\.\s*/, "")} average ${early.avg_review_score.toFixed(
      2
    )} ★, whereas orders in "${veryLate.delivery_bucket.replace(/^\d+\.\s*/, "")}" drop to ${veryLate.avg_review_score.toFixed(
      2
    )} ★.`;
  }, [r]);

  const columns: ColumnDef<CategoryReviewPoint>[] = [
    { key: "cat", header: "Category", render: (row) => formatCategoryLabel(row.category) },
    { key: "count", header: "Review Count", align: "right", render: (row) => formatNumber(row.review_count) },
    { key: "avg", header: "Average Score", align: "right", render: (row) => `${row.avg_review_score.toFixed(2)} / 5.0` },
  ];

  return (
    <div className="space-y-6">
      {revQ.error && <ErrorBanner message={revQ.error} onRetry={revQ.refetch} />}

      {delayImpactText && (
        <InfoCallout title="Key Customer Satisfaction Driver" tone="blue">
          {delayImpactText} (Ratings are derived from numeric 1–5 star scores; free-text sentiment NLP is not claimed.)
        </InfoCallout>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Average Review Score"
          value={r?.average_review_score != null ? `${r.average_review_score.toFixed(3)} / 5.0` : "—"}
          icon={<Star className="h-5 w-5" />}
          accentColor="amber"
          loading={revQ.loading}
        />
        <KpiCard
          title="Total Verified Reviews"
          value={r ? formatNumber(r.total_reviews) : "—"}
          icon={<MessageSquareText className="h-5 w-5" />}
          accentColor="blue"
          loading={revQ.loading}
        />
        <KpiCard
          title="5-Star Share"
          value={formatPercent(fiveStarShare)}
          icon={<ThumbsUp className="h-5 w-5" />}
          accentColor="emerald"
          loading={revQ.loading}
        />
        <KpiCard
          title="1-Star Share"
          value={formatPercent(oneStarShare)}
          icon={<ThumbsDown className="h-5 w-5" />}
          accentColor="rose"
          loading={revQ.loading}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Review Score Distribution (1 to 5 Stars)"
          subtitle="Count of submitted customer reviews by rating"
          loading={revQ.loading}
          error={revQ.error}
          isEmpty={!revQ.loading && (r?.review_distribution.length ?? 0) === 0}
          onRetry={revQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={r?.review_distribution || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="review_score" tickFormatter={(v) => `${v} ★`} tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [formatNumber(v), "Reviews"]} />
              <Bar dataKey="review_count" radius={[4, 4, 0, 0]}>
                {(r?.review_distribution || []).map((entry) => (
                  <Cell key={entry.review_score} fill={SCORE_COLORS[entry.review_score] || "#2563eb"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Delivery Timeliness vs Review Score"
          subtitle="Mean review rating across delivery delay buckets"
          loading={revQ.loading}
          error={revQ.error}
          isEmpty={!revQ.loading && (r?.delay_vs_review.length ?? 0) === 0}
          onRetry={revQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={r?.delay_vs_review || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="delivery_bucket" tick={{ fontSize: 10 }} interval={0} angle={-14} textAnchor="end" height={54} />
              <YAxis domain={[0, 5]} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [`${v.toFixed(2)} / 5.0`, "Avg Review Score"]} />
              <Bar dataKey="avg_review_score" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Review Scores by Top Categories</h3>
        <DataTable
          columns={columns}
          rows={r?.category_reviews || []}
          rowKey={(row) => row.category}
          loading={revQ.loading}
        />
      </section>
    </div>
  );
};
