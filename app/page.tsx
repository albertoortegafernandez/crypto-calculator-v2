import { ArrowUpRight } from "lucide-react";
import { CryptoCalculator } from "@/components/crypto-calculator";

export default function Home() {
  return (
    <>
      <CryptoCalculator />
      <footer className="shell footer">
        <a href="https://www.aortegaweb.com">Alberto Ortega<ArrowUpRight size={14} aria-hidden="true" /></a>
      </footer>
    </>
  );
}
