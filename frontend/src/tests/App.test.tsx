import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as apiClient from "../api/client";
import { clearApiCache } from "../hooks/useApiQuery";

vi.mock("../api/client", async () => {
  const actual = await vi.importActual<typeof import("../api/client")>("../api/client");
  return {
    ...actual,
    fetchHealth: vi.fn(),
    fetchDashboardSummary: vi.fn(),
    fetchSalesOverview: vi.fn(),
    fetchCustomersOverview: vi.fn(),
    fetchProductsOverview: vi.fn(),
    fetchDeliveryOverview: vi.fn(),
    fetchReviewsOverview: vi.fn(),
    fetchSegmentationSummary: vi.fn(),
    fetchMlForecast: vi.fn(),
    fetchMlSegments: vi.fn(),
    predictInactivityRisk: vi.fn(),
    fetchMlModels: vi.fn(),
    fetchAuthStatus: vi.fn(),
    fetchDataStatus: vi.fn(),
    fetchKpiAudit: vi.fn(),
  };
});

const mockedClient = vi.mocked(apiClient);

const SAMPLE_FILTERS = {
  start_date: null,
  end_date: null,
  category: null,
  state: null,
  order_status: null,
  effective_revenue_status: "delivered",
  revenue_note: "Recognized revenue includes completed ('delivered') orders only.",
};

function setupDefaultMocks() {
  mockedClient.fetchAuthStatus.mockResolvedValue({ auth_configured: false, authenticated: false, username: null });
  mockedClient.fetchDataStatus.mockResolvedValue({ table_counts: { orders: 99441 }, materialized_view_rows: 99441, imports: [] });
  mockedClient.fetchKpiAudit.mockResolvedValue({
    generated_at: "2026-12-13T00:00:00Z",
    overall_status: "fail",
    passed: 1,
    failed: 1,
    unavailable: 1,
    materialized_view_fresh: true,
    materialized_view_detail: "ok",
    checks: [
      { metric: "total_revenue", dashboard_value: 100, independent_value: 100, tolerance: 0.01, status: "pass", source_tables: ["orders"], calculation: "sum", detail: null },
      { metric: "average_order_value", dashboard_value: 5, independent_value: 6, tolerance: 0.01, status: "fail", source_tables: ["orders"], calculation: "avg", detail: null },
      { metric: "average_review_score", dashboard_value: null, independent_value: null, tolerance: 0.001, status: "unavailable", source_tables: ["reviews"], calculation: "mean", detail: null },
    ],
  });
  mockedClient.fetchHealth.mockResolvedValue({
    status: "healthy",
    service: "Omni-Commerce Intelligence API",
    version: "1.0.0",
    database: "connected",
    models_loaded: 3,
    timestamp_utc: "2026-12-07T17:00:00Z",
  });
  mockedClient.fetchDashboardSummary.mockResolvedValue({
    filters: SAMPLE_FILTERS,
    total_revenue: 15422461.77,
    total_orders: 96478,
    total_all_status_orders: 99441,
    total_customers: 93358,
    average_order_value: 159.86,
    average_review_score: 4.086,
    delivery_performance: {
      evaluated_orders: 96470,
      avg_delivery_days: 12.56,
      median_delivery_days: 10.22,
      avg_estimated_days: 23.74,
      late_orders_count: 7826,
      late_delivery_pct: 8.11,
    },
    available_categories: ["health_beauty", "watches_gifts"],
    available_states: ["SP", "RJ", "MG"],
  });
  mockedClient.fetchSalesOverview.mockResolvedValue({
    filters: SAMPLE_FILTERS,
    total_revenue: 15422461.77,
    total_orders: 96478,
    average_order_value: 159.86,
    monthly_sales: [{ year_month: "2018-05", year: 2018, orders_count: 6749, revenue: 1128774.52, avg_order_value: 167.25 }],
    daily_sales: [{ date: "2018-08-19", orders_count: 200, revenue: 35000.0 }],
    category_revenue: [{ category: "health_beauty", items_sold: 9465, orders_count: 8600, revenue: 1233131.72, avg_price: 130.28 }],
    state_revenue: [{ state: "SP", orders_count: 40501, unique_customers: 39156, revenue: 5770266.19, avg_order_value: 142.47 }],
    payment_methods: [{ payment_type: "credit_card", transactions: 74586, orders_count: 74304, total_value: 12101094.88, avg_installments: 3.5 }],
    order_status_distribution: [{ order_status: "delivered", orders_count: 96478, payment_total: 15422461.77 }],
  });
  mockedClient.fetchCustomersOverview.mockResolvedValue({
    filters: SAMPLE_FILTERS,
    total_customers: 93358,
    repeat_customers: 2801,
    one_time_customers: 90557,
    repeat_customer_pct: 3.0,
    avg_purchase_frequency: 1.0334,
    avg_customer_spend: 165.2,
    median_customer_spend: 107.78,
    purchase_frequency_distribution: [{ orders_placed: 1, customers_count: 90557 }],
    state_distribution: [{ state: "SP", orders_count: 40501, unique_customers: 39156, revenue: 5770266.19, avg_order_value: 142.47 }],
    pagination: { page: 1, page_size: 15, total_items: 93358, total_pages: 6224 },
    customers: [],
  });
  mockedClient.fetchProductsOverview.mockResolvedValue({
    filters: SAMPLE_FILTERS,
    total_distinct_products: 32216,
    total_units_sold: 110197,
    total_product_revenue: 13221498.11,
    category_performance: [{ category: "health_beauty", items_sold: 9465, orders_count: 8600, revenue: 1233131.72, avg_price: 130.28 }],
    pagination: { page: 1, page_size: 5, total_items: 32216, total_pages: 6444 },
    products: [
      {
        product_id: "prod_top_001_sample",
        category: "health_beauty",
        units_sold: 480,
        orders_count: 440,
        total_revenue: 63885.0,
        avg_price: 133.09,
        avg_review_score: 4.35,
      },
    ],
  });
  mockedClient.fetchMlForecast.mockResolvedValue({
    model_name: "sales_forecasting_daily_revenue",
    model_type: "Random Forest Regressor",
    model_version: "1.0.0",
    trained_at: "2026-12-07T16:44:18Z",
    horizon_days: 30,
    is_forecast: true,
    disclaimer: "Values represent statistical forecasts, not actual revenue.",
    test_metrics: { mae: 5851.37, rmse: 7425.65, mape_pct: 18.03 },
    predictions: [{ date: "2018-08-20", predicted_revenue: 43200.21, lower_bound_95: 28572.12, upper_bound_95: 57828.31, is_forecast: true }],
  });
  mockedClient.fetchMlSegments.mockResolvedValue({
    model_name: "customer_segmentation_rfm_kmeans",
    model_type: "KMeans (k=4)",
    model_version: "1.0.0",
    trained_at: "2026-12-07T16:43:37Z",
    customers_clustered: 93358,
    optimal_k: 4,
    metrics: { silhouette_score: 0.3733 },
    segments: [
      {
        cluster_id: 0,
        segment_label: "High-Value Recent Buyers",
        customer_count: 27706,
        customer_share_pct: 29.68,
        mean_recency_days: 175.7,
        mean_frequency: 1.0,
        repeat_customer_pct: 0.0,
        mean_monetary: 320.17,
        total_revenue: 8870553.04,
        revenue_share_pct: 57.52,
      },
    ],
  });
  mockedClient.predictInactivityRisk.mockResolvedValue({
    customer_unique_id: "demo_customer_001",
    inactivity_risk_score: 0.2417,
    predicted_inactive: 0,
    risk_tier: "Low Risk (Higher Return Propensity)",
    model_name: "customer_inactivity_risk_classifier",
    model_type: "Logistic Regression (Balanced)",
    model_version: "1.0.0",
    experimental_disclaimer: "Experimental historical inactivity proxy only — NOT verified customer churn.",
  });
  mockedClient.fetchMlModels.mockResolvedValue({
    total_models: 3,
    models: [
      {
        id: 1,
        model_name: "sales_forecasting_daily_revenue",
        model_type: "Random Forest Regressor",
        model_version: "1.0.0",
        dataset_cutoff: "2018-08-19T00:00:00Z",
        trained_at: "2026-12-07T16:44:18Z",
        status: "trained",
        is_active: true,
        metrics: { mae: 5851.37, rmse: 7425.65, mape_pct: 18.03 },
        parameters: { comparisons: [] },
      },
    ],
  });
}

describe("OMNI-COMMERCE INTELLIGENCE Frontend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearApiCache();
    setupDefaultMocks();
  });

  it("renders persistent sidebar with all 13 navigation links and executive KPIs", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    const expectedNavs = [
      "Overview",
      "Sales Analytics",
      "Customer Intelligence",
      "Customer Segmentation",
      "Product Analytics",
      "Delivery Analytics",
      "Customer Reviews",
      "ML Predictions",
      "Model Performance",
      "Data Insights",
      "Marketing Funnel",
      "Data & Quality",
      "About Project",
    ];
    for (const label of expectedNavs) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }

    await waitFor(
      () => {
        expect(screen.getAllByText("96,478").length).toBeGreaterThan(0);
        expect(screen.getAllByText("93,358").length).toBeGreaterThan(0);
        expect(screen.getByText("8.11%")).toBeInTheDocument();
      },
      { timeout: 10000 }
    );
  }, 15000);

  it("applies state filter and passes it to backend API calls", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByLabelText("State")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("option", { name: "SP" })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText("State"), { target: { value: "SP" } });

    await waitFor(() => {
      const calledWithSp = mockedClient.fetchDashboardSummary.mock.calls.some(
        (call) => call[0]?.state === "SP"
      );
      expect(calledWithSp).toBe(true);
    });
  });

  it("displays error banner and allows retry when backend call fails", async () => {
    mockedClient.fetchDashboardSummary.mockRejectedValueOnce(new Error("Network fail"));

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    });

    setupDefaultMocks();
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getAllByText("96,478").length).toBeGreaterThan(0);
    });
  });

  it("validates inactivity prediction form and submits valid payload with disclaimer", async () => {
    render(
      <MemoryRouter initialEntries={["/ml-predictions"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByLabelText("Customer State (2-letter)")).toBeInTheDocument());

    // Test invalid 3-letter state validation
    fireEvent.change(screen.getByLabelText("Customer State (2-letter)"), { target: { value: "SPP" } });
    fireEvent.click(screen.getByRole("button", { name: /predict inactivity risk/i }));
    await waitFor(() => {
      expect(screen.getByText(/2-letter brazilian state code/i)).toBeInTheDocument();
    });
    expect(mockedClient.predictInactivityRisk).not.toHaveBeenCalled();

    // Fix state and submit valid form
    fireEvent.change(screen.getByLabelText("Customer State (2-letter)"), { target: { value: "SP" } });
    fireEvent.click(screen.getByRole("button", { name: /predict inactivity risk/i }));

    await waitFor(() => {
      expect(mockedClient.predictInactivityRisk).toHaveBeenCalledTimes(1);
      expect(screen.getByText("24.2%")).toBeInTheDocument();
      expect(screen.getByText(/not verified customer churn/i)).toBeInTheDocument();
    });
  });

  it("navigates to Model Performance and renders PostgreSQL registered models", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Model Performance"));

    await waitFor(() => {
      expect(screen.getByText("sales_forecasting_daily_revenue")).toBeInTheDocument();
      expect(screen.getAllByText("Random Forest Regressor").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("Data & Quality page shows pass, fail and unavailable KPI checks, never a fake zero", async () => {
    render(
      <MemoryRouter initialEntries={["/data"]}>
        <App />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText("1 passed, 1 failed, 1 unavailable")).toBeInTheDocument();
    });
    expect(screen.getByText("fail")).toBeInTheDocument();
    expect(screen.getAllByText("Unavailable").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Admin tools are locked/i)).toBeInTheDocument();
  });

  it("theme toggle switches the document between light and dark", async () => {
    document.documentElement.classList.remove("dark");
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("button", { name: /switch to dark theme/i }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /switch to light theme/i }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("displays explicit data-import guidance when connected database has zero records", async () => {
    mockedClient.fetchDashboardSummary.mockResolvedValueOnce({
      filters: SAMPLE_FILTERS,
      total_revenue: 0,
      total_orders: 0,
      total_all_status_orders: 0,
      total_customers: 0,
      average_order_value: 0,
      average_review_score: null,
      delivery_performance: {
        evaluated_orders: 0,
        avg_delivery_days: null,
        median_delivery_days: null,
        avg_estimated_days: null,
        late_orders_count: 0,
        late_delivery_pct: null,
      },
      available_categories: [],
      available_states: [],
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("No Imported Records Found in Database")).toBeInTheDocument();
    });
  });
});
