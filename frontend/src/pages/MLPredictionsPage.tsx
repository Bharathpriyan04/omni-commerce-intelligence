import React, { useMemo, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, BrainCircuit, CheckCircle2, Sparkles } from "lucide-react";
import {
  fetchMlForecast,
  fetchMlSegments,
  fetchSalesOverview,
  predictInactivityRisk,
  extractApiErrorMessage,
} from "../api/client";
import { ChartCard } from "../components/ui/ChartCard";
import { KpiCard } from "../components/ui/KpiCard";
import { ErrorBanner, InfoCallout } from "../components/ui/StateNotice";
import { useApiQuery } from "../hooks/useApiQuery";
import type { InactivityPredictRequest, InactivityPredictResponse } from "../types/api";
import { formatBRL, formatBRLCompact, formatNumber, formatPercent } from "../utils/formatters";

const INITIAL_FORM: InactivityPredictRequest = {
  customer_unique_id: "demo_customer_001",
  recency_at_cutoff_days: 45,
  tenure_days: 120,
  past_order_count: 2,
  past_total_spend: 320.5,
  past_avg_order_value: 160.25,
  past_total_items: 3,
  past_distinct_categories: 2,
  past_avg_review_score: 4.5,
  has_review_history: 1,
  past_late_delivery_rate: 0.0,
  past_avg_delivery_days: 9.5,
  past_credit_card_share: 1.0,
  past_max_installments: 3,
  customer_state: "SP",
};

export const MLPredictionsPage: React.FC = () => {
  const [horizon, setHorizon] = useState<number>(30);
  const [form, setForm] = useState<InactivityPredictRequest>(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [prediction, setPrediction] = useState<InactivityPredictResponse | null>(null);

  const forecastQ = useApiQuery(`ml:forecast:${horizon}`, (sig) => fetchMlForecast(horizon, sig));
  const salesTailQ = useApiQuery("sales:tail_for_ml", (sig) => fetchSalesOverview({}, sig));
  const segmentsQ = useApiQuery("ml:segments", (sig) => fetchMlSegments(sig));

  const combinedForecastSeries = useMemo(() => {
    const recentActual = (salesTailQ.data?.daily_sales || [])
      .filter((d) => d.date >= "2018-07-01" && d.date <= "2018-08-19")
      .map((d) => ({
        date: d.date,
        actual_revenue: d.revenue,
        predicted_revenue: null as number | null,
        band: null as [number, number] | null,
      }));

    const futurePts = (forecastQ.data?.predictions || []).map((p) => ({
      date: p.date,
      actual_revenue: null as number | null,
      predicted_revenue: p.predicted_revenue,
      band: [p.lower_bound_95, p.upper_bound_95] as [number, number],
    }));

    return [...recentActual, ...futurePts];
  }, [salesTailQ.data, forecastQ.data]);

  const validateAndSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors(null);

    if (!/^[A-Za-z]{2}$/.test(form.customer_state.trim())) {
      setFormErrors("Customer state must be a valid 2-letter Brazilian state code (e.g., SP, RJ).");
      return;
    }
    if (form.recency_at_cutoff_days < 0 || form.tenure_days < 0) {
      setFormErrors("Recency and tenure days must be non-negative.");
      return;
    }
    if (form.past_order_count < 1 || form.past_total_items < 1 || form.past_distinct_categories < 1) {
      setFormErrors("Order count, total items, and distinct categories must be at least 1.");
      return;
    }
    if (form.past_late_delivery_rate < 0 || form.past_late_delivery_rate > 1) {
      setFormErrors("Late delivery rate must be between 0.0 and 1.0.");
      return;
    }
    if (form.past_credit_card_share < 0 || form.past_credit_card_share > 1) {
      setFormErrors("Credit card share must be between 0.0 and 1.0.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await predictInactivityRisk({
        ...form,
        customer_state: form.customer_state.trim().toUpperCase(),
      });
      setPrediction(res);
    } catch (err) {
      setFormErrors(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const fc = forecastQ.data;

  return (
    <div className="space-y-8">
      {/* Section A: Sales Forecasting */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">A. Daily Revenue Sales Forecasting</h2>
            <p className="text-xs text-slate-500">
              Chronological forecast generated from the saved {fc?.model_type || "ML"} pipeline.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="horizon-select" className="text-xs font-semibold text-slate-700">
              Forecast Horizon:
            </label>
            <select
              id="horizon-select"
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              <option value={7}>7 Days</option>
              <option value={14}>14 Days</option>
              <option value={30}>30 Days</option>
              <option value={60}>60 Days</option>
              <option value={90}>90 Days</option>
            </select>
          </div>
        </div>

        {fc && (
          <InfoCallout title={`Model: ${fc.model_type} (v${fc.model_version})`} tone="blue">
            {fc.disclaimer}
          </InfoCallout>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard
            title="Test MAE"
            value={fc?.test_metrics.mae != null ? formatBRL(fc.test_metrics.mae) : "—"}
            subtitle="Chronological holdout error"
            icon={<BrainCircuit className="h-5 w-5" />}
            accentColor="blue"
            loading={forecastQ.loading}
          />
          <KpiCard
            title="Test RMSE"
            value={fc?.test_metrics.rmse != null ? formatBRL(fc.test_metrics.rmse) : "—"}
            subtitle="Root mean squared error"
            icon={<Sparkles className="h-5 w-5" />}
            accentColor="indigo"
            loading={forecastQ.loading}
          />
          <KpiCard
            title="Test MAPE"
            value={fc?.test_metrics.mape_pct != null ? formatPercent(fc.test_metrics.mape_pct) : "—"}
            subtitle={`${horizon}-day horizon active`}
            icon={<CheckCircle2 className="h-5 w-5" />}
            accentColor="emerald"
            loading={forecastQ.loading}
          />
        </div>

        <ChartCard
          title={`Historical Daily Sales vs ${horizon}-Day Forecast (BRL)`}
          subtitle="Solid navy = historical actuals; dashed emerald = statistical forecast with 95% interval"
          loading={forecastQ.loading || salesTailQ.loading}
          error={forecastQ.error}
          isEmpty={!forecastQ.loading && !salesTailQ.loading && combinedForecastSeries.length === 0}
          onRetry={forecastQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={combinedForecastSeries} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={18} />
              <YAxis tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} width={76} />
              <Tooltip
                formatter={(val: number | [number, number], name: string) =>
                  Array.isArray(val) ? [`${formatBRL(val[0])} – ${formatBRL(val[1])}`, name] : [formatBRL(val), name]
                }
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area type="monotone" dataKey="band" name="95% Prediction Interval" stroke="none" fill="#bbf7d0" fillOpacity={0.5} />
              <Line type="monotone" dataKey="actual_revenue" name="Historical Actual Revenue" stroke="#0f172a" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="predicted_revenue" name="Forecasted Revenue (Not Actual)" stroke="#16a34a" strokeDasharray="5 4" dot={false} strokeWidth={2.2} />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      {/* Section B: Customer Segmentation Summary */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">B. Customer Segmentation Overview</h2>
          <p className="text-xs text-slate-500">
            RFM + K-Means cluster assignments across {segmentsQ.data ? formatNumber(segmentsQ.data.customers_clustered) : "—"} customers.
          </p>
        </div>

        <ChartCard
          title="Customer Count & Revenue by Segment"
          subtitle={segmentsQ.data ? `${segmentsQ.data.model_type} (v${segmentsQ.data.model_version})` : undefined}
          loading={segmentsQ.loading}
          error={segmentsQ.error}
          isEmpty={!segmentsQ.loading && (segmentsQ.data?.segments.length ?? 0) === 0}
          onRetry={segmentsQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={segmentsQ.data?.segments || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="segment_label" tick={{ fontSize: 10 }} interval={0} />
              <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="right" orientation="right" tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} width={76} />
              <Tooltip
                formatter={(val: number, name: string) =>
                  name.includes("Revenue") ? [formatBRL(val), name] : [formatNumber(val), name]
                }
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar yAxisId="left" dataKey="customer_count" name="Customers" fill="#64748b" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="right" dataKey="total_revenue" name="Total Revenue (BRL)" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      {/* Section C: Customer Inactivity Risk Prediction */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">C. Customer Inactivity Risk Predictor</h2>
          <p className="text-xs text-slate-500">
            Score a customer purchase profile using the saved Logistic Regression pipeline.
          </p>
        </div>

        <InfoCallout title="Important Methodology Disclaimer" tone="amber">
          This endpoint evaluates an <strong>experimental historical purchasing inactivity proxy</strong>{" "}
          (probability of placing zero repeat orders within a 6-month window). It does{" "}
          <strong>not</strong> represent verified customer churn or subscription cancellation.
        </InfoCallout>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <form
            onSubmit={validateAndSubmit}
            className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
            noValidate
          >
            {formErrors && <ErrorBanner message={formErrors} />}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label htmlFor="inact-state" className="block font-semibold text-slate-700 mb-1">
                  Customer State (2-letter)
                </label>
                <input
                  id="inact-state"
                  type="text"
                  maxLength={2}
                  value={form.customer_state}
                  onChange={(e) => setForm({ ...form, customer_state: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label htmlFor="inact-recency" className="block font-semibold text-slate-700 mb-1">
                  Recency (Days)
                </label>
                <input
                  id="inact-recency"
                  type="number"
                  min={0}
                  max={2000}
                  step="1"
                  value={form.recency_at_cutoff_days}
                  onChange={(e) => setForm({ ...form, recency_at_cutoff_days: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label htmlFor="inact-tenure" className="block font-semibold text-slate-700 mb-1">
                  Tenure (Days)
                </label>
                <input
                  id="inact-tenure"
                  type="number"
                  min={0}
                  max={2000}
                  step="1"
                  value={form.tenure_days}
                  onChange={(e) => setForm({ ...form, tenure_days: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label htmlFor="inact-orders" className="block font-semibold text-slate-700 mb-1">
                  Past Order Count
                </label>
                <input
                  id="inact-orders"
                  type="number"
                  min={1}
                  max={500}
                  value={form.past_order_count}
                  onChange={(e) => setForm({ ...form, past_order_count: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label htmlFor="inact-spend" className="block font-semibold text-slate-700 mb-1">
                  Past Total Spend (BRL)
                </label>
                <input
                  id="inact-spend"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.past_total_spend}
                  onChange={(e) => setForm({ ...form, past_total_spend: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label htmlFor="inact-aov" className="block font-semibold text-slate-700 mb-1">
                  Past Avg Order Value (BRL)
                </label>
                <input
                  id="inact-aov"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.past_avg_order_value}
                  onChange={(e) => setForm({ ...form, past_avg_order_value: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label htmlFor="inact-items" className="block font-semibold text-slate-700 mb-1">
                  Past Total Items
                </label>
                <input
                  id="inact-items"
                  type="number"
                  min={1}
                  value={form.past_total_items}
                  onChange={(e) => setForm({ ...form, past_total_items: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label htmlFor="inact-cats" className="block font-semibold text-slate-700 mb-1">
                  Distinct Categories
                </label>
                <input
                  id="inact-cats"
                  type="number"
                  min={1}
                  value={form.past_distinct_categories}
                  onChange={(e) => setForm({ ...form, past_distinct_categories: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label htmlFor="inact-review" className="block font-semibold text-slate-700 mb-1">
                  Avg Review Score (1–5)
                </label>
                <input
                  id="inact-review"
                  type="number"
                  min={1}
                  max={5}
                  step="0.1"
                  value={form.past_avg_review_score ?? 4.0}
                  onChange={(e) => setForm({ ...form, past_avg_review_score: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="inact-late" className="block font-semibold text-slate-700 mb-1">
                  Late Delivery Rate (0–1)
                </label>
                <input
                  id="inact-late"
                  type="number"
                  min={0}
                  max={1}
                  step="0.05"
                  value={form.past_late_delivery_rate}
                  onChange={(e) => setForm({ ...form, past_late_delivery_rate: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="inact-deliv-days" className="block font-semibold text-slate-700 mb-1">
                  Avg Delivery Days
                </label>
                <input
                  id="inact-deliv-days"
                  type="number"
                  min={0}
                  max={365}
                  step="0.5"
                  value={form.past_avg_delivery_days ?? 10}
                  onChange={(e) => setForm({ ...form, past_avg_delivery_days: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="inact-cc" className="block font-semibold text-slate-700 mb-1">
                  Credit Card Share (0–1)
                </label>
                <input
                  id="inact-cc"
                  type="number"
                  min={0}
                  max={1}
                  step="0.1"
                  value={form.past_credit_card_share}
                  onChange={(e) => setForm({ ...form, past_credit_card_share: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? "Scoring Profile..." : "Predict Inactivity Risk"}
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Prediction Output</h3>
              <p className="text-xs text-slate-500 mt-0.5">Live score from saved classifier</p>

              {!prediction ? (
                <div className="mt-8 text-center text-xs text-slate-500 py-8">
                  Submit the customer feature form to compute an inactivity risk score.
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center">
                    <p className="text-xs uppercase font-semibold text-slate-500">Inactivity Risk Score</p>
                    <p className="mt-1 text-3xl font-bold text-slate-900">
                      {(prediction.inactivity_risk_score * 100).toFixed(1)}%
                    </p>
                    <span
                      className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
                        prediction.predicted_inactive === 1
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {prediction.risk_tier}
                    </span>
                  </div>

                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Predicted Class</dt>
                      <dd className="font-semibold text-slate-800">
                        {prediction.predicted_inactive === 1 ? "Inactive Proxy (1)" : "Higher Return Propensity (0)"}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Model Used</dt>
                      <dd className="font-medium text-slate-800">{prediction.model_type}</dd>
                    </div>
                  </dl>

                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{prediction.experimental_disclaimer}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
