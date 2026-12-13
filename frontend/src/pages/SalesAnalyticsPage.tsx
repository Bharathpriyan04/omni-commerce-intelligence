import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DollarSign, ShoppingBag, TrendingUp } from "lucide-react";
import { cleanFilterParams, fetchSalesOverview } from "../api/client";
import { Bars3DPanel } from "../components/three/Bars3DPanel";
import { ChartCard } from "../components/ui/ChartCard";
import { ExportMenu } from "../components/ui/ExportMenu";
import { KpiCard } from "../components/ui/KpiCard";
import { ErrorBanner, InfoCallout } from "../components/ui/StateNotice";
import { useGlobalFilters } from "../context/FilterContext";
import { useApiQuery } from "../hooks/useApiQuery";
import { formatBRL, formatBRLCompact, formatCategoryLabel, formatNumber } from "../utils/formatters";

const COLORS = ["#2563eb", "#0ea5e9", "#10b981", "#f59e0b", "#6366f1"];

export const SalesAnalyticsPage: React.FC = () => {
  const { filters } = useGlobalFilters();
  const filterKey = JSON.stringify(cleanFilterParams(filters));
  const salesQ = useApiQuery(`sales:${filterKey}`, (sig) => fetchSalesOverview(filters, sig));
  const s = salesQ.data;

  const dailySampled = useMemo(() => {
    if (!s) return [];
    if (s.daily_sales.length <= 180) return s.daily_sales;
    const step = Math.ceil(s.daily_sales.length / 180);
    return s.daily_sales.filter((_, i) => i % step === 0 || i === s.daily_sales.length - 1);
  }, [s]);

  const categories = useMemo(
    () => (s?.category_revenue || []).slice(0, 12).map((c) => ({ ...c, label: formatCategoryLabel(c.category) })),
    [s]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-end gap-x-5 gap-y-2">
        <ExportMenu dataset="monthly-sales" label="Monthly sales" params={cleanFilterParams(filters)} />
        <ExportMenu dataset="category-revenue" label="Categories" params={cleanFilterParams(filters)} />
        <ExportMenu dataset="state-revenue" label="States" params={cleanFilterParams(filters)} />
      </div>
      {salesQ.error && <ErrorBanner message={salesQ.error} onRetry={salesQ.refetch} />}
      {s?.filters.revenue_note && (
        <InfoCallout title="Sales Aggregation Basis">{s.filters.revenue_note}</InfoCallout>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Total Sales Revenue"
          value={s ? formatBRL(s.total_revenue) : "—"}
          icon={<DollarSign className="h-5 w-5" />}
          accentColor="blue"
          loading={salesQ.loading}
        />
        <KpiCard
          title="Completed Orders"
          value={s ? formatNumber(s.total_orders) : "—"}
          icon={<ShoppingBag className="h-5 w-5" />}
          accentColor="indigo"
          loading={salesQ.loading}
        />
        <KpiCard
          title="Average Order Value"
          value={s ? formatBRL(s.average_order_value) : "—"}
          icon={<TrendingUp className="h-5 w-5" />}
          accentColor="emerald"
          loading={salesQ.loading}
        />
      </div>

      <Bars3DPanel
        title="Monthly Revenue Skyline (3D)"
        subtitle="One tower per month; height is that month's real completed-order revenue (BRL)"
        rows={(s?.monthly_sales || []).map((m) => ({
          id: m.year_month,
          label: m.year_month,
          value: m.revenue,
          detail: `${formatNumber(m.orders_count)} orders`,
        }))}
        formatValue={formatBRL}
        valueLabel="monthly revenue (BRL)"
        layout="line"
        loading={salesQ.loading}
        error={salesQ.error}
        onRetry={salesQ.refetch}
      />

      <Bars3DPanel
        title="State Revenue Towers (3D)"
        subtitle="One tower per Brazilian state (top 15); height is that state's real completed-order revenue (BRL)"
        rows={(s?.state_revenue || []).slice(0, 15).map((st) => ({
          id: st.state,
          label: st.state,
          value: st.revenue,
          detail: `${formatNumber(st.orders_count)} orders · ${formatNumber(st.unique_customers)} customers`,
        }))}
        formatValue={formatBRL}
        valueLabel="state revenue (BRL)"
        layout="grid"
        loading={salesQ.loading}
        error={salesQ.error}
        onRetry={salesQ.refetch}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Monthly Revenue & Order Volume"
          subtitle="Completed order payments by month (BRL)"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && (s?.monthly_sales.length ?? 0) === 0}
          onRetry={salesQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={s?.monthly_sales || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="year_month" tick={{ fontSize: 11 }} minTickGap={18} />
              <YAxis tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} width={76} />
              <Tooltip formatter={(v: number) => formatBRL(v)} />
              <Area type="monotone" dataKey="revenue" name="Monthly Revenue" stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Daily Revenue Trend"
          subtitle="Daily granularity across active filters"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && dailySampled.length === 0}
          onRetry={salesQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailySampled}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={28} />
              <YAxis tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} width={72} />
              <Tooltip formatter={(v: number) => [formatBRL(v), "Daily Revenue"]} />
              <Line type="monotone" dataKey="revenue" stroke="#0ea5e9" dot={false} strokeWidth={1.8} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Category-Wise Revenue (Top 12)"
          subtitle="Item revenue excluding freight (BRL)"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && categories.length === 0}
          onRetry={salesQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categories} layout="vertical" margin={{ left: 16, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [formatBRL(v), "Category Revenue"]} />
              <Bar dataKey="revenue" fill="#2563eb" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="State-Wise Revenue (Top 15 Brazilian States)"
          subtitle="Order-level payment revenue by customer state"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && (s?.state_revenue.length ?? 0) === 0}
          onRetry={salesQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(s?.state_revenue || []).slice(0, 15)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="state" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} width={76} />
              <Tooltip formatter={(v: number) => [formatBRL(v), "Revenue"]} />
              <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Payment Method Distribution"
          subtitle="Total payment value by method (BRL)"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && (s?.payment_methods.length ?? 0) === 0}
          onRetry={salesQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={s?.payment_methods || []}
                dataKey="total_value"
                nameKey="payment_type"
                cx="50%"
                cy="48%"
                innerRadius={52}
                outerRadius={84}
                paddingAngle={2}
              >
                {(s?.payment_methods || []).map((_, idx) => (
                  <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: number) => formatBRL(v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Order Status Analysis"
          subtitle="All statuses (canceled & unavailable excluded from recognized revenue)"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && (s?.order_status_distribution.length ?? 0) === 0}
          onRetry={salesQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={s?.order_status_distribution || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="order_status" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [formatNumber(v), "Orders"]} />
              <Bar dataKey="orders_count" fill="#6366f1" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
};
