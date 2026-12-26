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
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-4" aria-label="Main Navigation">
      {NAV_ITEMS.map((item, idx) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          onClick={onCloseMobile}
          title={isCollapsed ? item.label : undefined}
          className={({ isActive }) =>
            `group flex items-center gap-3 border-l-2 px-3 py-2.5 text-[13px] font-semibold uppercase tracking-wide transition-colors ${
              isActive
                ? "border-orange-500 bg-orange-500/15 text-orange-300 shadow-[inset_0_0_24px_rgba(249,115,22,0.12)]"
                : "border-transparent text-stone-400 hover:bg-white/5 hover:text-[#f7ead9]"
            } ${isCollapsed ? "justify-center px-2" : ""}`
          }
        >
          {!isCollapsed && (
            <span className="font-mono text-[10px] font-medium tracking-widest text-orange-500/80">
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
        className={`hidden shrink-0 flex-col border-r border-orange-500/20 bg-[#0d0a07] text-[#f7ead9] transition-all duration-200 lg:flex ${
          collapsed ? "w-16" : "w-72"
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-5">
          <div className={`flex min-w-0 items-center gap-3 ${collapsed ? "w-full justify-center" : ""}`}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-orange-600 text-white shadow-[0_0_28px_rgba(249,115,22,0.45)]">
              <Layers className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-base font-black uppercase leading-none tracking-wide text-[#f7ead9]">OMNI-COMMERCE</p>
                <p className="mt-1 truncate font-mono text-[10px] font-medium uppercase tracking-[0.34em] text-orange-400">INTELLIGENCE</p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="border border-white/10 p-1 text-stone-400 hover:border-orange-500/50 hover:text-orange-300"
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
            className="mx-auto mt-2 border border-white/10 p-1.5 text-stone-400 hover:border-orange-500/50 hover:text-orange-300"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}

        {renderNavLinks(collapsed)}

        {!collapsed && (
          <div className="border-t border-white/10 px-4 py-4 font-mono text-[11px] uppercase tracking-wider text-stone-400">
            <div className="flex items-center gap-1.5 font-medium text-stone-200">
              <Activity className="h-3.5 w-3.5 text-orange-400" />
              Olist PostgreSQL + ML
            </div>
            <p className="mt-1 text-[10px] tracking-[0.18em] text-stone-500">AI-Powered Business Analytics</p>
          </div>
        )}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onCloseMobile} aria-hidden="true" />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-orange-500/25 bg-[#0d0a07] text-[#f7ead9] shadow-[0_0_60px_rgba(249,115,22,0.18)]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center bg-orange-600 text-white shadow-[0_0_24px_rgba(249,115,22,0.45)]">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-black uppercase leading-none tracking-wide">OMNI-COMMERCE</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.34em] text-orange-400">INTELLIGENCE</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="border border-white/10 p-1 text-stone-300 hover:border-orange-500/50 hover:text-orange-300"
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
