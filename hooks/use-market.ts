import { useCallback, useEffect, useRef, useState } from "react";
import { mergeSnapshots, readMarketResponse, refreshInterval, retryDelay, usableSnapshot, type MarketResponse } from "@/lib/market";

const initialResponse: MarketResponse = { snapshot: null, issue: null };
const defaultRateLimitDelay = 60_000;

export function useMarket() {
  const [response, setResponse] = useState(initialResponse);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [retryAt, setRetryAt] = useState(0);
  const pending = useRef<{ controller: AbortController; timeout: ReturnType<typeof setTimeout> } | null>(null);
  const lastAttempt = useRef(0);

  const refresh = useCallback(async () => {
    if (pending.current || Date.now() < retryAt) return;
    const controller = new AbortController();
    const request = { controller, timeout: setTimeout(() => controller.abort(), 12_000) };
    pending.current = request;
    lastAttempt.current = Date.now();
    setNow(lastAttempt.current);
    setLoading(true);
    try {
      const apiResponse = await fetch("/api/market", { signal: controller.signal });
      const data = await apiResponse.json().catch(() => null);
      if (controller.signal.aborted) throw new Error("Market request timed out");
      if (pending.current !== request) return;
      const receivedAt = Date.now();
      const parsed = readMarketResponse(data, receivedAt);
      const rateLimited = apiResponse.status === 429 || parsed?.issue === "rate-limited";
      if (rateLimited) {
        const delay = retryDelay(apiResponse.headers.get("retry-after"), receivedAt);
        setRetryAt(receivedAt + (delay || defaultRateLimitDelay));
      }

      setResponse((previous) => ({
        snapshot: mergeSnapshots(previous.snapshot, apiResponse.ok ? parsed?.snapshot ?? null : null, receivedAt),
        issue: rateLimited ? "rate-limited"
          : parsed?.issue ?? (!apiResponse.ok ? "provider" : parsed ? null : "invalid-data"),
      }));
    } catch {
      if (pending.current !== request) return;
      setResponse((previous) => ({ ...previous, issue: controller.signal.aborted ? "timeout" : "network" }));
    } finally {
      clearTimeout(request.timeout);
      if (pending.current === request) {
        pending.current = null;
        setNow(Date.now());
        setLoading(false);
      }
    }
  }, [retryAt]);

  useEffect(() => () => {
    const request = pending.current;
    pending.current = null;
    if (request) {
      clearTimeout(request.timeout);
      request.controller.abort();
    }
    lastAttempt.current = 0;
  }, []);

  useEffect(() => {
    function updateWhenVisible() {
      if (document.visibilityState !== "visible") return;
      const time = Date.now();
      setNow(time);
      if (time - lastAttempt.current >= refreshInterval) void refresh();
    }

    updateWhenVisible();
    const interval = setInterval(updateWhenVisible, 60_000);
    document.addEventListener("visibilitychange", updateWhenVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", updateWhenVisible);
    };
  }, [refresh]);

  return { snapshot: usableSnapshot(response.snapshot, now), issue: response.issue, loading, coolingDown: now < retryAt, now, refresh };
}
