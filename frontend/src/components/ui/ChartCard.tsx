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
    <section className="glass relative flex flex-col overflow-hidden rounded-3xl p-5 before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-gradient-to-r before:from-[#4F83F1] before:via-[#9272E8] before:to-[#20BDD6] before:content-['']">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[#1C2029]/[0.06] pb-3 dark:border-white/10">
        <div>
          <h3 className="text-base font-bold tracking-tight text-[#1C2029] dark:text-white">{title}</h3>
          {subtitle && <p className="mt-1 text-[11px] tracking-wide text-[#5C6472] dark:text-slate-400">{subtitle}</p>}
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
