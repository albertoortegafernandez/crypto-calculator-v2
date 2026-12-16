import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CryptoCalculator } from "@/components/crypto-calculator";
import { maximumAge, refreshInterval, staleAge, type MarketResponse } from "@/lib/market";

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

function response(data: MarketResponse | null, status = 200, retryAfter: string | null = null) {
  const headers = { get: (name: string) => name === "retry-after" ? retryAfter : null };
  return { status, ok: status < 400, headers, json: async () => data } as Response;
}

function prices(age = 0): MarketResponse {
  const updatedAt = Date.now() - age;
  return {
    issue: null,
    snapshot: { quotes: {
      bitcoin: { prices: { usd: 60_000, eur: 55_000 }, change: 2.45, updatedAt },
      ethereum: { prices: { usd: 3_000, eur: 2_750 }, change: -1.5, updatedAt },
    } },
  };
}

beforeAll(() => {
  global.fetch = fetchMock;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: false, addListener: jest.fn(), removeListener: jest.fn() }),
  });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } },
    close: { configurable: true, value(this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    } },
  });
});

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => response(prices()));
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test("shows loading before the first quote and formats the result and market overview", async () => {
  let resolve!: (value: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise((complete) => { resolve = complete; }));
  render(<CryptoCalculator />);
  expect(screen.getByText("Loading market data…")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Refresh prices" })).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByRole("button", { name: "Copy result" })).toBeDisabled();
  await act(async () => resolve(response(prices())));
  expect(screen.getByRole("status", { name: /estimated result/iu })).toHaveTextContent("20 ETH");
  expect(screen.getByText("1 BTC = 20 ETH")).toBeInTheDocument();
  expect(screen.getByText("$60,000.00")).toBeInTheDocument();
  expect(screen.getByText("-1.50%")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledWith("/api/market", expect.objectContaining({ signal: expect.anything() }));
});

test("converts while typing, rejects invalid quantities and keeps the value zero", async () => {
  render(<CryptoCalculator />);
  await screen.findByText("Quotes updated");
  const input = screen.getByRole("textbox", { name: /amount/iu });
  const output = screen.getByRole("status", { name: /estimated result/iu });
  fireEvent.change(input, { target: { value: "2.5" } });
  expect(output).toHaveTextContent("50 ETH");
  fireEvent.change(input, { target: { value: "-1" } });
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(output).toHaveTextContent("—");
  fireEvent.change(input, { target: { value: "0" } });
  expect(output).toHaveTextContent("0 ETH");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("finds assets by symbol and name, supports keyboard selection and swaps the pair", async () => {
  const user = userEvent.setup();
  render(<CryptoCalculator />);
  await screen.findByText("Quotes updated");
  const destination = screen.getByRole("button", { name: /select destination asset/iu });
  await user.click(destination);
  let dialog = screen.getByRole("dialog", { name: "Select destination asset" });
  await user.type(within(dialog).getByRole("searchbox"), "zzzz");
  expect(within(dialog).getByText("No assets found.", { selector: "p" })).toBeInTheDocument();
  await user.clear(within(dialog).getByRole("searchbox"));
  await user.type(within(dialog).getByRole("searchbox"), "eur");
  await user.keyboard("{ArrowDown}{Enter}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(destination).toHaveFocus();
  expect(screen.getByText("1 BTC = 55,000 EUR")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Swap assets" }));
  expect(screen.getByText("1 EUR = 0.0000181818 BTC")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /select destination asset/iu }));
  dialog = screen.getByRole("dialog");
  await user.type(within(dialog).getByRole("searchbox"), "ethere");
  await user.click(within(dialog).getByRole("button", { name: "Ethereum ETH" }));
  expect(screen.getByRole("status", { name: /estimated result/iu })).toHaveTextContent("0.000363636 ETH");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("recovers from an API error through manual refresh and keeps quotes on a subsequent failure", async () => {
  fetchMock.mockResolvedValueOnce(response({ snapshot: null, issue: "network" }, 503));
  render(<CryptoCalculator />);
  expect(await screen.findByText(/connection failed/iu)).toBeInTheDocument();
  expect(screen.getByText("Quotes unavailable")).toBeInTheDocument();
  const refresh = screen.getByRole("button", { name: "Refresh prices" });
  fireEvent.click(refresh);
  expect(await screen.findByText("$60,000.00")).toBeInTheDocument();
  expect(screen.queryByText(/connection failed/iu)).not.toBeInTheDocument();

  fetchMock.mockResolvedValueOnce(response({ snapshot: null, issue: "timeout" }, 504));
  fireEvent.click(refresh);
  expect(await screen.findByText(/took too long/iu)).toBeInTheDocument();
  expect(screen.getByText("$60,000.00")).toBeInTheDocument();
});

test("labels outdated cells and conversion, then discards expired data", async () => {
  fetchMock.mockImplementationOnce(async () => response(prices(staleAge + 1_000)));
  render(<CryptoCalculator />);
  expect(await screen.findByText("Outdated quotes")).toBeInTheDocument();
  expect(screen.getAllByText("Outdated quote")).toHaveLength(2);
  expect(screen.getByText("This conversion uses an outdated quote.")).toBeInTheDocument();

  jest.spyOn(Date, "now").mockReturnValue(Date.now() + maximumAge);
  fetchMock.mockResolvedValueOnce(response({ snapshot: null, issue: "network" }, 503));
  fireEvent.click(screen.getByRole("button", { name: "Refresh prices" }));
  expect(await screen.findByText("Quotes unavailable")).toBeInTheDocument();
  expect(screen.queryByText("$60,000.00")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy result" })).toBeDisabled();
});

test("uses localized output, copies the value and remembers the language", async () => {
  const user = userEvent.setup();
  const view = render(<CryptoCalculator />);
  await screen.findByText("Quotes updated");
  await user.click(screen.getByRole("button", { name: "ES Español" }));
  expect(document.documentElement.lang).toBe("es");
  expect(screen.getByRole("row", { name: /bitcoin/iu })).toHaveTextContent(/60\.000,00\s*(?:US)?\$/u);
  await user.click(screen.getByRole("button", { name: "Copiar resultado" }));
  expect(await navigator.clipboard.readText()).toBe("20 ETH");
  expect(await screen.findByText("Resultado copiado")).toBeInTheDocument();
  view.unmount();
  render(<CryptoCalculator />);
  expect(await screen.findByRole("heading", { name: "Convierte cripto y divisas" })).toBeInTheDocument();
  await screen.findByText("Cotizaciones actualizadas");
});

test("skips scheduled requests while hidden and refreshes on return", async () => {
  jest.useFakeTimers();
  let visibility: DocumentVisibilityState = "visible";
  jest.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  render(<CryptoCalculator />);
  await act(async () => {});
  expect(fetchMock).toHaveBeenCalledTimes(1);
  visibility = "hidden";
  await act(async () => jest.advanceTimersByTime(refreshInterval * 2));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  visibility = "visible";
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("honors Retry-After even when a 429 has no app response body", async () => {
  jest.useFakeTimers();
  fetchMock.mockResolvedValueOnce(response(null, 429, "120"));
  render(<CryptoCalculator />);
  await act(async () => {});
  const refresh = screen.getByRole("button", { name: "Refresh prices" });
  expect(screen.getByText(/reached its rate limit/iu)).toBeInTheDocument();
  expect(refresh).toHaveAttribute("aria-disabled", "true");
  await act(async () => jest.advanceTimersByTime(60_000));
  fireEvent.click(refresh);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await act(async () => jest.advanceTimersByTime(60_000));
  expect(refresh).toHaveAttribute("aria-disabled", "false");
  fireEvent.click(refresh);
  expect(await screen.findByText("$60,000.00")).toBeInTheDocument();
});

test("retains newer and missing quotes when a different instance sends partial data", async () => {
  const updatedAt = Date.now() - 60_000;
  render(<CryptoCalculator />);
  await screen.findByText("Quotes updated");
  fetchMock.mockResolvedValueOnce(response({ snapshot: { quotes: {
    bitcoin: { prices: { usd: 1 }, change: null, updatedAt },
    solana: { prices: { usd: 125 }, change: null, updatedAt },
  } }, issue: null }));
  fireEvent.click(screen.getByRole("button", { name: "Refresh prices" }));
  expect(await screen.findByText("$125.00")).toBeInTheDocument();
  expect(screen.getByRole("status", { name: /estimated result/iu })).toHaveTextContent("20 ETH");
});

test("warns about the assets in the selected rate independently of the market table", async () => {
  const user = userEvent.setup();
  const initial = prices();
  fetchMock.mockResolvedValueOnce(response({
    snapshot: { quotes: { ...initial.snapshot?.quotes,
      tether: { prices: { usd: 1 }, change: null, updatedAt: Date.now() - staleAge },
    } },
    issue: null,
  }));
  render(<CryptoCalculator />);
  await screen.findByText("Quotes updated");
  expect(screen.queryByText("This conversion uses an outdated quote.")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /select destination asset/iu }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Tether USDT" }));
  expect(screen.getByText("This conversion uses an outdated quote.")).toBeInTheDocument();
  expect(screen.getByText("Quotes updated")).toBeInTheDocument();
});

test("aborts a pending request when the app unmounts", () => {
  jest.useFakeTimers();
  fetchMock.mockReturnValueOnce(new Promise(() => {}));
  const view = render(<CryptoCalculator />);
  const signal = fetchMock.mock.calls[0][1]?.signal;
  expect(signal?.aborted).toBe(false);
  view.unmount();
  expect(signal?.aborted).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

test("reports a browser timeout and releases the refresh control", async () => {
  jest.useFakeTimers();
  fetchMock.mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
    options?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  }));
  render(<CryptoCalculator />);
  await act(async () => jest.advanceTimersByTime(12_000));
  expect(screen.getByText(/took too long/iu)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Refresh prices" })).toHaveAttribute("aria-disabled", "false");
});

test("keeps feedback for the latest clipboard attempt and shows permission failures", async () => {
  userEvent.setup();
  let rejectOldCopy!: () => void;
  jest.spyOn(navigator.clipboard, "writeText")
    .mockReturnValueOnce(new Promise((_resolve, reject) => { rejectOldCopy = () => reject(new Error("denied")); }))
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("denied"));
  render(<CryptoCalculator />);
  await screen.findByText("Quotes updated");
  const copy = screen.getByRole("button", { name: "Copy result" });
  fireEvent.click(copy);
  fireEvent.change(screen.getByRole("textbox", { name: /amount/iu }), { target: { value: "2" } });
  fireEvent.click(copy);
  expect(await screen.findByText("Result copied")).toBeInTheDocument();
  await act(async () => rejectOldCopy());
  expect(screen.getByText("Result copied")).toBeInTheDocument();
  fireEvent.click(copy);
  expect(await screen.findByText(/copy it manually/iu)).toBeInTheDocument();
});
