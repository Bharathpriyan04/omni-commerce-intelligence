import React, { useEffect, useMemo } from "react";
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
import {
  Clock,
  DollarSign,
  ShoppingBag,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  cleanFilterParams,
  fetchCustomersOverview,
  fetchDashboardSummary,
  fetchProductsOverview,
  fetchSalesOverview,
} from "../api/client";
import { ExportMenu } from "../components/ui/ExportMenu";
import { ChartCard } from "../components/ui/ChartCard";
import { KpiCard } from "../components/ui/KpiCard";
import { EmptyDatabaseCallout, ErrorBanner, InfoCallout } from "../components/ui/StateNotice";
import { useGlobalFilters } from "../context/FilterContext";
import { useApiQuery } from "../hooks/useApiQuery";
import {
  formatBRL,
  formatBRLCompact,
  formatCategoryLabel,
  formatNumber,
  formatPercent,
} from "../utils/formatters";

const CHART_COLORS = ["#2563eb", "#0ea5e9", "#10b981", "#f59e0b", "#6366f1", "#ec4899"];

export const OverviewPage: React.FC = () => {
  const { filters, setAvailableCategories, setAvailableStates } = useGlobalFilters();
  const filterKey = JSON.stringify(cleanFilterParams(filters));

  const summaryQ = useApiQuery(`dashboard:${filterKey}`, (sig) =>
    fetchDashboardSummary(filters, sig)
  );
  const salesQ = useApiQuery(`sales:${filterKey}`, (sig) =>
    fetchSalesOverview(filters, sig)
  );
  const custQ = useApiQuery(`customers:${filterKey}:p1:s5:`, (sig) =>
    fetchCustomersOverview(filters, 1, 5, "", sig)
  );
  const prodQ = useApiQuery(`products:${filterKey}:p1:s5:revenue:`, (sig) =>
    fetchProductsOverview(filters, 1, 5, "revenue", "", sig)
  );

  useEffect(() => {
    if (summaryQ.data) {
      setAvailableCategories(summaryQ.data.available_categories);
      setAvailableStates(summaryQ.data.available_states);
    }
  }, [summaryQ.data, setAvailableCategories, setAvailableStates]);

  const dailySampled = useMemo(() => {
    if (!salesQ.data) return [];
    const daily = salesQ.data.daily_sales;
    // Downsample evenly only if extremely dense for smooth SVG rendering, keeping endpoints intact
    if (daily.length <= 180) return daily;
    const step = Math.ceil(daily.length / 180);
    return daily.filter((_, idx) => idx % step === 0 || idx === daily.length - 1);
  }, [salesQ.data]);

  const topCategories = useMemo(
    () => (salesQ.data?.category_revenue || []).slice(0, 8).map((c) => ({ ...c, label: formatCategoryLabel(c.category) })),
    [salesQ.data]
  );

  const topStates = useMemo(() => (salesQ.data?.state_revenue || []).slice(0, 10), [salesQ.data]);

  const insights = useMemo(() => {
    if (!summaryQ.data || !salesQ.data || !custQ.data) return [];
    const topCat = salesQ.data.category_revenue[0];
    const topState = salesQ.data.state_revenue[0];
    const topPay = salesQ.data.payment_methods[0];
    const bestMonth = [...salesQ.data.monthly_sales].sort((a, b) => b.revenue - a.revenue)[0];
    const list: { title: string; detail: string }[] = [];
    if (topCat) {
      list.push({
        title: "Top Revenue Category",
        detail: `${formatCategoryLabel(topCat.category)} leads item sales with ${formatBRL(topCat.revenue)} across ${formatNumber(topCat.items_sold)} units.`,
      });
    }
    if (bestMonth) {
      list.push({
        title: "Peak Sales Month",
        detail: `${bestMonth.year_month} recorded the highest completed revenue at ${formatBRL(bestMonth.revenue)} (${formatNumber(bestMonth.orders_count)} orders).`,
      });
    }
    if (topState) {
      list.push({
        title: "Leading Regional Market",
        detail: `${topState.state} contributed ${formatBRL(topState.revenue)} from ${formatNumber(topState.unique_customers)} unique customers.`,
      });
    }
    if (topPay) {
      list.push({
        title: "Primary Payment Channel",
        detail: `${formatCategoryLabel(topPay.payment_type)} processed ${formatBRL(topPay.total_value)} (${topPay.avg_installments.toFixed(2)} avg installments).`,
      });
    }
    list.push({
      title: "Customer Repeat Behavior",
      detail: `${formatNumber(custQ.data.repeat_customers)} repeat customers (${formatPercent(custQ.data.repeat_customer_pct)}) vs ${formatNumber(custQ.data.one_time_customers)} one-time buyers.`,
    });
    return list;
  }, [summaryQ.data, salesQ.data, custQ.data]);

  const d = summaryQ.data;
  const hasActiveFilters = filterKey !== "{}";
  const isUnseededDb = !summaryQ.loading && !summaryQ.error && d !== null && d.total_all_status_orders === 0 && !hasActiveFilters;

  const lifecycleCounts = useMemo(() => {
    const dist = salesQ.data?.order_status_distribution || [];
    let completed = 0;
    let pending = 0;
    let canceled = 0;
    for (const row of dist) {
      if (row.order_status === "delivered") {
        completed += row.orders_count;
      } else if (row.order_status === "canceled" || row.order_status === "unavailable") {
        canceled += row.orders_count;
      } else {
        pending += row.orders_count;
      }
    }
    return { completed, pending, canceled };
  }, [salesQ.data]);

  return (
    <div className="space-y-6">
      {/* Cinematic hero — visual banner only; readouts reuse the summary data already loaded above. */}
      <section
        className="glass relative overflow-hidden rounded-[32px] px-5 py-9 text-[#1C2029] dark:text-white sm:px-8 sm:py-12"
        style={{
          backgroundImage:
            "radial-gradient(900px 420px at 88% -20%, rgba(79,131,241,0.28), transparent 60%), radial-gradient(560px 320px at -8% 110%, rgba(146,114,232,0.24), transparent 55%), radial-gradient(520px 300px at 55% 120%, rgba(32,189,214,0.2), transparent 60%)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-[#3565D6] dark:text-[#8FB2FF]">
          <span>01 // Executive Overview</span>
          <span className="text-[#5C6472] dark:text-slate-400">Olist Dataset — 2016 / 2018</span>
        </div>
        <h2 className="mt-5 text-5xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-7xl lg:text-8xl">
          OMNI <span className="bg-gradient-to-r from-[#4F83F1] to-[#9272E8] bg-clip-text text-transparent">//</span>
          <br />
          COMMERCE
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#4B5563] dark:text-slate-300">
          Intelligence — revenue, customers, delivery &amp; machine learning, read live from PostgreSQL.
        </p>
        <div className="mt-9 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-3xl border border-white/75 bg-white/55 px-4 py-3.5 shadow-[0_14px_36px_rgba(35,45,68,0.08)] backdrop-blur-xl dark:border-white/15 dark:bg-white/10">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9272E8]">Revenue</p>
            <p className="mt-1.5 truncate text-xl font-extrabold tracking-tight sm:text-2xl">
              {d ? formatBRL(d.total_revenue) : "—"}
            </p>
          </div>
          <div className="rounded-3xl border border-white/75 bg-white/55 px-4 py-3.5 shadow-[0_14px_36px_rgba(35,45,68,0.08)] backdrop-blur-xl dark:border-white/15 dark:bg-white/10">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9272E8]">Orders</p>
            <p className="mt-1.5 truncate text-xl font-extrabold tracking-tight sm:text-2xl">
              {d ? formatNumber(d.total_orders) : "—"}
            </p>
          </div>
          <div className="rounded-3xl border border-white/75 bg-white/55 px-4 py-3.5 shadow-[0_14px_36px_rgba(35,45,68,0.08)] backdrop-blur-xl dark:border-white/15 dark:bg-white/10">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9272E8]">Customers</p>
            <p className="mt-1.5 truncate text-xl font-extrabold tracking-tight sm:text-2xl">
              {d ? formatNumber(d.total_customers) : "—"}
            </p>
          </div>
          <div className="rounded-3xl border border-white/75 bg-white/55 px-4 py-3.5 shadow-[0_14px_36px_rgba(35,45,68,0.08)] backdrop-blur-xl dark:border-white/15 dark:bg-white/10">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9272E8]">Modules // Models</p>
            <p className="mt-1.5 truncate text-xl font-extrabold tracking-tight sm:text-2xl">13 // 03 ML</p>
          </div>
        </div>
      </section>
      <div className="flex justify-end">
        <ExportMenu dataset="kpis" label="KPI summary" params={cleanFilterParams(filters)} />
      </div>
      {summaryQ.error && <ErrorBanner message={summaryQ.error} onRetry={summaryQ.refetch} />}

      {isUnseededDb && <EmptyDatabaseCallout context="orders or transactions" />}

      {d?.filters.revenue_note && !isUnseededDb && (
        <InfoCallout title="Revenue & Order Scope" tone="blue">
          {d.filters.revenue_note} Showing {formatNumber(d.total_orders)} recognized orders out of{" "}
          {formatNumber(d.total_all_status_orders)} matching orders across all statuses.
        </InfoCallout>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard
          title="Total Revenue"
          value={d ? formatBRL(d.total_revenue) : "—"}
          subtitle="Completed delivered orders"
          icon={<DollarSign className="h-5 w-5" />}
          accentColor="blue"
          loading={summaryQ.loading}
        />
        <KpiCard
          title="Total Orders"
          value={d ? formatNumber(d.total_orders) : "—"}
          subtitle={d ? `${formatNumber(d.total_all_status_orders)} all statuses` : undefined}
          icon={<ShoppingBag className="h-5 w-5" />}
          accentColor="indigo"
          loading={summaryQ.loading}
        />
        <KpiCard
          title="Total Customers"
          value={d ? formatNumber(d.total_customers) : "—"}
          subtitle="Unique customer accounts"
          icon={<Users className="h-5 w-5" />}
          accentColor="emerald"
          loading={summaryQ.loading}
        />
        <KpiCard
          title="Average Order Value"
          value={d ? formatBRL(d.average_order_value) : "—"}
          subtitle="Order-level payment mean"
          icon={<TrendingUp className="h-5 w-5" />}
          accentColor="blue"
          loading={summaryQ.loading}
        />
        <KpiCard
          title="Late Delivery Rate"
          value={d ? formatPercent(d.delivery_performance.late_delivery_pct) : "—"}
          subtitle={
            d
              ? `${formatNumber(d.delivery_performance.late_orders_count)} late of ${formatNumber(d.delivery_performance.evaluated_orders)}`
              : undefined
          }
          icon={<Clock className="h-5 w-5" />}
          accentColor="rose"
          loading={summaryQ.loading}
        />
        <KpiCard
          title="Average Review Score"
          value={d?.average_review_score != null ? `${d.average_review_score.toFixed(2)} / 5.0` : "—"}
          subtitle="Verified order reviews"
          icon={<Star className="h-5 w-5" />}
          accentColor="amber"
          loading={summaryQ.loading}
        />
      </div>

      {/* Order Lifecycle Status Strip & Top Products */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Completed (Delivered)</p>
            <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
              {salesQ.data ? `${formatNumber(lifecycleCounts.completed)} orders` : "—"}
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            Recognized Revenue
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Pending / In-Transit</p>
            <p className="mt-1 text-lg font-bold text-blue-700 tabular-nums">
              {salesQ.data ? `${formatNumber(lifecycleCounts.pending)} orders` : "—"}
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
            Shipped / Processing
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Cancelled / Unavailable</p>
            <p className="mt-1 text-lg font-bold text-rose-700 tabular-nums">
              {salesQ.data ? `${formatNumber(lifecycleCounts.canceled)} orders` : "—"}
            </p>
          </div>
          <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
            Excluded from Sales
          </span>
        </div>
      </div>

      {/* Revenue Trends */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Monthly Revenue Trend"
          subtitle="Recognized monthly revenue (BRL)"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && (salesQ.data?.monthly_sales.length ?? 0) === 0}
          onRetry={salesQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={salesQ.data?.monthly_sales || []} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={20} />
              <YAxis tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11, fill: "#64748b" }} width={76} />
              <Tooltip formatter={(val: number) => [formatBRL(val), "Revenue"]} />
              <Area type="monotone" dataKey="revenue" stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Daily Sales Trend"
          subtitle="Daily completed revenue trajectory (BRL)"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && dailySampled.length === 0}
          onRetry={salesQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailySampled} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={30} />
              <YAxis tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11, fill: "#64748b" }} width={72} />
              <Tooltip formatter={(val: number) => [formatBRL(val), "Daily Revenue"]} />
              <Line type="monotone" dataKey="revenue" stroke="#0ea5e9" dot={false} strokeWidth={1.8} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Category & Geographic Revenue */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Top Product Categories by Revenue"
          subtitle="Item-level revenue (BRL)"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && topCategories.length === 0}
          onRetry={salesQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topCategories} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val: number) => [formatBRL(val), "Item Revenue"]} />
              <Bar dataKey="revenue" fill="#2563eb" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Geographic Sales Performance (Top 10 States)"
          subtitle="Revenue and customer reach by state"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && topStates.length === 0}
          onRetry={salesQ.refetch}
          heightClass="h-80"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topStates} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="state" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => formatBRLCompact(v)} tick={{ fontSize: 11 }} width={76} />
              <Tooltip formatter={(val: number) => [formatBRL(val), "State Revenue"]} />
              <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Orders by Status, Payment Methods, Purchase Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard
          title="Orders by Status"
          subtitle="Full order lifecycle counts"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && (salesQ.data?.order_status_distribution.length ?? 0) === 0}
          onRetry={salesQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={salesQ.data?.order_status_distribution || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="order_status" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={50} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val: number) => [formatNumber(val), "Orders"]} />
              <Bar dataKey="orders_count" fill="#6366f1" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Payment Method Distribution"
          subtitle="Share of payment volume (BRL)"
          loading={salesQ.loading}
          error={salesQ.error}
          isEmpty={!salesQ.loading && (salesQ.data?.payment_methods.length ?? 0) === 0}
          onRetry={salesQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={salesQ.data?.payment_methods || []}
                dataKey="total_value"
                nameKey="payment_type"
                cx="50%"
                cy="48%"
                innerRadius={48}
                outerRadius={78}
                paddingAngle={2}
              >
                {(salesQ.data?.payment_methods || []).map((_, idx) => (
                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(val: number) => formatBRL(val)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Customer Purchase Frequency"
          subtitle="Orders placed per unique customer"
          loading={custQ.loading}
          error={custQ.error}
          isEmpty={!custQ.loading && (custQ.data?.purchase_frequency_distribution.length ?? 0) === 0}
          onRetry={custQ.refetch}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(custQ.data?.purchase_frequency_distribution || []).slice(0, 6)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="orders_placed" tick={{ fontSize: 11 }} label={{ value: "Orders", position: "insideBottom", offset: -2, fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val: number) => [formatNumber(val), "Customers"]} />
              <Bar dataKey="customers_count" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Top-Selling Products & Live Calculated Business Insights */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">Top-Selling Products by Revenue</h3>
        <p className="text-xs text-slate-500 mt-0.5 mb-3">
          Leading SKUs from PostgreSQL order items under the active filters.
        </p>
        {prodQ.loading ? (
          <p className="text-xs text-slate-500">Loading top products...</p>
        ) : (prodQ.data?.products.length ?? 0) === 0 ? (
          <p className="text-xs text-slate-500">No product sales records available for the current filters.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Product ID</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Category</th>
                  <th className="px-3 py-2 text-right font-semibold text-slate-600">Units Sold</th>
                  <th className="px-3 py-2 text-right font-semibold text-slate-600">Item Revenue</th>
                  <th className="px-3 py-2 text-right font-semibold text-slate-600">Avg Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(prodQ.data?.products || []).map((row) => (
                  <tr key={row.product_id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono text-slate-700">{row.product_id.slice(0, 14)}…</td>
                    <td className="px-3 py-2 text-slate-700">{formatCategoryLabel(row.category)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(row.units_sold)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{formatBRL(row.total_revenue)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {row.avg_review_score != null ? `${row.avg_review_score.toFixed(2)} ★` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">Computed Executive Insights</h3>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">
          Derived directly from live PostgreSQL queries for your active filter selection.
        </p>
        {insights.length === 0 ? (
          <p className="text-xs text-slate-500">
            {summaryQ.loading || salesQ.loading || custQ.loading
              ? "Loading computed insights..."
              : "No order records matched the active filters to compute executive insights."}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {insights.map((ins) => (
              <div key={ins.title} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                <p className="text-xs font-semibold text-blue-700">{ins.title}</p>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">{ins.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
