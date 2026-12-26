import React, { useState } from "react";
import { Bell, CheckCircle2, LogOut, Menu, Moon, Play, RotateCcw, ServerCrash, Sparkles, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../hooks/useTheme";
import { fetchHealth } from "../../api/client";
import { useGlobalFilters } from "../../context/FilterContext";
import { useApiQuery } from "../../hooks/useApiQuery";
import { formatCategoryLabel } from "../../utils/formatters";
import type { OrderStatus } from "../../types/api";

interface TopbarProps {
  pageTitle: string;
  showFilters?: boolean;
  onOpenMobileMenu: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  pageTitle,
  showFilters = true,
  onOpenMobileMenu,
}) => {
  const {
    filters,
    setFilters,
    resetFilters,
    availableCategories,
    availableStates,
    slowNotices,
    dismissNotices,
  } = useGlobalFilters();

  const [notifOpen, setNotifOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const { isAdmin, logout } = useAuth();
  const { data: health } = useApiQuery("health", (signal) => fetchHealth(signal), 60_000);

  const hasActiveFilters = Boolean(
    filters.start_date || filters.end_date || filters.category || filters.state || filters.order_status
  );

  return (
    <header className="glass-strong sticky top-3 z-30 mx-3 mt-3 rounded-[28px] sm:mx-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-full border border-white/70 bg-white/55 text-[#3F4756] shadow-[0_8px_24px_rgba(40,50,70,0.07)] backdrop-blur-xl hover:bg-white/85 hover:text-[#3565D6] dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20 p-2 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-[#9272E8]">
              OMNI // COMMERCE INTELLIGENCE
            </p>
            <h1 className="mt-1 text-2xl font-extrabold leading-none tracking-tight text-[#1C2029] dark:text-white sm:text-3xl">{pageTitle}</h1>
            <p className="mt-1.5 text-[11px] tracking-wide text-[#5C6472] dark:text-slate-400">
              AI-Powered E-Commerce Business Analytics Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Reopen the cinematic 3D showcase overlay */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("omni:show-intro"))}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#4F83F1] to-[#9272E8] px-4 py-2 text-xs font-semibold tracking-wide text-white shadow-[0_14px_30px_-10px_rgba(79,131,241,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-10px_rgba(146,114,232,0.7)] active:scale-[0.98]"
          >
            <span className="relative flex h-5 w-5 items-center justify-center rounded-full bg-white/25">
              <Play className="h-3 w-3 fill-current" />
            </span>
            Watch Intro
            <Sparkles className="h-3.5 w-3.5 opacity-90" />
          </button>

          {/* Backend health indicator */}
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold tracking-wide backdrop-blur sm:inline-flex ${
              health?.status === "healthy"
                ? "border-white/70 bg-[#35B9A1]/15 text-[#1D8A72]"
                : "border-white/70 bg-[#9272E8]/15 text-[#6D4FC4]"
            }`}
          >
            {health?.status === "healthy" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <ServerCrash className="h-3.5 w-3.5" />
            )}
            <span>{health ? `API ${health.status} (${health.models_loaded} ML)` : "Checking API..."}</span>
          </div>

          <button
            type="button"
            onClick={toggle}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="rounded-full border border-white/70 bg-white/55 text-[#3F4756] shadow-[0_8px_24px_rgba(40,50,70,0.07)] backdrop-blur-xl hover:bg-white/85 hover:text-[#3565D6] dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20 p-2" 
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/55 text-[#3F4756] shadow-[0_8px_24px_rgba(40,50,70,0.07)] backdrop-blur-xl hover:bg-white/85 hover:text-[#3565D6] dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20 px-3 py-1.5 text-[11px] font-semibold tracking-wide" 
            >
              <LogOut className="h-3.5 w-3.5" /> Admin sign out
            </button>
          ) : (
            <Link
              to="/data"
              className="hidden rounded-full border border-white/70 bg-white/55 text-[#3F4756] shadow-[0_8px_24px_rgba(40,50,70,0.07)] backdrop-blur-xl hover:bg-white/85 hover:text-[#3565D6] dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20 px-3 py-1.5 text-[11px] font-semibold tracking-wide sm:inline-flex" 
            >
              Admin sign in
            </Link>
          )}

          {/* Notification bell for slow query notices */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="System notifications"
              className="relative rounded-full border border-white/70 bg-white/55 text-[#3F4756] shadow-[0_8px_24px_rgba(40,50,70,0.07)] backdrop-blur-xl hover:bg-white/85 hover:text-[#3565D6] dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20 p-2" 
            >
              <Bell className="h-4 w-4" />
              {slowNotices.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-[#4F83F1] to-[#9272E8] text-[10px] font-bold text-white shadow-[0_6px_16px_rgba(79,131,241,0.45)]">
                  {slowNotices.length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="glass-strong absolute right-0 z-40 mt-2 w-80 rounded-3xl p-4">
                <div className="mb-2 flex items-center justify-between border-b border-[#1C2029]/[0.06] pb-2 dark:border-white/10">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1C2029] dark:text-white">API Telemetry & Notices</span>
                  {slowNotices.length > 0 && (
                    <button
                      type="button"
                      onClick={dismissNotices}
                      className="text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {slowNotices.length === 0 ? (
                  <p className="py-2 text-xs text-[#5C6472] dark:text-slate-400">
                    No slow endpoint alerts. Cached responses active across routes.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-56 overflow-y-auto">
                    {slowNotices.map((n, idx) => (
                      <li key={idx} className="rounded-2xl bg-[#9272E8]/12 px-3 py-2 text-xs text-[#3F4756] dark:text-slate-200">
                        <p className="font-semibold">Slow query detected ({(n.durationMs / 1000).toFixed(1)}s)</p>
                        <p className="text-[11px] opacity-80 truncate">{n.endpoint}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Global filter bar */}
      {showFilters && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-[#1C2029]/[0.06] px-4 py-3 text-xs dark:border-white/10 sm:px-6">
          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-start-date" className="font-medium text-[#5C6472] dark:text-slate-400">
              From
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.start_date || ""}
              min="2016-09-01"
              max="2018-10-31"
              onChange={(e) => setFilters((prev) => ({ ...prev, start_date: e.target.value }))}
              className="rounded-full border border-white/70 bg-white/60 px-3 py-1.5 text-xs text-[#3F4756] shadow-sm backdrop-blur focus:border-[#4F83F1] focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-end-date" className="font-medium text-[#5C6472] dark:text-slate-400">
              To
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.end_date || ""}
              min="2016-09-01"
              max="2018-10-31"
              onChange={(e) => setFilters((prev) => ({ ...prev, end_date: e.target.value }))}
              className="rounded-full border border-white/70 bg-white/60 px-3 py-1.5 text-xs text-[#3F4756] shadow-sm backdrop-blur focus:border-[#4F83F1] focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-state" className="font-medium text-[#5C6472] dark:text-slate-400">
              State
            </label>
            <select
              id="filter-state"
              value={filters.state || ""}
              onChange={(e) => setFilters((prev) => ({ ...prev, state: e.target.value }))}
              className="rounded-full border border-white/70 bg-white/60 px-3 py-1.5 text-xs text-[#3F4756] shadow-sm backdrop-blur focus:border-[#4F83F1] focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
            >
              <option value="">All States</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-category" className="font-medium text-[#5C6472] dark:text-slate-400">
              Category
            </label>
            <select
              id="filter-category"
              value={filters.category || ""}
              onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
              className="max-w-[200px] rounded-full border border-white/70 bg-white/60 px-3 py-1.5 text-xs text-[#3F4756] shadow-sm backdrop-blur focus:border-[#4F83F1] focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
            >
              <option value="">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {formatCategoryLabel(cat)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-status" className="font-medium text-[#5C6472] dark:text-slate-400">
              Status
            </label>
            <select
              id="filter-status"
              value={filters.order_status || ""}
              onChange={(e) => setFilters((prev) => ({ ...prev, order_status: e.target.value as OrderStatus | "" }))}
              className="rounded-full border border-white/70 bg-white/60 px-3 py-1.5 text-xs text-[#3F4756] shadow-sm backdrop-blur focus:border-[#4F83F1] focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
            >
              <option value="">Delivered (Default)</option>
              <option value="delivered">delivered</option>
              <option value="shipped">shipped</option>
              <option value="invoiced">invoiced</option>
              <option value="processing">processing</option>
              <option value="canceled">canceled</option>
              <option value="unavailable">unavailable</option>
              <option value="created">created</option>
              <option value="approved">approved</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-full border border-white/70 bg-white/55 text-[#3F4756] shadow-[0_8px_24px_rgba(40,50,70,0.07)] backdrop-blur-xl hover:bg-white/85 hover:text-[#3565D6] dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20 px-3 py-1.5 text-[11px] font-semibold tracking-wide" 
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      )}
    </header>
  );
};
