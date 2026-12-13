import axios, { AxiosError } from "axios";
import type {
  CustomersOverviewResponse,
  DashboardSummaryResponse,
  DeliveryOverviewResponse,
  ForecastResponse,
  GlobalFilters,
  HealthResponse,
  InactivityPredictRequest,
  InactivityPredictResponse,
  MLSegmentsResponse,
  ModelsListResponse,
  ProductsOverviewResponse,
  ReviewsOverviewResponse,
  SalesOverviewResponse,
  FunnelResponse,
  SegmentationSummaryResponse,
} from "../types/api";

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "";
const normalizedBaseUrl =
  rawBaseUrl && !/^https?:\/\//i.test(rawBaseUrl) ? `https://${rawBaseUrl}` : rawBaseUrl;
export const API_BASE_URL = normalizedBaseUrl.replace(/\/+$/, "");

export interface SlowRequestEvent {
  endpoint: string;
  durationMs: number;
  timestamp: string;
}

type SlowRequestListener = (event: SlowRequestEvent) => void;
const slowListeners = new Set<SlowRequestListener>();

export function subscribeSlowRequests(listener: SlowRequestListener): () => void {
  slowListeners.add(listener);
  return () => {
    slowListeners.delete(listener);
  };
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 75000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  (config as unknown as { metadata?: { startMs: number } }).metadata = { startMs: performance.now() };
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    const meta = (response.config as unknown as { metadata?: { startMs: number } }).metadata;
    if (meta) {
      const durationMs = Math.round(performance.now() - meta.startMs);
      if (durationMs >= 2500) {
        const evt: SlowRequestEvent = {
          endpoint: response.config.url || "unknown",
          durationMs,
          timestamp: new Date().toISOString(),
        };
        slowListeners.forEach((fn) => fn(evt));
      }
    }
    return response;
  },
  (error) => Promise.reject(error)
);

export function extractApiErrorMessage(err: unknown): string {
  if (axios.isCancel(err)) return "Request canceled";
  const axiosErr = err as AxiosError<{ message?: string; error?: string; detail?: string }>;
  if (axiosErr.response?.data?.message) {
    return axiosErr.response.data.message;
  }
  if (axiosErr.response?.data?.detail) {
    return typeof axiosErr.response.data.detail === "string"
      ? axiosErr.response.data.detail
      : "Validation failed for request.";
  }
  if (axiosErr.code === "ECONNABORTED") {
    return "Request timed out while querying analytics. Please retry or narrow your filters.";
  }
  if (!axiosErr.response) {
    return "Unable to reach the FastAPI backend. Ensure the server is running and CORS/VITE_API_BASE_URL is configured.";
  }
  return `Server returned HTTP ${axiosErr.response.status}.`;
}

export function cleanFilterParams(filters: GlobalFilters): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.start_date) params.start_date = filters.start_date;
  if (filters.end_date) params.end_date = filters.end_date;
  if (filters.category) params.category = filters.category;
  if (filters.state) params.state = filters.state;
  if (filters.order_status) params.order_status = filters.order_status;
  return params;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const { data } = await apiClient.get<HealthResponse>("/api/health", { signal });
  return data;
}

export async function fetchDashboardSummary(
  filters: GlobalFilters,
  signal?: AbortSignal
): Promise<DashboardSummaryResponse> {
  const { data } = await apiClient.get<DashboardSummaryResponse>("/api/dashboard/summary", {
    params: cleanFilterParams(filters),
    signal,
  });
  return data;
}

export async function fetchSalesOverview(
  filters: GlobalFilters,
  signal?: AbortSignal
): Promise<SalesOverviewResponse> {
  const { data } = await apiClient.get<SalesOverviewResponse>("/api/sales/overview", {
    params: cleanFilterParams(filters),
    signal,
  });
  return data;
}

export async function fetchCustomersOverview(
  filters: GlobalFilters,
  page = 1,
  pageSize = 15,
  search = "",
  signal?: AbortSignal
): Promise<CustomersOverviewResponse> {
  const params: Record<string, string | number> = {
    ...cleanFilterParams(filters),
    page,
    page_size: pageSize,
  };
  if (search.trim()) params.search = search.trim();
  const { data } = await apiClient.get<CustomersOverviewResponse>("/api/customers/overview", {
    params,
    signal,
  });
  return data;
}

export async function fetchProductsOverview(
  filters: GlobalFilters,
  page = 1,
  pageSize = 15,
  sortBy: "revenue" | "units" | "price" | "review" = "revenue",
  search = "",
  signal?: AbortSignal
): Promise<ProductsOverviewResponse> {
  const params: Record<string, string | number> = {
    ...cleanFilterParams(filters),
    page,
    page_size: pageSize,
    sort_by: sortBy,
  };
  if (search.trim()) params.search = search.trim();
  const { data } = await apiClient.get<ProductsOverviewResponse>("/api/products/overview", {
    params,
    signal,
  });
  return data;
}

export async function fetchDeliveryOverview(
  filters: GlobalFilters,
  signal?: AbortSignal
): Promise<DeliveryOverviewResponse> {
  const { data } = await apiClient.get<DeliveryOverviewResponse>("/api/delivery/overview", {
    params: cleanFilterParams(filters),
    signal,
  });
  return data;
}

export async function fetchReviewsOverview(
  filters: GlobalFilters,
  signal?: AbortSignal
): Promise<ReviewsOverviewResponse> {
  const { data } = await apiClient.get<ReviewsOverviewResponse>("/api/reviews/overview", {
    params: cleanFilterParams(filters),
    signal,
  });
  return data;
}

export async function fetchSegmentationSummary(signal?: AbortSignal): Promise<SegmentationSummaryResponse> {
  const { data } = await apiClient.get<SegmentationSummaryResponse>("/api/segmentation/summary", { signal });
  return data;
}

export async function fetchMlForecast(horizon = 30, signal?: AbortSignal): Promise<ForecastResponse> {
  const { data } = await apiClient.get<ForecastResponse>("/api/ml/forecast", {
    params: { horizon },
    signal,
  });
  return data;
}

export async function fetchMlSegments(signal?: AbortSignal): Promise<MLSegmentsResponse> {
  const { data } = await apiClient.get<MLSegmentsResponse>("/api/ml/segments", { signal });
  return data;
}

export async function predictInactivityRisk(
  payload: InactivityPredictRequest
): Promise<InactivityPredictResponse> {
  const { data } = await apiClient.post<InactivityPredictResponse>("/api/ml/inactivity/predict", payload);
  return data;
}

export async function fetchMlModels(includeInactive = false, signal?: AbortSignal): Promise<ModelsListResponse> {
  const { data } = await apiClient.get<ModelsListResponse>("/api/ml/models", {
    params: { include_inactive: includeInactive },
    signal,
  });
  return data;
}

export async function fetchMarketingFunnel(signal?: AbortSignal): Promise<FunnelResponse> {
  const { data } = await apiClient.get<FunnelResponse>("/api/marketing/funnel", { signal });
  return data;
}
