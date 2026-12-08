import React from "react";
import { SkeletonBlock } from "./StateNotice";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ReactNode;
  accentColor?: "blue" | "emerald" | "indigo" | "amber" | "rose" | "slate";
  loading?: boolean;
}

const ACCENT_CLASSES: Record<NonNullable<KpiCardProps["accentColor"]>, string> = {
  blue: "bg-blue-50 text-blue-600 border-blue-100",
  emerald: "bg-emerald-50 text-emerald-600 border-emerald-100",
  indigo: "bg-indigo-50 text-indigo-600 border-indigo-100",
  amber: "bg-amber-50 text-amber-600 border-amber-100",
  rose: "bg-rose-50 text-rose-600 border-rose-100",
  slate: "bg-slate-100 text-slate-700 border-slate-200",
};

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  accentColor = "blue",
  loading = false,
}) => {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
          {loading ? (
            <div className="mt-2.5 space-y-2">
              <SkeletonBlock className="h-7 w-28" />
              <SkeletonBlock className="h-3.5 w-36" />
            </div>
          ) : (
            <>
              <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 truncate" title={value}>
                {value}
              </p>
              {subtitle && <p className="mt-1 text-xs text-slate-500 truncate">{subtitle}</p>}
            </>
          )}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${ACCENT_CLASSES[accentColor]}`}>
          {icon}
        </div>
      </div>
    </div>
  );
};
