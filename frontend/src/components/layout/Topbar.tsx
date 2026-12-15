import React, { useState } from "react";
import { Bell, CheckCircle2, LogOut, Menu, Moon, RotateCcw, ServerCrash, Sun } from "lucide-react";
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
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-slate-900 leading-tight">{pageTitle}</h1>
            <p className="text-xs text-slate-500">
              AI-Powered E-Commerce Business Analytics Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Backend health indicator */}
          <div
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              health?.status === "healthy"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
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
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Admin sign out
            </button>
          ) : (
            <Link
              to="/data"
              className="hidden sm:inline-flex rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
              className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
              {slowNotices.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-white">
                  {slowNotices.length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg z-40">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                  <span className="text-xs font-semibold text-slate-800">API Telemetry & Notices</span>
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
                  <p className="text-xs text-slate-500 py-2">
                    No slow endpoint alerts. Cached responses active across routes.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-56 overflow-y-auto">
                    {slowNotices.map((n, idx) => (
                      <li key={idx} className="rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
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
        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 sm:px-6 text-xs">
          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-start-date" className="font-medium text-slate-600">
              From
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.start_date || ""}
              min="2016-09-01"
              max="2018-10-31"
              onChange={(e) => setFilters((prev) => ({ ...prev, start_date: e.target.value }))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-end-date" className="font-medium text-slate-600">
              To
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.end_date || ""}
              min="2016-09-01"
              max="2018-10-31"
              onChange={(e) => setFilters((prev) => ({ ...prev, end_date: e.target.value }))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-state" className="font-medium text-slate-600">
              State
            </label>
            <select
              id="filter-state"
              value={filters.state || ""}
              onChange={(e) => setFilters((prev) => ({ ...prev, state: e.target.value }))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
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
            <label htmlFor="filter-category" className="font-medium text-slate-600">
              Category
            </label>
            <select
              id="filter-category"
              value={filters.category || ""}
              onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
              className="max-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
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
            <label htmlFor="filter-status" className="font-medium text-slate-600">
              Status
            </label>
            <select
              id="filter-status"
              value={filters.order_status || ""}
              onChange={(e) => setFilters((prev) => ({ ...prev, order_status: e.target.value as OrderStatus | "" }))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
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
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
