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
    <nav className="flex-1 space-y-1 px-2.5 py-4 overflow-y-auto" aria-label="Main Navigation">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          onClick={onCloseMobile}
          title={isCollapsed ? item.label : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-300 hover:bg-navy-800 hover:text-white"
            } ${isCollapsed ? "justify-center px-2" : ""}`
          }
        >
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
        className={`hidden lg:flex flex-col bg-navy-900 text-white border-r border-navy-700/60 transition-all duration-200 shrink-0 ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-navy-700/60">
          <div className={`flex items-center gap-2.5 min-w-0 ${collapsed ? "justify-center w-full" : ""}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Layers className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-wide text-white truncate">OMNI-COMMERCE</p>
                <p className="text-[10px] font-medium text-blue-300 truncate">INTELLIGENCE</p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="rounded-md p-1 text-slate-400 hover:bg-navy-800 hover:text-white"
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
            className="mx-auto mt-2 rounded-md p-1.5 text-slate-400 hover:bg-navy-800 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}

        {renderNavLinks(collapsed)}

        {!collapsed && (
          <div className="border-t border-navy-700/60 px-4 py-3 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5 text-slate-300 font-medium">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Olist PostgreSQL + ML
            </div>
            <p className="mt-0.5 text-[10px] text-slate-500">AI-Powered Business Analytics</p>
          </div>
        )}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/60" onClick={onCloseMobile} aria-hidden="true" />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-navy-900 text-white shadow-xl">
            <div className="flex items-center justify-between px-4 py-4 border-b border-navy-700/60">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold tracking-wide">OMNI-COMMERCE</p>
                  <p className="text-[10px] text-blue-300">INTELLIGENCE</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-md p-1 text-slate-300 hover:bg-navy-800"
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
