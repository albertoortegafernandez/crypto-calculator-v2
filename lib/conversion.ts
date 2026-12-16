import { isFiat, type AssetId } from "./assets";
import { positiveNumber, type Snapshot } from "./market";

const maximumAmount = 1e15;

export function parseAmount(input: string): number | null {
  const text = input.trim();
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/u.test(text)) return null;
  const decimal = text.replace(",", ".");
  const amount = Number(decimal);
  if (amount === maximumAmount) {
    const [whole, fraction = ""] = decimal.split(".");
    if (Number(whole) === maximumAmount && /[1-9]/u.test(fraction)) return null;
  }
  if (!Number.isFinite(amount) || amount > maximumAmount || (amount === 0 && /[1-9]/u.test(text))) return null;
  return amount;
}

export function exchangeRate(from: AssetId, to: AssetId, snapshot: Snapshot | null): number | null {
  if (from === to) return 1;
  if (!snapshot) return null;

  const { quotes } = snapshot;
  let rate: number | undefined;
  if (isFiat(from)) {
    if (!isFiat(to)) {
      const price = positiveNumber(quotes[to]?.prices[from]);
      if (price) rate = 1 / price;
    }
  } else if (isFiat(to)) {
    rate = quotes[from]?.prices[to];
  } else {
    // Both sides use the same reference currency. Fall back to EUR when USD is missing.
    for (const currency of ["usd", "eur"] as const) {
      const source = positiveNumber(quotes[from]?.prices[currency]);
      const target = positiveNumber(quotes[to]?.prices[currency]);
      if (source && target) {
        rate = positiveNumber(source / target);
        if (rate) break;
      }
    }
  }
  return positiveNumber(rate) ?? null;
}

export function convertAmount(amount: number | null, rate: number | null): number | null {
  const validRate = positiveNumber(rate);
  if (amount === null || amount < 0 || amount > maximumAmount || !validRate) return null;
  const result = amount * validRate;
  return Number.isFinite(result) && (amount === 0 || result > 0) ? result : null;
}

type Locale = "en-US" | "es-ES";

export function formatValue(value: number, locale: Locale, currency?: Uppercase<"usd" | "eur">): string {
  const abs = Math.abs(value);
  const notation = (abs > 0 && abs < 1e-8) || abs >= 1e15 ? "scientific" : "standard";
  const digits: Intl.NumberFormatOptions = notation === "scientific" || (abs > 0 && abs < 1)
    ? { maximumSignificantDigits: 6 }
    : currency ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 8 };

  return new Intl.NumberFormat(locale, {
    ...(currency ? { style: "currency", currency } : {}),
    notation,
    ...digits,
  }).format(value);
}

export function formatChange(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
    signDisplay: "exceptZero",
  }).format(value / 100);
}
