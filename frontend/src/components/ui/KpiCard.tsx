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
    <div className="glass group relative overflow-hidden rounded-3xl p-5 transition-shadow before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-gradient-to-r before:from-[#4F83F1] before:via-[#9272E8] before:to-[#20BDD6] before:content-[''] hover:shadow-[0_22px_56px_rgba(40,52,78,0.16)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C6472] dark:text-slate-400">{title}</p>
          {loading ? (
            <div className="mt-2.5 space-y-2">
              <SkeletonBlock className="h-7 w-28" />
              <SkeletonBlock className="h-3.5 w-36" />
            </div>
          ) : (
            <>
              <p className="mt-2.5 truncate text-3xl font-extrabold leading-none tracking-tight text-[#1C2029] dark:text-white" title={value}>
                {value}
              </p>
              {subtitle && <p className="mt-2 truncate text-[11px] tracking-wide text-[#5C6472] dark:text-slate-400">{subtitle}</p>}
            </>
          )}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border backdrop-blur ${ACCENT_CLASSES[accentColor]}`}>
          {icon}
        </div>
      </div>
    </div>
  );
};
