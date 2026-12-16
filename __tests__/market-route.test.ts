/** @jest-environment node */
import { GET, HEAD } from "@/app/api/market/route";
import { getMarket } from "@/lib/server/coinlore";

jest.mock("@/lib/server/coinlore", () => ({ getMarket: jest.fn() }));
const market = jest.mocked(getMarket);
const url = "http://localhost/api/market";
const fromCalculator = { headers: { "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty" } };

beforeEach(() => {
  market.mockReset();
});

test("rejects arbitrary query parameters and HEAD without accessing the provider", async () => {
  const response = await GET(new Request(`${url}?ids=another-asset`, fromCalculator));
  const head = HEAD();
  expect(response.status).toBe(400);
  expect(head.status).toBe(405);
  expect(head.headers.get("cache-control")).toBe("no-store");
  expect(market).not.toHaveBeenCalled();
});

test.each<HeadersInit>([
  {},
  { "sec-fetch-site": "cross-site", "sec-fetch-dest": "empty" },
  { "sec-fetch-site": "same-origin", "sec-fetch-dest": "document" },
])("rejects requests outside the calculator (%j)", async (headers) => {
  const response = await GET(new Request(url, { headers }));
  expect(response.status).toBe(403);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(market).not.toHaveBeenCalled();
});

test("sets safe cache headers and a rate limit response without quotes", async () => {
  market.mockResolvedValue({ snapshot: null, issue: "rate-limited", nextAttempt: Date.now() + 90_000 });
  const response = await GET(new Request(url, fromCalculator));
  expect(response.status).toBe(429);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(await response.json()).toEqual({ snapshot: null, issue: "rate-limited" });
});

test("serves the calculator without exposing the response to a shared HTTP cache", async () => {
  market.mockResolvedValue({ snapshot: { quotes: {} }, issue: null, nextAttempt: Date.now() + 60_000 });
  const response = await GET(new Request(url, fromCalculator));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
  expect(await response.json()).toEqual({ snapshot: { quotes: {} }, issue: null });
});
