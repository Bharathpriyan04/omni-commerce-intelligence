import React from "react";
import { NavLink } from "react-router-dom";
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Layers,
  Database,
  Megaphone,
  LayoutDashboard,
  MessageSquareText,
  Package,
  PieChart,
  Sparkles,
  Truck,
  Users,
  X,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
  { to: "/sales", label: "Sales Analytics", icon: <BarChart3 className="h-4 w-4" /> },
  { to: "/customers", label: "Customer Intelligence", icon: <Users className="h-4 w-4" /> },
  { to: "/segmentation", label: "Customer Segmentation", icon: <PieChart className="h-4 w-4" /> },
  { to: "/products", label: "Product Analytics", icon: <Package className="h-4 w-4" /> },
  { to: "/delivery", label: "Delivery Analytics", icon: <Truck className="h-4 w-4" /> },
  { to: "/reviews", label: "Customer Reviews", icon: <MessageSquareText className="h-4 w-4" /> },
  { to: "/marketing", label: "Marketing Funnel", icon: <Megaphone className="h-4 w-4" /> },
  { to: "/ml-predictions", label: "ML Predictions", icon: <BrainCircuit className="h-4 w-4" /> },
  { to: "/model-performance", label: "Model Performance", icon: <Award className="h-4 w-4" /> },
  { to: "/insights", label: "Data Insights", icon: <Sparkles className="h-4 w-4" /> },
  { to: "/data", label: "Data & Quality", icon: <Database className="h-4 w-4" /> },
  { to: "/about", label: "About Project", icon: <BookOpen className="h-4 w-4" /> },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const renderNavLinks = (isCollapsed: boolean) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main Navigation">
      {NAV_ITEMS.map((item, idx) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          onClick={onCloseMobile}
          title={isCollapsed ? item.label : undefined}
          className={({ isActive }) =>
            `group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[13px] font-semibold transition-colors ${
              isActive
                ? "bg-gradient-to-r from-[#4F83F1]/18 to-[#9272E8]/18 text-[#1C2029] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.75),0_10px_28px_rgba(79,131,241,0.16)] dark:text-white"
                : "text-[#5C6472] hover:bg-white/60 hover:text-[#1C2029] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            } ${isCollapsed ? "justify-center px-2" : ""}`
          }
        >
          {!isCollapsed && (
            <span className="font-mono text-[10px] font-semibold tracking-widest text-[#4F83F1]">
              {String(idx + 1).padStart(2, "0")}
            </span>
          )}
          <span className="shrink-0">{item.icon}</span>
          {!isCollapsed && <span className="truncate">{item.label}</span>}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`glass sticky top-0 hidden h-screen shrink-0 flex-col text-[#1C2029] transition-all duration-200 dark:text-slate-100 lg:flex ${
          collapsed ? "w-16" : "w-72"
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#1C2029]/[0.07] px-4 py-5 dark:border-white/10">
          <div className={`flex min-w-0 items-center gap-3 ${collapsed ? "w-full justify-center" : ""}`}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F83F1] to-[#9272E8] text-white shadow-[0_12px_30px_rgba(79,131,241,0.4)]">
              <Layers className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-base font-extrabold leading-none tracking-tight">OMNI-COMMERCE</p>
                <p className="mt-1 truncate font-mono text-[10px] font-semibold uppercase tracking-[0.34em] text-[#9272E8]">INTELLIGENCE</p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="rounded-full border border-white/70 bg-white/55 p-1 text-[#5C6472] shadow-sm backdrop-blur hover:text-[#4F83F1] dark:border-white/15 dark:bg-white/10 dark:text-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="mx-auto mt-2 rounded-full border border-white/70 bg-white/55 p-1.5 text-[#5C6472] shadow-sm backdrop-blur hover:text-[#4F83F1] dark:border-white/15 dark:bg-white/10 dark:text-slate-300"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}

        {renderNavLinks(collapsed)}

        {!collapsed && (
          <div className="border-t border-[#1C2029]/[0.07] px-4 py-4 text-[11px] tracking-wide text-[#5C6472] dark:border-white/10 dark:text-slate-400">
            <div className="flex items-center gap-1.5 font-semibold text-[#1C2029] dark:text-slate-100">
              <Activity className="h-3.5 w-3.5 text-[#35B9A1]" />
              Olist PostgreSQL + ML
            </div>
            <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-[#8A93A5]">AI-Powered Business Analytics</p>
          </div>
        )}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[#1C2029]/35 backdrop-blur-sm" onClick={onCloseMobile} aria-hidden="true" />
          <aside className="glass-strong relative z-10 flex w-72 max-w-[85vw] flex-col rounded-r-[28px] text-[#1C2029] dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-[#1C2029]/[0.07] px-4 py-5 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F83F1] to-[#9272E8] text-white shadow-[0_12px_30px_rgba(79,131,241,0.4)]">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-extrabold leading-none tracking-tight">OMNI-COMMERCE</p>
                  <p className="mt-1 font-mono text-[10px] font-semibold uppercase tracking-[0.34em] text-[#9272E8]">INTELLIGENCE</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-full border border-white/70 bg-white/55 p-1 text-[#5C6472] shadow-sm backdrop-blur hover:text-[#4F83F1] dark:border-white/15 dark:bg-white/10 dark:text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      )}
    </>
  );
};
