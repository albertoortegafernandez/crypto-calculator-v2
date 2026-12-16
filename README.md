# Crypto Calculator V2

A bilingual crypto and fiat converter that uses CoinLore v2 reference prices. Convert among 12 cryptocurrencies and to or from USD and EUR, and see recent market quotes alongside the calculator.

**[Try the live calculator](https://v0-crypto-calculator.vercel.app/)**

This is the public edition of a personal project by [Alberto Ortega](https://www.aortegaweb.com). The first prototype was built with assistance from v0. This edition preserves the V2 application and was prepared as a separate source snapshot. The existing Vercel deployment is maintained from the original private repository. This edition has its own GitHub Actions CI pipeline, which validates linting, TypeScript, unit and integration tests, the production build, and end-to-end tests. The live application remains deployed from the original private repository.

## Features

- Search by asset name or symbol, swap the conversion pair, and copy the formatted result.
- View eight cryptocurrency quotes in USD, their 24-hour change, and the time CoinLore synchronized the displayed data.
- Refresh quotes manually or every five minutes while the tab is visible.
- Switch between English and Spanish and light and dark themes. Language and theme preferences are stored in the browser.
- See when quotes are stale, missing, or affected by a provider error.

## Run locally

Use Node.js 22.x (22.13 or later) and pnpm 10.32.1. The pnpm version is pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). CoinLore's public API requires no key or environment variable. The development app fetches live prices when the market view requests them.

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Generate Next.js route types and run strict TypeScript checks |
| `pnpm test` | Run Jest unit and integration tests |
| `pnpm test:coverage` | Run Jest with coverage |
| `pnpm build` | Build for production |
| `pnpm start` | Start the production build |
| `pnpm exec playwright install chromium` | Install the Chromium browser used in end-to-end tests |
| `pnpm test:e2e` | Run the Chromium scenarios against a local production build |

Build the app and install Chromium before running the end-to-end tests. Jest mocks market data and Playwright intercepts market requests. The [CI workflow](.github/workflows/ci.yml) runs a frozen install, lint, typecheck, Jest coverage, the production build and Chromium checks on pushes and pull requests.

## Architecture

| Path | Responsibility |
| --- | --- |
| `app/` | Next.js App Router, page metadata, styles and the fixed `GET /api/market` route |
| `components/` | Converter, keyboard-accessible asset picker and market table |
| `hooks/use-market.ts` | Same-origin fetch, visibility-aware refresh and browser fallback |
| `lib/server/coinlore.ts` | Server-only provider requests, response validation, caching and backoff |
| `lib/conversion.ts` and `lib/market.ts` | Conversion, quote validation, age limits and snapshot handling |
| `__tests__/` and `e2e/` | Simulated provider and browser tests |

The server requests USD and EUR quotes and 24-hour changes for 12 fixed CoinLore IDs in one batch. It checks the provider IDs, symbols, numeric fields and batch synchronization time (`meta.synced_at`). A warm process shares concurrent refreshes and starts at most one refresh cycle per 15 minutes. Each provider attempt has a four-second timeout. Eligible transient failures may trigger one retry after 750 ms, and the app respects the rate-limit cooldown.

The market route returns a normalized snapshot, serves the calculator's same-origin browser requests and disables HTTP caching. Its browser request checks do not authenticate users. Quotes are flagged after 20 minutes and expire after one hour. A partial response can reuse unexpired quotes. A warm process or an open browser session can retain the latest usable snapshot in memory.

Prices are estimates. Conversion uses the requested fiat quote or a shared fiat reference across two crypto assets. Direct USD/EUR conversion requires an FX source. The asset catalog is fixed and local fallbacks are bounded by the lifetime of the process or browser session. CoinLore recommends about one request per second for sustained polling and has no monthly quota. Requests add up across independent processes and cold starts. [CoinLore API documentation](https://dev.coinlore.com/cryptocurrency-data-api)

## Historical verification

These are the results recorded on **December 14, 2026** for the original V2 release and its production deployment. They are historical results for that release.

| Check | Recorded result |
| --- | --- |
| Automated testing | 50 Jest tests, 3 Playwright scenarios and 97.87% local line coverage |
| Browser compatibility | 72 combinations across viewport sizes, browsers, languages and themes |
| Production Lighthouse performance | Mobile median 98 (96–100), desktop 100 |
| Other production Lighthouse categories | Accessibility, Best Practices and SEO scored 100 in the documented runs |
| Production Lighthouse mobile LCP | 1.51 s median |

The Lighthouse figures come from lab runs. The production sample was three mobile runs and one desktop run.

## Credits and licensing

Market data comes from CoinLore v2. The app links to CoinLore beside the market table. The PNG cryptocurrency icons are attributed to Cryptocurrency Icons. The app uses Inter Variable and Lucide through pnpm. [CoinLore attribution and API terms](https://dev.coinlore.com/cryptocurrency-data-api) · [Third-party notices](THIRD_PARTY_NOTICES.md)

The original application code is licensed under the [MIT License](LICENSE). The favicon and third-party material are documented in the [third-party notices](THIRD_PARTY_NOTICES.md). For security reports, see the [security policy](SECURITY.md).
