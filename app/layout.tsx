import type { Metadata, Viewport } from "next";
import "./globals.css";

const site = new URL("https://v0-crypto-calculator.vercel.app");
const description = "Convert cryptocurrencies, US dollars and euros with CoinLore reference prices. Compare prices and 24-hour market changes.";

export const metadata: Metadata = {
  metadataBase: site,
  title: "Crypto Calculator | Crypto & Fiat Converter",
  description,
  applicationName: "Crypto Calculator",
  authors: [{ name: "Alberto Ortega", url: "https://www.aortegaweb.com" }],
  alternates: { canonical: "/" },
  openGraph: {
    title: "Crypto Calculator",
    description,
    url: site,
    type: "website",
  },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f7f5" },
    { media: "(prefers-color-scheme: dark)", color: "#141b24" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
