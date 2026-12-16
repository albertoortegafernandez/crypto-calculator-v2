import { ArrowUpRight, BarChart3, Clock3, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { marketAssets } from "@/lib/assets";
import { formatChange, formatValue } from "@/lib/conversion";
import { isStale, type MarketIssue, type Snapshot } from "@/lib/market";
import type { Copy } from "@/lib/messages";
import { AssetIcon } from "./asset-picker";

export function MarketOverview({ copy, snapshot, issue, loading, coolingDown, now, refresh }: {
  copy: Copy;
  snapshot: Snapshot | null;
  issue: MarketIssue | null;
  loading: boolean;
  coolingDown: boolean;
  now: number;
  refresh: () => Promise<void>;
}) {
  const dates = marketAssets.flatMap(({ id }) => {
    const quote = snapshot?.quotes[id];
    return quote?.prices.usd ? [quote.updatedAt] : [];
  });
  const oldest = dates.length ? Math.min(...dates) : null;
  const delayed = oldest !== null && isStale(oldest, now);
  const status = loading
    ? (oldest === null ? copy.loading : copy.refreshing)
    : oldest === null ? copy.noQuotes : delayed ? copy.stale : issue ? copy.cached : copy.updated;
  const date = oldest === null ? null : new Date(oldest);
  const dateLabel = date && new Intl.DateTimeFormat(copy.locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
  const refreshUnavailable = loading || coolingDown;

  return (
    <section className="panel market-panel" aria-labelledby="market-title">
      <div className="panel-heading">
        <span className="panel-icon"><BarChart3 size={19} aria-hidden="true" /></span>
        <div className="market-heading-text">
          <h2 id="market-title">{copy.market}</h2>
          <a className="market-attribution" href="https://www.coinlore.com/" lang="en">
            Data provided by CoinLore <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
        <button type="button" className="icon-button refresh-button" aria-disabled={refreshUnavailable}
          aria-label={copy.refresh} title={copy.refresh} onClick={() => { if (!refreshUnavailable) void refresh(); }}>
          <RefreshCw size={17} aria-hidden="true" />
        </button>
      </div>
      <table className="quotes" aria-labelledby="market-title" aria-busy={loading}>
        <thead>
          <tr>
            <th scope="col">{copy.asset}</th>
            <th scope="col">{copy.price}</th>
            <th scope="col">{copy.change}</th>
          </tr>
        </thead>
        <tbody>
          {marketAssets.map((asset) => {
            const quote = snapshot?.quotes[asset.id];
            const price = quote?.prices.usd;
            const change = quote?.change ?? null;
            return (
              <tr key={asset.id}>
                <th scope="row">
                  <div className="quote-asset">
                    <AssetIcon asset={asset} />
                    <span><strong>{asset.name}</strong><small>{asset.symbol}</small></span>
                  </div>
                </th>
                <td className="quote-price">
                  {price ? formatValue(price, copy.locale, "USD") : <><span aria-hidden="true">—</span><span className="sr-only">{copy.missing}</span></>}
                  {price && quote && isStale(quote.updatedAt, now) && (
                    <span className="quote-age" title={copy.staleQuote}>
                      <Clock3 size={13} aria-hidden="true" /><span className="sr-only"> {copy.staleQuote}</span>
                    </span>
                  )}
                </td>
                <td>
                  {change === null ? <><span aria-hidden="true">—</span><span className="sr-only">{copy.missing}</span></> : (
                    <span className={`change ${change > 0 ? "positive" : change < 0 ? "negative" : ""}`}>
                      {change > 0 && <TrendingUp size={13} aria-hidden="true" />}
                      {change < 0 && <TrendingDown size={13} aria-hidden="true" />}
                      {formatChange(change, copy.locale)}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="market-footer" role="status">
        <div className="market-status">
          <span className={`status-indicator ${delayed || issue ? "delayed" : oldest !== null ? "fresh" : ""}`} aria-hidden="true" />
          <span>{status}</span>
          {date && <time dateTime={date.toISOString()} title={copy.oldestMarketSync}>{copy.marketSync}: {dateLabel}</time>}
        </div>
        {issue && <p className="market-issue">{copy.issues[issue]}</p>}
      </div>
    </section>
  );
}
