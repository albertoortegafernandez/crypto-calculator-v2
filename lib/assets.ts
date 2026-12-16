export const cryptoAssets = [
  { id: "bitcoin", name: "Bitcoin", symbol: "BTC" },
  { id: "ethereum", name: "Ethereum", symbol: "ETH" },
  { id: "solana", name: "Solana", symbol: "SOL" },
  { id: "ripple", name: "XRP", symbol: "XRP" },
  { id: "binancecoin", name: "BNB", symbol: "BNB" },
  { id: "dogecoin", name: "Dogecoin", symbol: "DOGE" },
  { id: "cardano", name: "Cardano", symbol: "ADA" },
  { id: "chainlink", name: "Chainlink", symbol: "LINK" },
  { id: "tether", name: "Tether", symbol: "USDT" },
  { id: "usd-coin", name: "USDC", symbol: "USDC" },
  { id: "litecoin", name: "Litecoin", symbol: "LTC" },
  { id: "avalanche-2", name: "Avalanche", symbol: "AVAX" },
] as const;

const fiatAssets = [
  { id: "usd", symbol: "USD", name: "US Dollar" },
  { id: "eur", symbol: "EUR", name: "Euro" },
] as const;

export const assets = [...cryptoAssets, ...fiatAssets];
export const marketAssets = cryptoAssets.slice(0, 8);

export type CryptoId = (typeof cryptoAssets)[number]["id"];
export type FiatId = (typeof fiatAssets)[number]["id"];
export type AssetId = CryptoId | FiatId;
export type Asset = (typeof assets)[number];

export const assetById = Object.fromEntries(assets.map((asset) => [asset.id, asset])) as Record<AssetId, Asset>;

export function isFiat(id: AssetId): id is FiatId {
  return id === "usd" || id === "eur";
}
