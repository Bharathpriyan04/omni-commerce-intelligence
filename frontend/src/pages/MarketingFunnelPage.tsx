import React from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Clock, Handshake, Store, Target } from "lucide-react";
import { fetchMarketingFunnel } from "../api/client";
import { ExportMenu } from "../components/ui/ExportMenu";
import { ChartCard } from "../components/ui/ChartCard";
import { KpiCard } from "../components/ui/KpiCard";
import { ErrorBanner, InfoCallout } from "../components/ui/StateNotice";
import { useApiQuery } from "../hooks/useApiQuery";
import { formatBRL, formatCategoryLabel, formatNumber } from "../utils/formatters";

const label = (v: string) => (v === "not_recorded" ? "Not recorded" : formatCategoryLabel(v));
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "Unavailable" : `${v.toFixed(2)}%`);

export const MarketingFunnelPage: React.FC = () => {
  const q = useApiQuery("marketing-funnel", (sig) => fetchMarketingFunnel(sig));
  const f = q.data;
  const link = f?.marketplace_link;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportMenu dataset="marketing-origin" label="Origin table" />
      </div>
      {q.error && <ErrorBanner message={q.error} onRetry={q.refetch} />}
      {f && (
        <InfoCallout title="About this data">
          {f.notes.map((n) => (
            <span key={n} className="block">
              {n}
            </span>
          ))}
        </InfoCallout>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Marketing Qualified Leads"
          value={f ? formatNumber(f.total_leads) : "—"}
          icon={<Target className="h-5 w-5" />}
          loading={q.loading}
        />
        <KpiCard
          title="Closed Deals"
          value={f ? formatNumber(f.total_closed_deals) : "—"}
          subtitle={f ? `${pct(f.overall_conversion_pct)} of leads` : undefined}
          icon={<Handshake className="h-5 w-5" />}
          accentColor="emerald"
          loading={q.loading}
        />
        <KpiCard
          title="Median Days to Close"
          value={f?.days_to_close_median != null ? formatNumber(f.days_to_close_median, 1) : f ? "Unavailable" : "—"}
          subtitle={f?.days_to_close_mean != null ? `Mean ${formatNumber(f.days_to_close_mean, 1)} days` : undefined}
          icon={<Clock className="h-5 w-5" />}
          accentColor="indigo"
          loading={q.loading}
        />
        <KpiCard
          title="Closed-deal Sellers Found in Marketplace"
          value={link ? `${formatNumber(link.sellers_found_in_marketplace)} / ${formatNumber(link.closed_deal_sellers)}` : "—"}
          subtitle={link ? `${pct(link.coverage_pct)} coverage` : undefined}
          icon={<Store className="h-5 w-5" />}
          accentColor="amber"
          loading={q.loading}
        />
      </div>

      {f && (
        <p className="text-sm text-slate-600">
          Close time uses {formatNumber(f.deals_with_valid_close_time)} deals with a valid date
          {f.deals_excluded_negative_close_time ? ` (${f.deals_excluded_negative_close_time} excluded: recorded as won before first contact)` : ""}.
          Delivered item revenue of the {formatNumber(link?.sellers_found_in_marketplace)} matched sellers:{" "}
          {link?.delivered_item_revenue_of_matched_sellers != null ? formatBRL(link.delivered_item_revenue_of_matched_sellers) : "Unavailable"}.
        </p>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Leads and Closed Deals by Origin"
          subtitle="Conversion = closed deals / leads for that origin"
          loading={q.loading}
          error={q.error}
          isEmpty={!!f && f.by_origin.length === 0}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(f?.by_origin || []).map((o) => ({ ...o, name: label(o.origin) }))} margin={{ left: 8, right: 8, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" angle={-30} textAnchor="end" interval={0} tick={{ fontSize: 11 }} height={60} />
              <YAxis tick={{ fontSize: 11 }} domain={[0, "auto"]} />
              <Tooltip
                formatter={(v: number, n: string, p) =>
                  n === "Closed deals" ? [`${v} (${pct(p.payload.conversion_pct)})`, n] : [v, n]
                }
              />
              <Legend />
              <Bar dataKey="leads" name="Leads" fill="#2563eb" />
              <Bar dataKey="closed_deals" name="Closed deals" fill="#10b981" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Monthly Leads vs Closed Deals"
          subtitle="By first-contact month and won month"
          loading={q.loading}
          error={q.error}
          isEmpty={!!f && f.monthly.length === 0}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={f?.monthly || []} margin={{ left: 8, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} domain={[0, "auto"]} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="leads" name="Leads" stroke="#2563eb" dot={false} />
              <Line type="monotone" dataKey="closed_deals" name="Closed deals" stroke="#10b981" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard title="Closed Deals by Business Segment" loading={q.loading} error={q.error} isEmpty={!!f && f.by_segment.length === 0} heightClass="h-auto">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-4">Segment</th>
                <th className="py-2 pr-4 text-right">Closed deals</th>
                <th className="py-2 pr-4 text-right">With declared revenue</th>
                <th className="py-2 text-right">Median declared monthly revenue</th>
              </tr>
            </thead>
            <tbody>
              {(f?.by_segment || []).map((s) => (
                <tr key={s.business_segment} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{label(s.business_segment)}</td>
                  <td className="py-2 pr-4 text-right">{formatNumber(s.closed_deals)}</td>
                  <td className="py-2 pr-4 text-right">{formatNumber(s.deals_with_declared_revenue)}</td>
                  <td className="py-2 text-right">
                    {s.median_declared_monthly_revenue != null ? formatBRL(s.median_declared_monthly_revenue) : "Unavailable"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
};
