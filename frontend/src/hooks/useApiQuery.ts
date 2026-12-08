import { useCallback, useEffect, useRef, useState } from "react";
import { extractApiErrorMessage } from "../api/client";

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

// Module-level query cache + in-flight deduplication across routes & contexts
const queryCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();
const DEFAULT_TTL_MS = 5 * 60 * 1000;

export function clearApiCache(prefix?: string): void {
  if (!prefix) {
    queryCache.clear();
    inflightRequests.clear();
    return;
  }
  for (const key of queryCache.keys()) {
    if (key.startsWith(prefix)) {
      queryCache.delete(key);
    }
  }
}

export async function cachedFetch<T>(
  cacheKey: string,
  fetcher: (signal: AbortSignal) => Promise<T>,
  ttlMs = DEFAULT_TTL_MS,
  signal?: AbortSignal
): Promise<T> {
  const existing = queryCache.get(cacheKey) as CacheEntry<T> | undefined;
  if (existing && Date.now() - existing.timestamp < ttlMs) {
    return existing.data;
  }
  const inflight = inflightRequests.get(cacheKey) as Promise<T> | undefined;
  if (inflight) {
    return inflight;
  }
  const controller = new AbortController();
  const promise = fetcher(signal ?? controller.signal)
    .then((res) => {
      queryCache.set(cacheKey, { data: res, timestamp: Date.now() });
      return res;
    })
    .finally(() => {
      inflightRequests.delete(cacheKey);
    });
  inflightRequests.set(cacheKey, promise);
  return promise;
}

export interface ApiQueryState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  lastLatencyMs: number | null;
  refetch: () => void;
}

export function useApiQuery<T>(
  cacheKey: string,
  fetcher: (signal: AbortSignal) => Promise<T>,
  ttlMs = DEFAULT_TTL_MS
): ApiQueryState<T> {
  const cached = queryCache.get(cacheKey) as CacheEntry<T> | undefined;
  const isFresh = cached !== undefined && Date.now() - cached.timestamp < ttlMs;

  const [data, setData] = useState<T | null>(isFresh ? cached.data : null);
  const [loading, setLoading] = useState<boolean>(!isFresh);
  const [error, setError] = useState<string | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [trigger, setTrigger] = useState<number>(0);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const refetch = useCallback(() => {
    queryCache.delete(cacheKey);
    inflightRequests.delete(cacheKey);
    setTrigger((n) => n + 1);
  }, [cacheKey]);

  useEffect(() => {
    const existing = queryCache.get(cacheKey) as CacheEntry<T> | undefined;
    if (existing && Date.now() - existing.timestamp < ttlMs && trigger === 0) {
      setData(existing.data);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    const t0 = performance.now();

    setLoading(true);
    setError(null);

    cachedFetch(cacheKey, (sig) => fetcherRef.current(sig), ttlMs)
      .then((res) => {
        if (!active) return;
        const ms = Math.round(performance.now() - t0);
        setData(res);
        setLastLatencyMs(ms);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiErrorMessage(err));
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cacheKey, ttlMs, trigger]);

  return { data, loading, error, lastLatencyMs, refetch };
}
