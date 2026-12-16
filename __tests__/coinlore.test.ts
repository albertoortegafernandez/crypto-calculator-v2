/** @jest-environment node */
import { cacheDuration, maximumAge, readMarketResponse } from "@/lib/market";
import { createMarketCache, fetchCoinLore, MarketError, parseCoinLore } from "@/lib/server/coinlore";

jest.mock("server-only", () => ({}));

const start = 1_800_000_000_000;
const fixture = {
  meta: { synced_at: new Date(start).toISOString(), vs: ["USD", "EUR"], not_found: [] },
  data: {
    "90": { id: "90", symbol: "BTC", prices: { USD: "62000", EUR: "57000" }, percent_change_24h: "2.25" },
    "80": { id: "80", symbol: "ETH", prices: { USD: "3.1e3", EUR: "2850" }, percent_change_24h: null },
    "48543": { id: "48543", symbol: "SOL", prices: { USD: "-1", EUR: "0" } },
    "257": { id: "136383", symbol: "ADA", prices: { USD: "0.95" } },
    "2": { id: "2", symbol: "TDOGE", prices: { USD: "0.2", EUR: "0.18" } },
    "518": { id: "518", symbol: "USDT", prices: { USD: " 0.99 ", EUR: "9.2e-1" }, percent_change_24h: "NaN" },
    "999": { id: "999", symbol: "BTC", prices: { USD: "8", EUR: "7" } },
  },
};

test("validates the provider’s IDs, prices, timestamps and partial quote data", () => {
  const snapshot = parseCoinLore(fixture, start);
  expect(Object.keys(snapshot.quotes)).toEqual(["bitcoin", "ethereum", "tether"]);
  expect(snapshot.quotes.bitcoin).toEqual({ prices: { usd: 62000, eur: 57000 }, change: 2.25, updatedAt: start });
  expect(snapshot.quotes.ethereum).toEqual({ prices: { usd: 3100, eur: 2850 }, change: null, updatedAt: start });
  expect(snapshot.quotes.tether).toEqual({ prices: { eur: 0.92 }, change: null, updatedAt: start });
  expect(() => parseCoinLore({ meta: fixture.meta, data: [] }, start)).toThrow("invalid-data");
  expect(() => parseCoinLore(fixture, start + maximumAge)).toThrow("invalid-data");
  expect(readMarketResponse({ snapshot, issue: null }, start)).toEqual({ snapshot, issue: null });
  expect(readMarketResponse({ snapshot, issue: "bad-code" }, start)).toBeNull();
});

test.each([undefined, "2027-02-30T00:00:00Z", "2027-01-15", new Date(start + 61_000).toISOString()])(
  "rejects an invalid or future batch sync timestamp (%s)",
  (synced_at) => {
    expect(() => parseCoinLore({ ...fixture, meta: { synced_at } }, start)).toThrow("invalid-data");
  },
);

test("asks for the curated set in one keyless USD/EUR request", async () => {
  const fetcher = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>().mockResolvedValue(Response.json(fixture));
  const snapshot = await fetchCoinLore({ fetcher, now: () => start });
  expect(snapshot.quotes.bitcoin?.prices.eur).toBe(57000);
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, options] = fetcher.mock.calls[0];
  const query = new URL(String(url));
  expect(query.origin + query.pathname).toBe("https://api.coinlore.net/api/v2/price/");
  expect(query.searchParams.get("ids")).toBe("90,80,48543,58,2710,2,257,2751,518,33285,1,44883");
  expect(query.searchParams.get("vs")).toBe("usd,eur");
  expect(query.searchParams.get("include")).toBe("change_24h");
  expect(options?.headers).toEqual({ accept: "application/json" });
});

test("handles a 429 with Retry-After and no immediate retry", async () => {
  const fetcher = jest.fn().mockResolvedValue(new Response(null, { status: 429, headers: { "Retry-After": "1200" } }));
  await expect(fetchCoinLore({ fetcher, now: () => start })).rejects.toMatchObject({
    issue: "rate-limited", retryAfter: 1_200_000,
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("defers a 503 with an HTTP-date Retry-After instead of using the short retry", async () => {
  const retry = new Date(start + 1_800_000).toUTCString();
  const fetcher = jest.fn().mockResolvedValue(new Response(null, { status: 503, headers: { "Retry-After": retry } }));
  await expect(fetchCoinLore({ fetcher, now: () => start })).rejects.toMatchObject({
    issue: "provider", retryAfter: 1_800_000,
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("retries a timeout once with backoff and exposes the final error", async () => {
  const fetcher: typeof fetch = jest.fn((_url, options) => new Promise((_resolve, reject) => {
    options?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  }));
  const pause = jest.fn().mockResolvedValue(undefined);
  await expect(fetchCoinLore({ fetcher, pause, timeout: 5 })).rejects.toMatchObject({ issue: "timeout" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(pause).toHaveBeenCalledWith(750);
});

test("recovers from a transient network failure, but rejects malformed JSON", async () => {
  const fetcher = jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(Response.json(fixture));
  const pause = jest.fn().mockResolvedValue(undefined);
  await expect(fetchCoinLore({ fetcher, pause, now: () => start })).resolves.toHaveProperty("quotes.bitcoin");
  expect(fetcher).toHaveBeenCalledTimes(2);
  fetcher.mockResolvedValueOnce(new Response("broken"));
  await expect(fetchCoinLore({ fetcher })).rejects.toMatchObject({ issue: "invalid-data" });
});

test("shares in-flight work, keeps recent quotes on failure and expires them", async () => {
  let time = start;
  const snapshot = parseCoinLore(fixture, start);
  const load = jest.fn().mockResolvedValueOnce(snapshot).mockRejectedValue(new MarketError("rate-limited", false, 1_200_000));
  const market = createMarketCache(load, () => time);
  const [left, right] = await Promise.all([market(), market()]);
  expect(left.snapshot).toEqual(right.snapshot);
  expect(load).toHaveBeenCalledTimes(1);

  time += cacheDuration;
  const limited = await market();
  expect(limited).toMatchObject({ snapshot, issue: "rate-limited", nextAttempt: time + 1_200_000 });
  time += cacheDuration;
  await market();
  expect(load).toHaveBeenCalledTimes(2);
  time = start + maximumAge;
  expect(await market()).toMatchObject({ snapshot: null, issue: "rate-limited" });
});

test("keeps a better existing quote when a partial refresh is older", async () => {
  let time = start;
  const snapshot = parseCoinLore(fixture, start);
  const load = jest.fn().mockResolvedValueOnce(snapshot).mockResolvedValueOnce({
    quotes: { bitcoin: { prices: { usd: 1 }, change: null, updatedAt: start - 60_000 } },
  });
  const market = createMarketCache(load, () => time);
  await market();
  time += cacheDuration;
  expect((await market()).snapshot).toEqual(snapshot);
});
