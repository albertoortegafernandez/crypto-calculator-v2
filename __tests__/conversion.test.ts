import { convertAmount, exchangeRate, formatChange, formatValue, parseAmount } from "@/lib/conversion";
import type { Snapshot } from "@/lib/market";

const snapshot: Snapshot = {
  quotes: {
    bitcoin: { prices: { usd: 64000.32, eur: 59000 }, change: null, updatedAt: 1 },
    ethereum: { prices: { usd: 2500.16, eur: 2300 }, change: null, updatedAt: 1 },
    solana: { prices: { eur: 150 }, change: null, updatedAt: 1 },
    cardano: { prices: { usd: 0 }, change: null, updatedAt: 1 },
  },
};

test.each([["1", 1], ["1.25", 1.25], [" 1,25 ", 1.25], [".00000000001", 1e-11], ["0", 0], ["1000000000000000,000", 1e15], ["999999999999999.999", 1e15]])(
  "parses the decimal amount %s",
  (input, expected) => expect(parseAmount(input)).toBe(expected),
);

test.each(["", "-1", "1e9", "2abc", "1,200.20", "Infinity", "99999999999999999999", "1000000000000000,001", `0.${"0".repeat(330)}1`])(
  "rejects the invalid amount %s",
  (input) => expect(parseAmount(input)).toBeNull(),
);

test("converts crypto pairs with an unrounded rate and a consistent inverse", () => {
  const forward = exchangeRate("bitcoin", "ethereum", snapshot);
  const reverse = exchangeRate("ethereum", "bitcoin", snapshot);
  expect(forward).toBe(64000.32 / 2500.16);
  expect(convertAmount(convertAmount(0.005, forward), reverse)).toBeCloseTo(0.005, 15);
  expect(exchangeRate("bitcoin", "solana", snapshot)).toBe(59000 / 150);
});

test("handles fiat reference prices, identity, zero and missing prices", () => {
  expect(exchangeRate("bitcoin", "usd", snapshot)).toBe(64000.32);
  expect(exchangeRate("bitcoin", "eur", snapshot)).toBe(59000);
  expect(exchangeRate("eur", "solana", snapshot)).toBe(1 / 150);
  expect(exchangeRate("usd", "solana", snapshot)).toBeNull();
  expect(exchangeRate("usd", "eur", snapshot)).toBeNull();
  expect(exchangeRate("bitcoin", "bitcoin", null)).toBe(1);
  expect(exchangeRate("bitcoin", "ethereum", null)).toBeNull();
  expect(exchangeRate("cardano", "usd", snapshot)).toBeNull();
  expect(exchangeRate("usd", "cardano", snapshot)).toBeNull();
  expect(convertAmount(0, 0.001)).toBe(0);
  expect(convertAmount(-10, 1)).toBeNull();
  expect(convertAmount(1, 0)).toBeNull();
  expect(convertAmount(1e15, Number.MAX_VALUE)).toBeNull();
  expect(convertAmount(0.01, Number.MIN_VALUE)).toBeNull();
});

test("rounds only for display and preserves small values across locales", () => {
  expect(formatValue(12.345, "en-US", "USD")).toBe("$12.35");
  expect(formatValue(1234.5, "es-ES", "EUR")).toMatch(/^1234,50\s€$/u);
  expect(formatValue(1.23456789e-12, "es-ES")).toBe("1,23457E-12");
  expect(formatValue(0.00000001345678, "en-US")).toBe("0.0000000134568");
  expect(formatValue(1e16, "en-US")).toBe("1E16");
  expect(formatChange(1.235, "es-ES")).toBe("+1,24\u00a0%");
});
