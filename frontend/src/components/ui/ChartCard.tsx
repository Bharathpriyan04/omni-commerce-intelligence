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
    <section className="relative flex flex-col overflow-hidden border border-slate-200/90 bg-white p-5 shadow-sm before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-gradient-to-r before:from-orange-600 before:via-amber-400 before:to-transparent before:content-['']">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-black uppercase tracking-wide text-slate-900">{title}</h3>
          {subtitle && <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-slate-500">{subtitle}</p>}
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
