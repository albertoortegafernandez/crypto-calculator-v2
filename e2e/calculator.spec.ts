import { expect, test } from "@playwright/test";
import type { MarketResponse } from "../lib/market";

function quotes(): MarketResponse {
  const updatedAt = Date.now();
  return {
    snapshot: { quotes: {
      bitcoin: { prices: { usd: 62_000, eur: 56_000 }, change: 2, updatedAt },
      ethereum: { prices: { usd: 3_100, eur: 2_800 }, change: -1, updatedAt },
    } },
    issue: null,
  };
}

test("selects EUR by keyboard and converts a Spanish decimal", async ({ page }) => {
  await page.route("**/api/market", (route) => route.fulfill({ json: quotes() }));
  await page.goto("/");
  await expect(page.getByText("Quotes updated", { exact: true })).toBeVisible();
  await expect(page.locator("dialog button")).toHaveCount(0);
  await page.getByRole("button", { name: "ES Español" }).click();
  await page.getByRole("textbox", { name: /Cantidad/ }).fill("1,5");
  const picker = page.getByRole("button", { name: /Seleccionar activo de destino/ });
  await picker.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  const search = dialog.getByRole("searchbox");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(search).toBeFocused();
  await search.fill("EUR");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.locator("dialog button")).toHaveCount(0);
  await expect(picker).toBeFocused();
  await expect(page.locator("output")).toHaveText("84.000 EUR");

  await page.getByRole("button", { name: /Seleccionar activo de origen/ }).click();
  await dialog.getByRole("searchbox").fill("USD");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByText("El cambio directo entre USD y EUR no está disponible. Elige una criptomoneda.")).toBeVisible();
  await expect(page.locator("output")).toHaveText("—");
});

test("swaps assets and copies the displayed result", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("**/api/market", (route) => route.fulfill({ json: quotes() }));
  await page.goto("/");
  await expect(page.locator("output")).toHaveText("20 ETH");
  await page.getByRole("button", { name: "Swap assets" }).click();
  await expect(page.locator("output")).toHaveText("0.05 BTC");
  await page.getByRole("button", { name: "Copy result" }).click();
  await expect(page.getByText("Result copied", { exact: true })).toBeAttached();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("0.05 BTC");
});

test("shows a failed first request and recovers by keyboard without losing focus", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/market", (route) => route.fulfill(
    requests++ === 0
      ? { status: 504, json: { snapshot: null, issue: "timeout" } }
      : { json: quotes() },
  ));
  await page.goto("/");
  await expect(page.getByText("The data provider took too long to respond.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy result" })).toBeDisabled();
  const refresh = page.getByRole("button", { name: "Refresh prices" });
  await refresh.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("output")).toHaveText("20 ETH");
  await expect(refresh).toBeFocused();
  expect(requests).toBe(2);
});
