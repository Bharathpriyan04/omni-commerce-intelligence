import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fetchDashboardSummary, subscribeSlowRequests, type SlowRequestEvent } from "../api/client";
import { cachedFetch, clearApiCache } from "../hooks/useApiQuery";
import type { GlobalFilters } from "../types/api";

interface FilterContextValue {
  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  resetFilters: () => void;
  availableCategories: string[];
  setAvailableCategories: (cats: string[]) => void;
  availableStates: string[];
  setAvailableStates: (states: string[]) => void;
  slowNotices: SlowRequestEvent[];
  dismissNotices: () => void;
}

const DEFAULT_FILTERS: GlobalFilters = {
  start_date: "",
  end_date: "",
  category: "",
  state: "",
  order_status: "",
};

const FilterContext = createContext<FilterContextValue | undefined>(undefined);

export const FilterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [filters, setFilters] = useState<GlobalFilters>(DEFAULT_FILTERS);
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [slowNotices, setSlowNotices] = useState<SlowRequestEvent[]>([]);

  useEffect(() => {
    return subscribeSlowRequests((evt) => {
      setSlowNotices((prev) => [evt, ...prev].slice(0, 6));
    });
  }, []);

  // Deduplicated metadata bootstrap sharing the exact Overview cache key
  useEffect(() => {
    if (availableStates.length > 0) return;
    let active = true;
    cachedFetch("dashboard:{}", (sig) => fetchDashboardSummary({}, sig))
      .then((res) => {
        if (!active) return;
        setAvailableCategories(res.available_categories);
        setAvailableStates(res.available_states);
      })
      .catch(() => {
        // Handled gracefully by page-level error banners
      });
    return () => {
      active = false;
    };
  }, [availableStates.length]);

  const resetFilters = useCallback(() => {
    clearApiCache();
    setFilters(DEFAULT_FILTERS);
  }, []);

  const dismissNotices = useCallback(() => {
    setSlowNotices([]);
  }, []);

  const value = useMemo<FilterContextValue>(
    () => ({
      filters,
      setFilters,
      resetFilters,
      availableCategories,
      setAvailableCategories,
      availableStates,
      setAvailableStates,
      slowNotices,
      dismissNotices,
    }),
    [filters, resetFilters, availableCategories, availableStates, slowNotices, dismissNotices]
  );

  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
};

export function useGlobalFilters(): FilterContextValue {
  const ctx = useContext(FilterContext);
  if (!ctx) throw new Error("useGlobalFilters must be used inside FilterProvider");
  return ctx;
}
