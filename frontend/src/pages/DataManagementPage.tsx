import React, { useState } from "react";
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { fetchDataStatus, fetchKpiAudit, refreshAnalytics, uploadMarketingFunnel, extractApiErrorMessage } from "../api/client";
import { ChartCard } from "../components/ui/ChartCard";
import { ExportMenu } from "../components/ui/ExportMenu";
import { ErrorBanner, InfoCallout } from "../components/ui/StateNotice";
import { useAuth } from "../context/AuthContext";
import { useApiQuery } from "../hooks/useApiQuery";
import { formatNumber } from "../utils/formatters";

const STATUS_STYLE: Record<string, string> = {
  pass: "text-emerald-700 bg-emerald-50 border-emerald-200",
  fail: "text-rose-700 bg-rose-50 border-rose-200",
  unavailable: "text-amber-800 bg-amber-50 border-amber-200",
};

const fmtVal = (v: number | null) => (v === null || v === undefined ? "Unavailable" : formatNumber(v, 3).replace(/\.?0+$/, ""));

const AdminPanel: React.FC<{ onChanged: () => void }> = ({ onChanged }) => {
  const { authConfigured, isAdmin, login } = useAuth();
  const [user, setUser] = useState("admin");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [leads, setLeads] = useState<File | null>(null);
  const [deals, setDeals] = useState<File | null>(null);

  if (authConfigured === false) {
    return (
      <InfoCallout title="Admin tools are locked">
        Admin login is not configured on this server (set APP_SECRET_KEY of at least 32 characters and ADMIN_PASSWORD_HASH). The
        dashboards stay read-only and public.
      </InfoCallout>
    );
  }

  if (!isAdmin) {
    return (
      <form
        className="space-y-3 max-w-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const err = await login(user, pass);
          setMsg(err ? { ok: false, text: err } : null);
          setPass("");
          setBusy(false);
        }}
      >
        <label className="block text-sm text-slate-700">
          Username
          <input value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm text-slate-700">
          Password
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
        </label>
        <button disabled={busy || !pass} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {busy ? "Signing in..." : "Sign in"}
        </button>
        {msg && <p role="alert" className="text-sm text-rose-600">{msg.text}</p>}
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await refreshAnalytics();
              setMsg({ ok: true, text: `Analytics view refreshed (${formatNumber(r.materialized_view_rows)} orders).` });
              onChanged();
            } catch (err) {
              setMsg({ ok: false, text: extractApiErrorMessage(err) });
            }
            setBusy(false);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Refresh analytics view and clear caches
        </button>
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">Replace marketing funnel data</h3>
        <p className="text-xs text-slate-500">Two CSV files with the Olist funnel columns. Invalid files are rejected and existing data is kept.</p>
        <label className="block text-sm text-slate-700">
          Leads CSV
          <input type="file" accept=".csv" onChange={(e) => setLeads(e.target.files?.[0] ?? null)} className="mt-1 block text-sm" />
        </label>
        <label className="block text-sm text-slate-700">
          Closed deals CSV
          <input type="file" accept=".csv" onChange={(e) => setDeals(e.target.files?.[0] ?? null)} className="mt-1 block text-sm" />
        </label>
        <button
          disabled={busy || !leads || !deals}
          onClick={async () => {
            if (!leads || !deals) return;
            setBusy(true);
            try {
              const r = await uploadMarketingFunnel(leads, deals);
              setMsg({ ok: true, text: `Loaded ${formatNumber(r.marketing_leads)} leads and ${formatNumber(r.closed_deals)} closed deals.` });
              onChanged();
            } catch (err) {
              setMsg({ ok: false, text: extractApiErrorMessage(err) });
            }
            setBusy(false);
          }}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? "Working..." : "Upload and replace"}
        </button>
      </div>
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
};

export const DataManagementPage: React.FC = () => {
  const statusQ = useApiQuery("data-status", (sig) => fetchDataStatus(sig));
  const auditQ = useApiQuery("kpi-audit", (sig) => fetchKpiAudit(sig));
  const a = auditQ.data;
  const st = statusQ.data;

  const refetchAll = () => {
    statusQ.refetch();
    auditQ.refetch();
  };

  return (
    <div className="space-y-6">
      {statusQ.error && <ErrorBanner message={statusQ.error} onRetry={statusQ.refetch} />}

      <ChartCard
        title="KPI Reconciliation"
        subtitle="Each dashboard KPI is recomputed from the base tables with independent SQL"
        loading={auditQ.loading}
        error={auditQ.error}
        onRetry={auditQ.refetch}
        heightClass="h-auto"
        action={<ExportMenu dataset="kpi-audit" />}
      >
        {a && (
          <div className="space-y-3">
            <p className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium ${STATUS_STYLE[a.overall_status]}`}>
              {a.overall_status === "pass" ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
              {a.passed} passed, {a.failed} failed, {a.unavailable} unavailable
              {a.materialized_view_fresh ? "" : " - analytics view is stale"}
            </p>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="py-2 pr-4">Metric</th>
                    <th className="py-2 pr-4 text-right">Dashboard</th>
                    <th className="py-2 pr-4 text-right">Independent</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">How it is calculated</th>
                  </tr>
                </thead>
                <tbody>
                  {a.checks.map((c) => (
                    <tr key={c.metric} className="border-b border-slate-100 align-top">
                      <td className="py-2 pr-4 font-medium">{c.metric}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{fmtVal(c.dashboard_value)}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{fmtVal(c.independent_value)}</td>
                      <td className="py-2 pr-4">
                        <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[c.status]}`}>{c.status}</span>
                      </td>
                      <td className="py-2 text-slate-600">
                        {c.calculation}
                        {c.detail && <span className="block text-xs text-amber-700">{c.detail}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </ChartCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard title="Loaded Data" subtitle="Row counts in the connected database" loading={statusQ.loading} heightClass="h-auto">
          {st && (
            <table className="min-w-full text-sm">
              <tbody>
                {Object.entries(st.table_counts).map(([t, n]) => (
                  <tr key={t} className="border-b border-slate-100">
                    <td className="py-1.5 pr-4">{t}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatNumber(n)}</td>
                  </tr>
                ))}
                <tr>
                  <td className="py-1.5 pr-4 text-slate-500">analytics view (orders)</td>
                  <td className="py-1.5 text-right tabular-nums">{st.materialized_view_rows === null ? "Unavailable" : formatNumber(st.materialized_view_rows)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </ChartCard>

        <ChartCard title="Import History" loading={statusQ.loading} isEmpty={!!st && st.imports.length === 0} heightClass="h-auto">
          {st && (
            <ul className="space-y-2 text-sm">
              {st.imports.map((i) => (
                <li key={i.id} className="rounded-lg border border-slate-200 px-3 py-2">
                  <p className="font-medium">{i.dataset_source}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(i.imported_at).toLocaleString()} · {i.status} · {formatNumber(i.total_raw_records)} raw / {formatNumber(i.total_cleaned_records)} loaded
                  </p>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
      </div>

      <ChartCard title="Admin Tools" subtitle="Sign in to refresh data or upload new files" heightClass="h-auto" action={<ShieldAlert className="h-4 w-4 text-slate-400" aria-hidden />}>
        <AdminPanel onChanged={refetchAll} />
      </ChartCard>
    </div>
  );
};
