import React, { useMemo } from "react";
import { BrainCircuit, Database, Lightbulb } from "lucide-react";
import {
  cleanFilterParams,
  fetchCustomersOverview,
  fetchMlForecast,
  fetchReviewsOverview,
  fetchSalesOverview,
  fetchSegmentationSummary,
} from "../api/client";
import { EmptyState, ErrorBanner, InfoCallout, SkeletonBlock } from "../components/ui/StateNotice";
import { useGlobalFilters } from "../context/FilterContext";
import { useApiQuery } from "../hooks/useApiQuery";
import { formatBRL, formatCategoryLabel, formatNumber, formatPercent } from "../utils/formatters";

export const DataInsightsPage: React.FC = () => {
  const { filters } = useGlobalFilters();
  const filterKey = JSON.stringify(cleanFilterParams(filters));

  const salesQ = useApiQuery(`sales:${filterKey}`, (sig) => fetchSalesOverview(filters, sig));
  const custQ = useApiQuery(`customers:${filterKey}:p1:s5:`, (sig) =>
    fetchCustomersOverview(filters, 1, 5, "", sig)
  );
  const revQ = useApiQuery(`reviews:${filterKey}`, (sig) => fetchReviewsOverview(filters, sig));
  const segQ = useApiQuery("segmentation:summary", (sig) => fetchSegmentationSummary(sig));
  const fcstQ = useApiQuery("ml:forecast:7", (sig) => fetchMlForecast(7, sig));

  const calculatedInsights = useMemo(() => {
    const items: { title: string; metric: string; interpretation: string }[] = [];
    if (salesQ.data) {
      const topCat = salesQ.data.category_revenue[0];
      if (topCat) {
        items.push({
          title: "Highest-Revenue Product Category",
          metric: `${formatCategoryLabel(topCat.category)} — ${formatBRL(topCat.revenue)}`,
          interpretation: `Generated across ${formatNumber(topCat.items_sold)} units (${formatNumber(topCat.orders_count)} orders) at an average unit price of ${formatBRL(topCat.avg_price)}.`,
        });
      }
      const bestMonth = [...salesQ.data.monthly_sales].sort((a, b) => b.revenue - a.revenue)[0];
      if (bestMonth) {
        items.push({
          title: "Best-Performing Sales Period",
          metric: `${bestMonth.year_month} — ${formatBRL(bestMonth.revenue)}`,
          interpretation: `Captured ${formatNumber(bestMonth.orders_count)} completed orders with an AOV of ${formatBRL(bestMonth.avg_order_value)}.`,
        });
      }
    }

    if (custQ.data) {
      items.push({
        title: "Customer Repeat Purchase Contribution",
        metric: `${formatNumber(custQ.data.repeat_customers)} repeat buyers (${formatPercent(custQ.data.repeat_customer_pct)})`,
        interpretation: `Out of ${formatNumber(custQ.data.total_customers)} unique customers, ${formatNumber(custQ.data.one_time_customers)} placed a single order (median spend ${formatBRL(custQ.data.median_customer_spend)}).`,
      });
    }

    if (revQ.data && revQ.data.delay_vs_review.length >= 2) {
      const first = revQ.data.delay_vs_review[0];
      const last = revQ.data.delay_vs_review[revQ.data.delay_vs_review.length - 1];
      items.push({
        title: "Delivery Timeliness Impact on Reviews",
        metric: `${first.avg_review_score.toFixed(2)} ★ (Early) vs ${last.avg_review_score.toFixed(2)} ★ (Very Late)`,
        interpretation: `On-time and early fulfillment protects satisfaction, while >7-day delays cut ratings by ${(first.avg_review_score - last.avg_review_score).toFixed(2)} stars.`,
      });
    }

    if (segQ.data && segQ.data.segments.length > 0) {
      const topSeg = segQ.data.segments[0];
      items.push({
        title: "Top Revenue-Contributing Customer Segment",
        metric: `${topSeg.segment_label} — ${formatPercent(topSeg.revenue_share_pct)} of revenue`,
        interpretation: `Comprises ${formatNumber(topSeg.customer_count)} customers (${formatPercent(topSeg.customer_share_pct)} of base) generating ${formatBRL(topSeg.total_revenue)}.`,
      });
    }

    return items;
  }, [salesQ.data, custQ.data, revQ.data, segQ.data]);

  const loadingAny = salesQ.loading || custQ.loading || revQ.loading || segQ.loading;
  const firstError = salesQ.error || custQ.error || revQ.error || segQ.error;

  const next7Sum = useMemo(() => {
    if (!fcstQ.data) return null;
    return fcstQ.data.predictions.reduce((acc, p) => acc + p.predicted_revenue, 0);
  }, [fcstQ.data]);

  return (
    <div className="space-y-6">
      {firstError && <ErrorBanner message={firstError} />}

      <InfoCallout title="Calculated Facts vs Machine Learning Forecasts" tone="blue">
        This page strictly separates historical metrics queried from PostgreSQL from forward-looking ML estimates.
      </InfoCallout>

      {/* Historical SQL-Derived Insights */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">Calculated Business Insights (Historical PostgreSQL Data)</h2>
        </div>

        {loadingAny && calculatedInsights.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SkeletonBlock className="h-28" />
            <SkeletonBlock className="h-28" />
          </div>
        ) : calculatedInsights.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <EmptyState
              title="No Historical Insights Available"
              description="No PostgreSQL records matched the active filters. Import the dataset or widen your filters."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {calculatedInsights.map((item) => (
              <div key={item.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold uppercase tracking-wider">
                  <Lightbulb className="h-4 w-4" />
                  <span>{item.title}</span>
                </div>
                <p className="mt-2 text-lg font-bold text-slate-900">{item.metric}</p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.interpretation}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ML Predictions Summary */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-4 w-4 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-900">Machine Learning Projections (Model Estimates — Not Actuals)</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              7-Day Forward Sales Projection
            </p>
            <p className="mt-2 text-lg font-bold text-slate-900">
              {next7Sum != null ? formatBRL(next7Sum) : fcstQ.error ? "Forecast unavailable" : "Loading forecast..."}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Projected by {fcstQ.data?.model_type || "forecasting model"} (Test MAPE:{" "}
              {fcstQ.data?.test_metrics.mape_pct ?? "—"}%). Subject to recursive uncertainty bounds.
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Historical Inactivity Risk Modeling
            </p>
            <p className="mt-2 text-lg font-bold text-slate-900">Experimental Repeat-Purchase Proxy</p>
            <p className="mt-1 text-xs text-slate-600">
              Available interactively on the ML Predictions page. Reflects historical 6-month repeat propensity under Olist&apos;s ~3% repeat rate—not confirmed churn.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
