import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { CinematicIntro } from "./components/intro/CinematicIntro";
import { AppLayout } from "./components/layout/AppLayout";
import { ChartSkeleton, SkeletonBlock } from "./components/ui/StateNotice";
import { AuthProvider } from "./context/AuthContext";
import { FilterProvider } from "./context/FilterContext";

const OverviewPage = lazy(() => import("./pages/OverviewPage").then((m) => ({ default: m.OverviewPage })));
const SalesAnalyticsPage = lazy(() =>
  import("./pages/SalesAnalyticsPage").then((m) => ({ default: m.SalesAnalyticsPage }))
);
const CustomerIntelligencePage = lazy(() =>
  import("./pages/CustomerIntelligencePage").then((m) => ({ default: m.CustomerIntelligencePage }))
);
const CustomerSegmentationPage = lazy(() =>
  import("./pages/CustomerSegmentationPage").then((m) => ({ default: m.CustomerSegmentationPage }))
);
const ProductAnalyticsPage = lazy(() =>
  import("./pages/ProductAnalyticsPage").then((m) => ({ default: m.ProductAnalyticsPage }))
);
const DeliveryAnalyticsPage = lazy(() =>
  import("./pages/DeliveryAnalyticsPage").then((m) => ({ default: m.DeliveryAnalyticsPage }))
);
const CustomerReviewsPage = lazy(() =>
  import("./pages/CustomerReviewsPage").then((m) => ({ default: m.CustomerReviewsPage }))
);
const MarketingFunnelPage = lazy(() =>
  import("./pages/MarketingFunnelPage").then((m) => ({ default: m.MarketingFunnelPage }))
);
const MLPredictionsPage = lazy(() =>
  import("./pages/MLPredictionsPage").then((m) => ({ default: m.MLPredictionsPage }))
);
const ModelPerformancePage = lazy(() =>
  import("./pages/ModelPerformancePage").then((m) => ({ default: m.ModelPerformancePage }))
);
const DataInsightsPage = lazy(() =>
  import("./pages/DataInsightsPage").then((m) => ({ default: m.DataInsightsPage }))
);
const DataManagementPage = lazy(() =>
  import("./pages/DataManagementPage").then((m) => ({ default: m.DataManagementPage }))
);
const AboutProjectPage = lazy(() =>
  import("./pages/AboutProjectPage").then((m) => ({ default: m.AboutProjectPage }))
);

const ROUTE_META: Record<string, { title: string; showFilters: boolean }> = {
  "/": { title: "Executive Overview", showFilters: true },
  "/sales": { title: "Sales Analytics", showFilters: true },
  "/customers": { title: "Customer Intelligence", showFilters: true },
  "/segmentation": { title: "Customer Segmentation", showFilters: false },
  "/products": { title: "Product Analytics", showFilters: true },
  "/delivery": { title: "Delivery Analytics", showFilters: true },
  "/reviews": { title: "Customer Reviews", showFilters: true },
  "/marketing": { title: "Marketing Funnel", showFilters: false },
  "/ml-predictions": { title: "ML Predictions", showFilters: false },
  "/model-performance": { title: "Model Performance", showFilters: false },
  "/insights": { title: "Data Insights", showFilters: true },
  "/data": { title: "Data & Quality", showFilters: false },
  "/about": { title: "About Project", showFilters: false },
};

const PageFallback: React.FC = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <SkeletonBlock className="h-24" />
      <SkeletonBlock className="h-24" />
      <SkeletonBlock className="h-24" />
    </div>
    <ChartSkeleton heightClass="h-72" />
  </div>
);

const INTRO_SEEN_KEY = "omni.intro.seen";

function shouldShowIntro(search: string): boolean {
  // Replay on demand with ?intro=1; otherwise once per browser session.
  if (new URLSearchParams(search).get("intro") === "1") return true;
  try {
    return window.sessionStorage.getItem(INTRO_SEEN_KEY) !== "1";
  } catch {
    return true;
  }
}

const AppShell: React.FC = () => {
  const { pathname, search } = useLocation();
  const meta = ROUTE_META[pathname] || { title: "OMNI-COMMERCE INTELLIGENCE", showFilters: false };
  const [introDismissed, setIntroDismissed] = useState(false);
  const [introForced, setIntroForced] = useState(false);
  const showIntro =
    introForced || (pathname === "/" && !introDismissed && shouldShowIntro(search));

  // The dashboard "3D Showcase" button reopens the cinematic intro overlay
  // on the current page, without navigating away from it.
  useEffect(() => {
    const reopen = () => setIntroForced(true);
    window.addEventListener("omni:show-intro", reopen);
    return () => window.removeEventListener("omni:show-intro", reopen);
  }, []);

  const dismissIntro = useCallback(() => {
    setIntroForced(false);
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch {
      /* storage unavailable; dismiss for this render only */
    }
    setIntroDismissed(true);
  }, []);

  return (
    <>
      {showIntro && <CinematicIntro onEnter={dismissIntro} onSkip={dismissIntro} />}
      <AppLayout pageTitle={meta.title} showFilters={meta.showFilters}>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/sales" element={<SalesAnalyticsPage />} />
          <Route path="/customers" element={<CustomerIntelligencePage />} />
          <Route path="/segmentation" element={<CustomerSegmentationPage />} />
          <Route path="/products" element={<ProductAnalyticsPage />} />
          <Route path="/delivery" element={<DeliveryAnalyticsPage />} />
          <Route path="/reviews" element={<CustomerReviewsPage />} />
          <Route path="/marketing" element={<MarketingFunnelPage />} />
          <Route path="/ml-predictions" element={<MLPredictionsPage />} />
          <Route path="/model-performance" element={<ModelPerformancePage />} />
          <Route path="/insights" element={<DataInsightsPage />} />
          <Route path="/data" element={<DataManagementPage />} />
          <Route path="/about" element={<AboutProjectPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </AppLayout>
    </>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <FilterProvider>
        <AppShell />
      </FilterProvider>
    </AuthProvider>
  );
};

export default App;
