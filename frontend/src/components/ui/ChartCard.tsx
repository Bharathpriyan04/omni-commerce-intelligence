import React from "react";
import { ChartSkeleton, EmptyState, ErrorBanner } from "./StateNotice";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  loading?: boolean;
  error?: string | null;
  isEmpty?: boolean;
  onRetry?: () => void;
  action?: React.ReactNode;
  heightClass?: string;
  children: React.ReactNode;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  loading = false,
  error = null,
  isEmpty = false,
  onRetry,
  action,
  heightClass = "h-72",
  children,
}) => {
  return (
    <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      <div className={`w-full ${heightClass}`}>
        {loading ? (
          <ChartSkeleton heightClass={heightClass} />
        ) : error ? (
          <ErrorBanner message={error} onRetry={onRetry} />
        ) : isEmpty ? (
          <EmptyState />
        ) : (
          children
        )}
      </div>
    </section>
  );
};
