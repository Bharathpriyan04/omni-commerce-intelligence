export type OrderStatus =
  | "delivered"
  | "shipped"
  | "canceled"
  | "unavailable"
  | "invoiced"
  | "processing"
  | "created"
  | "approved";

export interface GlobalFilters {
  start_date?: string;
  end_date?: string;
  category?: string;
  state?: string;
  order_status?: OrderStatus | "";
}

export interface AppliedFiltersEcho {
  start_date: string | null;
  end_date: string | null;
  category: string | null;
  state: string | null;
  order_status: string | null;
  effective_revenue_status: string;
  revenue_note: string;
}

export interface PaginationMeta {
  page: number;
  page_size: number;
  total_items: number;
  total_pages: number;
}

export interface HealthResponse {
  status: "healthy" | "degraded";
  service: string;
  version: string;
  database: "connected" | "unavailable";
  models_loaded: number;
  timestamp_utc: string;
}

export interface DeliveryPerformanceSummary {
  evaluated_orders: number;
  avg_delivery_days: number | null;
  median_delivery_days: number | null;
  avg_estimated_days: number | null;
  late_orders_count: number;
  late_delivery_pct: number | null;
}

export interface DashboardSummaryResponse {
  filters: AppliedFiltersEcho;
  total_revenue: number;
  total_orders: number;
  total_all_status_orders: number;
  total_customers: number;
  average_order_value: number;
  average_review_score: number | null;
  delivery_performance: DeliveryPerformanceSummary;
  available_categories: string[];
  available_states: string[];
}

export interface MonthlySalesPoint {
  year_month: string;
  year: number;
  orders_count: number;
  revenue: number;
  avg_order_value: number;
}

export interface DailySalesPoint {
  date: string;
  orders_count: number;
  revenue: number;
}

export interface CategoryRevenuePoint {
  category: string;
  items_sold: number;
  orders_count: number;
  revenue: number;
  avg_price: number;
}

export interface StateRevenuePoint {
  state: string;
  orders_count: number;
  unique_customers: number;
  revenue: number;
  avg_order_value: number;
}

export interface PaymentMethodPoint {
  payment_type: string;
  transactions: number;
  orders_count: number;
  total_value: number;
  avg_installments: number;
}

export interface OrderStatusPoint {
  order_status: string;
  orders_count: number;
  payment_total: number;
}

export interface SalesOverviewResponse {
  filters: AppliedFiltersEcho;
  total_revenue: number;
  total_orders: number;
  average_order_value: number;
  monthly_sales: MonthlySalesPoint[];
  daily_sales: DailySalesPoint[];
  category_revenue: CategoryRevenuePoint[];
  state_revenue: StateRevenuePoint[];
  payment_methods: PaymentMethodPoint[];
  order_status_distribution: OrderStatusPoint[];
}

export interface FrequencyBucketPoint {
  orders_placed: number;
  customers_count: number;
}

export interface CustomerSummaryRow {
  customer_unique_id: string;
  customer_city: string;
  customer_state: string;
  orders_count: number;
  total_spend: number;
  avg_order_value: number;
  first_purchase_at: string;
  last_purchase_at: string;
}

export interface CustomersOverviewResponse {
  filters: AppliedFiltersEcho;
  total_customers: number;
  repeat_customers: number;
  one_time_customers: number;
  repeat_customer_pct: number;
  avg_purchase_frequency: number;
  avg_customer_spend: number;
  median_customer_spend: number;
  purchase_frequency_distribution: FrequencyBucketPoint[];
  state_distribution: StateRevenuePoint[];
  pagination: PaginationMeta;
  customers: CustomerSummaryRow[];
}

export interface ProductPerformanceRow {
  product_id: string;
  category: string;
  units_sold: number;
  orders_count: number;
  total_revenue: number;
  avg_price: number;
  avg_review_score: number | null;
}

export interface ProductsOverviewResponse {
  filters: AppliedFiltersEcho;
  total_distinct_products: number;
  total_units_sold: number;
  total_product_revenue: number;
  category_performance: CategoryRevenuePoint[];
  pagination: PaginationMeta;
  products: ProductPerformanceRow[];
}

export interface StateDeliveryRow {
  state: string;
  orders_count: number;
  avg_delivery_days: number | null;
  avg_estimated_days: number | null;
  late_delivery_pct: number | null;
}

export interface DelayDistributionPoint {
  delay_bucket: string;
  orders_count: number;
}

export interface DeliveryOverviewResponse {
  filters: AppliedFiltersEcho;
  summary: DeliveryPerformanceSummary;
  estimated_vs_actual_avg_diff_days: number | null;
  state_performance: StateDeliveryRow[];
  delay_distribution: DelayDistributionPoint[];
  order_status_distribution: OrderStatusPoint[];
}

export interface ReviewScoreCount {
  review_score: number;
  review_count: number;
  share_pct: number;
}

export interface DelayVsReviewPoint {
  delivery_bucket: string;
  orders_count: number;
  avg_review_score: number;
}

export interface CategoryReviewPoint {
  category: string;
  review_count: number;
  avg_review_score: number;
}

export interface ReviewsOverviewResponse {
  filters: AppliedFiltersEcho;
  total_reviews: number;
  average_review_score: number | null;
  review_distribution: ReviewScoreCount[];
  delay_vs_review: DelayVsReviewPoint[];
  category_reviews: CategoryReviewPoint[];
}

export interface SegmentProfilePoint {
  cluster_id: number;
  segment_label: string;
  customer_count: number;
  customer_share_pct: number;
  mean_recency_days: number;
  mean_frequency: number;
  repeat_customer_pct: number;
  mean_monetary: number;
  total_revenue: number;
  revenue_share_pct: number;
}

export interface SegmentationSummaryResponse {
  model_name: string;
  model_type: string;
  model_version: string;
  trained_at: string;
  reference_date: string;
  customers_clustered: number;
  optimal_k: number;
  evaluation_metrics: Record<string, number | string>;
  segments: SegmentProfilePoint[];
}

export interface ForecastPoint {
  date: string;
  predicted_revenue: number;
  lower_bound_95: number;
  upper_bound_95: number;
  is_forecast: boolean;
}

export interface ForecastResponse {
  model_name: string;
  model_type: string;
  model_version: string;
  trained_at: string;
  horizon_days: number;
  is_forecast: boolean;
  disclaimer: string;
  test_metrics: {
    mae?: number;
    rmse?: number;
    mape_pct?: number;
  };
  predictions: ForecastPoint[];
}

export interface MLSegmentsResponse {
  model_name: string;
  model_type: string;
  model_version: string;
  trained_at: string;
  customers_clustered: number;
  optimal_k: number;
  metrics: Record<string, number | string>;
  segments: SegmentProfilePoint[];
}

export interface InactivityPredictRequest {
  customer_unique_id?: string;
  recency_at_cutoff_days: number;
  tenure_days: number;
  past_order_count: number;
  past_total_spend: number;
  past_avg_order_value: number;
  past_total_items: number;
  past_distinct_categories: number;
  past_avg_review_score: number | null;
  has_review_history: 0 | 1;
  past_late_delivery_rate: number;
  past_avg_delivery_days: number | null;
  past_credit_card_share: number;
  past_max_installments: number;
  customer_state: string;
}

export interface InactivityPredictResponse {
  customer_unique_id: string | null;
  inactivity_risk_score: number;
  predicted_inactive: number;
  risk_tier: string;
  model_name: string;
  model_type: string;
  model_version: string;
  experimental_disclaimer: string;
}

export interface ModelRegistryItem {
  id: number;
  model_name: string;
  model_type: string;
  model_version: string;
  dataset_cutoff: string | null;
  trained_at: string;
  status: string;
  is_active: boolean;
  metrics: Record<string, unknown>;
  parameters: Record<string, unknown> | null;
}

export interface ModelsListResponse {
  total_models: number;
  models: ModelRegistryItem[];
}

export interface FunnelOriginRow {
  origin: string;
  leads: number;
  closed_deals: number;
  conversion_pct: number | null;
}
export interface FunnelSegmentRow {
  business_segment: string;
  closed_deals: number;
  deals_with_declared_revenue: number;
  median_declared_monthly_revenue: number | null;
}
export interface FunnelMonthRow {
  month: string;
  leads: number;
  closed_deals: number;
}
export interface FunnelResponse {
  total_leads: number;
  total_closed_deals: number;
  overall_conversion_pct: number | null;
  days_to_close_median: number | null;
  days_to_close_mean: number | null;
  deals_with_valid_close_time: number;
  deals_excluded_negative_close_time: number;
  by_origin: FunnelOriginRow[];
  by_segment: FunnelSegmentRow[];
  monthly: FunnelMonthRow[];
  marketplace_link: {
    closed_deal_sellers: number;
    sellers_found_in_marketplace: number;
    coverage_pct: number | null;
    delivered_item_revenue_of_matched_sellers: number | null;
  };
  notes: string[];
}

export interface KpiCheck {
  metric: string;
  dashboard_value: number | null;
  independent_value: number | null;
  tolerance: number;
  status: "pass" | "fail" | "unavailable";
  source_tables: string[];
  calculation: string;
  detail: string | null;
}
export interface KpiAuditReport {
  generated_at: string;
  overall_status: "pass" | "fail" | "unavailable";
  passed: number;
  failed: number;
  unavailable: number;
  materialized_view_fresh: boolean;
  materialized_view_detail: string;
  checks: KpiCheck[];
}
export interface ImportRecord {
  id: number;
  dataset_source: string;
  imported_at: string;
  status: string;
  total_raw_records: number;
  total_cleaned_records: number;
  records_removed: number;
}
export interface DataStatus {
  table_counts: Record<string, number>;
  materialized_view_rows: number | null;
  imports: ImportRecord[];
}
export interface AuthStatus {
  auth_configured: boolean;
  authenticated: boolean;
  username: string | null;
}
