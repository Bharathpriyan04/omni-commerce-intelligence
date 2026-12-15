import React from "react";
import { AlertTriangle, Inbox, Info, RefreshCw } from "lucide-react";

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = "h-4 w-full" }) => (
  <div className={`animate-pulse rounded-md bg-slate-200/80 ${className}`} aria-hidden="true" />
);

export const ChartSkeleton: React.FC<{ heightClass?: string }> = ({ heightClass = "h-64" }) => (
  <div className={`flex flex-col justify-between p-2 ${heightClass}`} aria-label="Loading chart">
    <div className="flex items-end gap-3 h-full pt-4">
      <div className="w-full bg-slate-100 rounded-t-md h-2/5 animate-pulse" />
      <div className="w-full bg-slate-200 rounded-t-md h-3/5 animate-pulse" />
      <div className="w-full bg-slate-100 rounded-t-md h-4/5 animate-pulse" />
      <div className="w-full bg-slate-200 rounded-t-md h-3/4 animate-pulse" />
      <div className="w-full bg-slate-100 rounded-t-md h-1/2 animate-pulse" />
      <div className="w-full bg-slate-200 rounded-t-md h-5/6 animate-pulse" />
    </div>
  </div>
);

export const ErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
  >
    <div className="flex items-start gap-2.5">
      <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">Unable to load data</p>
        <p className="text-rose-700 mt-0.5">{message}</p>
      </div>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 transition-colors"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Retry
      </button>
    )}
  </div>
);

export const EmptyState: React.FC<{
  title?: string;
  description?: string;
}> = ({
  title = "No matching records",
  description = "No data matched the selected filters. Try widening the date range or clearing filters.",
}) => (
  <div className="flex flex-col items-center justify-center py-10 px-4 text-center text-slate-500">
    <div className="rounded-full bg-slate-100 p-3 mb-3">
      <Inbox className="h-6 w-6 text-slate-400" />
    </div>
    <p className="text-sm font-semibold text-slate-700">{title}</p>
    <p className="text-xs text-slate-500 mt-1 max-w-sm">{description}</p>
  </div>
);

export const InfoCallout: React.FC<{
  title: string;
  children: React.ReactNode;
  tone?: "blue" | "amber" | "emerald";
}> = ({ title, children, tone = "blue" }) => {
  const styles = {
    blue: "border-blue-200 bg-blue-50/70 text-blue-900",
    amber: "border-amber-200 bg-amber-50/80 text-amber-900",
    emerald: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
  }[tone];

  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>
      <div className="flex items-start gap-2.5">
        <Info className="h-4 w-4 mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">{title}</p>
          <div className="mt-0.5 text-xs leading-relaxed opacity-90">{children}</div>
        </div>
      </div>
    </div>
  );
};

export const EmptyDatabaseCallout: React.FC<{ context?: string }> = ({
  context = "analytics records",
}) => (
  <InfoCallout title="No Imported Records Found in Database" tone="amber">
    The connected PostgreSQL database schema is ready, but it currently contains <strong>0</strong>{" "}
    {context}. Metric values of <code>R$ 0.00</code> or <code>0</code> reflect an empty database rather
    than calculated activity. Import the processed Olist dataset by running{" "}
    <code>cd backend &amp;&amp; python app/utils/seed_database.py</code> against your{" "}
    <code>DATABASE_URL</code>, then refresh this page.
  </InfoCallout>
);
