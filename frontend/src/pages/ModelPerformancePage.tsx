import React, { useMemo } from "react";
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
import { Award, CheckCircle2, Cpu } from "lucide-react";
import { fetchMlModels } from "../api/client";
import { ChartCard } from "../components/ui/ChartCard";
import { KpiCard } from "../components/ui/KpiCard";
import { EmptyDatabaseCallout, EmptyState, ErrorBanner, InfoCallout } from "../components/ui/StateNotice";
import { useApiQuery } from "../hooks/useApiQuery";
import { formatBRL, formatShortDate } from "../utils/formatters";

export const ModelPerformancePage: React.FC = () => {
  const modelsQ = useApiQuery("ml:models", (sig) => fetchMlModels(false, sig));
  const models = modelsQ.data?.models || [];

  const forecastModel = models.find((m) => m.model_name.includes("forecast"));
  const segModel = models.find((m) => m.model_name.includes("segmentation"));
  const inactModel = models.find((m) => m.model_name.includes("inactivity"));

  const forecastComparisons = useMemo(() => {
    const raw = (forecastModel?.parameters?.comparisons as Array<{
      model: string;
      val_metrics: { mae: number; rmse: number; mape_pct: number };
      test_metrics: { mae: number; rmse: number; mape_pct: number };
    }>) || [];
    return raw.map((c) => ({
      model: c.model,
      test_mae: c.test_metrics.mae,
      test_rmse: c.test_metrics.rmse,
      test_mape: c.test_metrics.mape_pct,
    }));
  }, [forecastModel]);

  const inactivityComparisons = useMemo(() => {
    const raw = (inactModel?.parameters?.comparisons as Array<{
      model: string;
      metrics: { roc_auc: number; balanced_accuracy: number; macro_f1: number };
    }>) || [];
    return raw.map((c) => ({
      model: c.model,
      roc_auc: c.metrics.roc_auc,
      balanced_accuracy: c.metrics.balanced_accuracy,
      macro_f1: c.metrics.macro_f1,
    }));
  }, [inactModel]);

  return (
    <div className="space-y-6">
      {modelsQ.error && <ErrorBanner message={modelsQ.error} onRetry={modelsQ.refetch} />}

      <InfoCallout title="PostgreSQL Model Registry Integration" tone="emerald">
        All evaluation metrics below are queried directly from PostgreSQL <code>model_metrics</code> via{" "}
        <code>GET /api/ml/models</code>. Internal filesystem paths are intentionally omitted for security.
      </InfoCallout>

      {!modelsQ.loading && !modelsQ.error && models.length === 0 && (
        <EmptyDatabaseCallout context="registered ML models in model_metrics" />
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiCard
          title="Segmentation Best Model"
          value={segModel?.model_type || "—"}
          subtitle={
            segModel?.metrics?.silhouette_score != null
              ? `Silhouette: ${String(segModel.metrics.silhouette_score)} | DB: ${String(segModel.metrics.davies_bouldin_score ?? "—")}`
              : undefined
          }
          icon={<Cpu className="h-5 w-5" />}
          accentColor="blue"
          loading={modelsQ.loading}
        />
        <KpiCard
          title="Forecasting Best Model"
          value={forecastModel?.model_type || "—"}
          subtitle={
            forecastModel?.metrics?.rmse != null
              ? `RMSE: ${formatBRL(Number(forecastModel.metrics.rmse))} | MAPE: ${String(forecastModel.metrics.mape_pct)}%`
              : undefined
          }
          icon={<Award className="h-5 w-5" />}
          accentColor="emerald"
          loading={modelsQ.loading}
        />
        <KpiCard
          title="Inactivity Best Model"
          value={inactModel?.model_type || "—"}
          subtitle={
            inactModel?.metrics?.roc_auc != null
              ? `ROC-AUC: ${String(inactModel.metrics.roc_auc)} | Bal. Acc: ${String(inactModel.metrics.balanced_accuracy ?? "—")}`
              : undefined
          }
          icon={<CheckCircle2 className="h-5 w-5" />}
          accentColor="indigo"
          loading={modelsQ.loading}
        />
      </div>

      {/* Model Comparison Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Sales Forecasting Model Comparison (Test MAE & RMSE)"
          subtitle="Lower error indicates better chronological test generalization"
          loading={modelsQ.loading}
          error={modelsQ.error}
          isEmpty={!modelsQ.loading && forecastComparisons.length === 0}
          onRetry={modelsQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={forecastComparisons}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="model" tick={{ fontSize: 10 }} interval={0} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => formatBRL(v)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="test_mae" name="Test MAE (BRL)" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              <Bar dataKey="test_rmse" name="Test RMSE (BRL)" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Inactivity Classification Comparison (Test ROC-AUC & Balanced Acc)"
          subtitle="Comparison against majority-class baseline under class imbalance"
          loading={modelsQ.loading}
          error={modelsQ.error}
          isEmpty={!modelsQ.loading && inactivityComparisons.length === 0}
          onRetry={modelsQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={inactivityComparisons}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="model" tick={{ fontSize: 10 }} interval={0} />
              <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => v.toFixed(4)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="roc_auc" name="ROC-AUC" fill="#2563eb" radius={[4, 4, 0, 0]} />
              <Bar dataKey="balanced_accuracy" name="Balanced Accuracy" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Detailed Registry Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Registered Active Models</h3>
        {!modelsQ.loading && models.length === 0 ? (
          <EmptyState
            title="No Registered Models Yet"
            description="Run the model registration or database seeding command so trained model metrics appear here."
          />
        ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold uppercase text-slate-600">Model Name</th>
                <th className="px-4 py-3 text-left font-semibold uppercase text-slate-600">Algorithm</th>
                <th className="px-4 py-3 text-left font-semibold uppercase text-slate-600">Version</th>
                <th className="px-4 py-3 text-left font-semibold uppercase text-slate-600">Cutoff</th>
                <th className="px-4 py-3 text-left font-semibold uppercase text-slate-600">Trained</th>
                <th className="px-4 py-3 text-left font-semibold uppercase text-slate-600">Evaluation Metrics</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {models.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">{m.model_name}</td>
                  <td className="px-4 py-3 text-slate-700">{m.model_type}</td>
                  <td className="px-4 py-3 text-slate-700">{m.model_version}</td>
                  <td className="px-4 py-3 text-slate-600">{formatShortDate(m.dataset_cutoff)}</td>
                  <td className="px-4 py-3 text-slate-600">{formatShortDate(m.trained_at)}</td>
                  <td className="px-4 py-3 text-slate-700">
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(m.metrics)
                        .filter(([, v]) => typeof v === "number" || typeof v === "string")
                        .map(([k, v]) => (
                          <span key={k} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px]">
                            {k}: {String(v)}
                          </span>
                        ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </section>
    </div>
  );
};
