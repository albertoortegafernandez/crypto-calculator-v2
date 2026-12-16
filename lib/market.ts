import { cryptoAssets, type CryptoId, type FiatId } from "./assets";

const minute = 60_000;
export const cacheDuration = 15 * minute;
export const refreshInterval = 5 * minute;
export const staleAge = 20 * minute;
export const maximumAge = 60 * minute;

const marketIssues = ["rate-limited", "timeout", "network", "invalid-data", "provider"] as const;
export type MarketIssue = (typeof marketIssues)[number];

type Quote = {
  prices: Partial<Record<FiatId, number>>;
  change: number | null;
  updatedAt: number;
};

export type Snapshot = { quotes: Partial<Record<CryptoId, Quote>> };
export type MarketResponse = { snapshot: Snapshot | null; issue: MarketIssue | null };

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function positiveNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

export function readQuote(usd: unknown, eur: unknown, change: unknown, updatedAt: unknown, now: number): Quote | null {
  const prices = { usd: positiveNumber(usd), eur: positiveNumber(eur) };
  const time = positiveNumber(updatedAt);

  if ((!prices.usd && !prices.eur) || !time || !Number.isSafeInteger(time) || time > now + minute) return null;

  return {
    prices,
    change: prices.usd && typeof change === "number" && Number.isFinite(change) && change >= -100 ? change : null,
    updatedAt: time,
  };
}

export function readMarketResponse(value: unknown, now: number): MarketResponse | null {
  const response = asRecord(value);
  if (!response) return null;

  const issue = marketIssues.find((candidate) => candidate === response.issue) ?? null;
  if (response.issue !== null && !issue) return null;
  if (response.snapshot === null && issue) return { snapshot: null, issue };

  const source = asRecord(asRecord(response.snapshot)?.quotes);
  if (!source) return null;

  const quotes: Snapshot["quotes"] = {};
  for (const { id } of cryptoAssets) {
    const item = asRecord(source[id]);
    if (!item) continue;
    const prices = asRecord(item.prices);
    const quote = readQuote(prices?.usd, prices?.eur, item.change, item.updatedAt, now);
    if (quote) quotes[id] = quote;
  }
  return Object.keys(quotes).length ? { snapshot: { quotes }, issue } : null;
}

export function isStale(timestamp: number, now: number): boolean {
  return now - timestamp >= staleAge;
}

export function retryDelay(header: string | null, now: number): number {
  if (!header) return 0;
  const delay = /^\d{1,9}$/u.test(header) ? Number(header) * 1_000 : Date.parse(header) - now;
  return Number.isFinite(delay) ? Math.max(0, delay) : 0;
}

export function mergeSnapshots(current: Snapshot | null, incoming: Snapshot | null, now: number): Snapshot | null {
  const quotes = { ...current?.quotes };
  for (const { id } of cryptoAssets) {
    const quote = incoming?.quotes[id];
    if (quote && quote.updatedAt >= (quotes[id]?.updatedAt ?? 0)) quotes[id] = quote;
  }
  return usableSnapshot({ quotes }, now);
}

export function usableSnapshot(snapshot: Snapshot | null, now: number): Snapshot | null {
  if (!snapshot) return null;
  const quotes: Snapshot["quotes"] = {};
  for (const { id } of cryptoAssets) {
    const quote = snapshot.quotes[id];
    if (quote && now - quote.updatedAt < maximumAge) quotes[id] = quote;
  }
  return Object.keys(quotes).length ? { quotes } : null;
}
