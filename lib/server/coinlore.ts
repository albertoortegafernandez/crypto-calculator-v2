import "server-only";
import { cryptoAssets, type CryptoId } from "../assets";
import { asRecord, cacheDuration, mergeSnapshots, readQuote, retryDelay, usableSnapshot, type MarketIssue, type Snapshot } from "../market";

const coinLoreIds: Record<CryptoId, string> = {
  bitcoin: "90",
  ethereum: "80",
  solana: "48543",
  ripple: "58",
  binancecoin: "2710",
  dogecoin: "2",
  cardano: "257",
  chainlink: "2751",
  tether: "518",
  "usd-coin": "33285",
  litecoin: "1",
  "avalanche-2": "44883",
};

const endpoint = new URL("https://api.coinlore.net/api/v2/price/");
endpoint.search = new URLSearchParams({
  ids: cryptoAssets.map(({ id }) => coinLoreIds[id]).join(","),
  vs: "usd,eur",
  include: "change_24h",
}).toString();

export class MarketError extends Error {
  constructor(
    public readonly issue: MarketIssue,
    public readonly retryable = false,
    public readonly retryAfter = 0,
  ) {
    super(issue);
  }
}

function decimal(value: unknown) {
  return typeof value === "string" && /^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/iu.test(value)
    ? Number(value)
    : undefined;
}

export function parseCoinLore(value: unknown, now: number): Snapshot {
  const payload = asRecord(value);
  const source = asRecord(payload?.data);
  const syncedAt = asRecord(payload?.meta)?.synced_at;
  const iso = typeof syncedAt === "string"
    ? /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/u.exec(syncedAt)
    : null;
  if (!source || !iso) throw new MarketError("invalid-data");
  const timestamp = `${iso[1]}.${(iso[2] ?? "").padEnd(3, "0")}Z`;
  const time = Date.parse(timestamp);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== timestamp) throw new MarketError("invalid-data");

  const quotes: Snapshot["quotes"] = {};
  for (const { id, symbol } of cryptoAssets) {
    const providerId = coinLoreIds[id];
    const item = asRecord(source[providerId]);
    if (item?.id !== providerId || item.symbol !== symbol) continue;
    const prices = asRecord(item.prices);
    const quote = readQuote(decimal(prices?.USD), decimal(prices?.EUR), decimal(item.percent_change_24h), time, now);
    if (quote) quotes[id] = quote;
  }

  const snapshot = usableSnapshot({ quotes }, now);
  if (!snapshot) throw new MarketError("invalid-data");
  return snapshot;
}

type ProviderOptions = {
  fetcher?: typeof fetch;
  now?: () => number;
  pause?: (milliseconds: number) => Promise<void>;
  timeout?: number;
};

export async function fetchCoinLore({
  fetcher = fetch,
  now = Date.now,
  pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  timeout = 4_000,
}: ProviderOptions = {}): Promise<Snapshot> {
  async function attempt() {
    const signal = AbortSignal.timeout(timeout);
    let response: Response;
    try {
      response = await fetcher(endpoint, {
        headers: { accept: "application/json" },
        cache: "no-store",
        redirect: "error",
        signal,
      });
    } catch {
      throw new MarketError(signal.aborted ? "timeout" : "network", true);
    }

    if (response.status === 429) {
      throw new MarketError("rate-limited", false, retryDelay(response.headers.get("retry-after"), now()));
    }
    if (!response.ok) {
      const delay = retryDelay(response.headers.get("retry-after"), now());
      const timedOut = response.status === 408 || response.status === 504;
      throw new MarketError(timedOut ? "timeout" : "provider", timedOut || response.status >= 500, delay);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      if (signal.aborted) throw new MarketError("timeout", true);
      throw new MarketError("invalid-data");
    }
    return parseCoinLore(payload, now());
  }

  try {
    return await attempt();
  } catch (error) {
    const backoff = 750;
    if (!(error instanceof MarketError) || !error.retryable || error.retryAfter > backoff) throw error;
    await pause(backoff);
    return attempt();
  }
}

export function createMarketCache(load: () => Promise<Snapshot>, now = Date.now) {
  let latest: Snapshot | null = null;
  let issue: MarketIssue | null = null;
  let nextAttempt = 0;
  let pending: Promise<void> | null = null;

  return async function getMarket() {
    if (!pending && now() >= nextAttempt) {
      nextAttempt = now() + cacheDuration;
      pending = Promise.resolve().then(load).then((snapshot) => {
        latest = mergeSnapshots(latest, snapshot, now());
        issue = null;
      }).catch((error: unknown) => {
        issue = error instanceof MarketError ? error.issue : "provider";
        if (error instanceof MarketError) nextAttempt = Math.max(nextAttempt, now() + error.retryAfter);
      }).finally(() => {
        pending = null;
      });
    }

    await pending;
    const snapshot = usableSnapshot(latest, now());
    return { snapshot, issue: issue ?? (snapshot ? null : "invalid-data"), nextAttempt };
  };
}

export const getMarket = createMarketCache(fetchCoinLore);
