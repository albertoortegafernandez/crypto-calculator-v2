# Maintenance guide

- Use the Next.js App Router, TypeScript and the pinned pnpm version. Commit dependency changes with `pnpm-lock.yaml`.
- Keep calculations in `lib/conversion.ts` and CoinLore v2 access in `lib/server/coinlore.ts`. Preserve the fixed market route for same-origin browser requests and the client-safe response.
- Use verified CoinLore IDs and the provider's batch sync timestamp. Keep provider requests keyless and credit CoinLore next to the market data.
- Update both languages when changing user-facing text. Check the asset picker by keyboard and the layout at 320 px in both themes.
- Keep static markup in server components when it has no browser state. Preserve the native dialog's focus behavior and the market hook's timeout cleanup.
- Keep simulated responses in tests. Run `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage`, `pnpm build`, and `pnpm test:e2e` before proposing changes.
