"use client";

import { Activity, ArrowDown, ArrowLeftRight, Calculator, Check, Clock3, Copy as CopyIcon, Info, Moon, Sun } from "lucide-react";
import { ThemeProvider, useTheme } from "next-themes";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useMarket } from "@/hooks/use-market";
import { assetById, isFiat, type AssetId } from "@/lib/assets";
import { convertAmount, exchangeRate, formatValue, parseAmount } from "@/lib/conversion";
import { isStale, type Snapshot } from "@/lib/market";
import { messages, type Copy, type Language } from "@/lib/messages";
import { AssetPicker } from "./asset-picker";
import { MarketOverview } from "./market-overview";

const languageKey = "crypto-calculator-language";

function readSavedLanguage(): Language {
  try {
    return localStorage.getItem(languageKey) === "es" ? "es" : "en";
  } catch {
    return "en";
  }
}

function subscribeToStorage(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function Header({ language, copy, onLanguage }: { language: Language; copy: Copy; onLanguage: (language: Language) => void }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <header className="topbar">
      <div className="shell topbar-inner">
        <div className="brand">
          <span className="brand-mark"><Activity size={21} strokeWidth={2.25} aria-hidden="true" /></span>
          <span>Crypto Calculator</span>
        </div>
        <div className="preferences">
          <div className="language-control" role="group" aria-label={copy.language}>
            <button type="button" lang="en" aria-label="EN English" aria-pressed={language === "en"}
              onClick={() => onLanguage("en")}>EN</button>
            <button type="button" lang="es" aria-label="ES Español" aria-pressed={language === "es"}
              onClick={() => onLanguage("es")}>ES</button>
          </div>
          <button type="button" className="icon-button theme-toggle" aria-label={copy.theme} title={copy.theme}
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            <Moon className="moon-icon" size={18} aria-hidden="true" />
            <Sun className="sun-icon" size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

function Converter({ copy, snapshot, now, loading }: { copy: Copy; snapshot: Snapshot | null; now: number; loading: boolean }) {
  const [amount, setAmount] = useState("1");
  const [from, setFrom] = useState<AssetId>("bitcoin");
  const [to, setTo] = useState<AssetId>("ethereum");
  const [clipboard, setClipboard] = useState<{ text: string; success: boolean } | null>(null);
  const copyAttempt = useRef(0);

  const parsedAmount = parseAmount(amount);
  const rate = exchangeRate(from, to, snapshot);
  const result = convertAmount(parsedAmount, rate);
  const source = assetById[from];
  const destination = assetById[to];
  const formattedResult = result === null ? null : formatValue(result, copy.locale);
  const resultText = formattedResult === null ? null : `${formattedResult} ${destination.symbol}`;
  const invalidAmount = amount.trim() !== "" && parsedAmount === null;
  const unsupportedPair = from !== to && isFiat(from) && isFiat(to);
  const outdated = from !== to && [from, to].some((id) => {
    const quote = isFiat(id) ? undefined : snapshot?.quotes[id];
    return quote && isStale(quote.updatedAt, now);
  });
  const copied = clipboard?.text === resultText && clipboard.success;

  async function copyResult() {
    if (resultText === null) return;
    const attempt = ++copyAttempt.current;
    try {
      await navigator.clipboard.writeText(resultText);
      if (attempt === copyAttempt.current) setClipboard({ text: resultText, success: true });
    } catch {
      if (attempt === copyAttempt.current) setClipboard({ text: resultText, success: false });
    }
  }

  function resetClipboard() {
    copyAttempt.current++;
    setClipboard(null);
  }

  function changeAsset(setAsset: (id: AssetId) => void, id: AssetId) {
    setAsset(id);
    resetClipboard();
  }

  return (
    <section className="panel converter" aria-labelledby="converter-title">
      <div className="panel-heading">
        <span className="panel-icon"><Calculator size={19} aria-hidden="true" /></span>
        <h2 id="converter-title">{copy.converter}</h2>
      </div>
      <div className="converter-content">
        <div className="field-box">
          <label className="field-label" htmlFor="amount">{copy.from}<span className="sr-only"> · {copy.amount}</span></label>
          <div className="field-row">
            <input id="amount" className="amount-input" type="text" inputMode="decimal" autoComplete="off"
              maxLength={40} value={amount} aria-invalid={invalidAmount}
              aria-describedby={invalidAmount ? "amount-error" : undefined}
              onChange={(event) => {
                setAmount(event.target.value);
                resetClipboard();
              }} />
            <AssetPicker value={from} label={copy.selectFrom} copy={copy} onChange={(id) => changeAsset(setFrom, id)} />
          </div>
        </div>
        {invalidAmount && <p className="amount-error" id="amount-error" role="status">{copy.amountError}</p>}
        <div className="swap-row">
          <button type="button" className="swap-button" aria-label={copy.swap} title={copy.swap} onClick={() => {
            setFrom(to);
            setTo(from);
            resetClipboard();
          }}>
            <ArrowDown size={17} aria-hidden="true" />
            <ArrowDown size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="field-box to-box">
          <span className="field-label" id="estimate-label">{copy.to}<span className="sr-only"> · {copy.result}</span></span>
          <div className="field-row">
            <output className="conversion-value" aria-labelledby="estimate-label" htmlFor="amount">
              {formattedResult ?? "—"}
              {formattedResult !== null && <span className="sr-only"> {destination.symbol}</span>}
            </output>
            <AssetPicker value={to} label={copy.selectTo} copy={copy} onChange={(id) => changeAsset(setTo, id)} />
          </div>
        </div>
        <div className="rate-row">
          <ArrowLeftRight size={17} aria-hidden="true" />
          <div className="rate-detail">
            <span>{copy.rate}</span>
            <strong>{rate === null
              ? (unsupportedPair ? copy.fiatPairUnavailable : loading && !snapshot ? copy.loadingRate : copy.pairUnavailable)
              : `1 ${source.symbol} = ${formatValue(rate, copy.locale)} ${destination.symbol}`}</strong>
          </div>
          <button type="button" className="icon-button copy-button" disabled={resultText === null}
            aria-label={copy.copy} title={copy.copy} onClick={() => void copyResult()}>
            {copied ? <Check size={17} aria-hidden="true" /> : <CopyIcon size={17} aria-hidden="true" />}
          </button>
        </div>
        <div className="converter-note">
          <Info size={15} aria-hidden="true" />
          <p>{copy.disclaimer}</p>
        </div>
        {outdated && rate !== null && (
          <p className="converter-warning" role="status"><Clock3 size={15} aria-hidden="true" />{copy.staleRate}</p>
        )}
        {parsedAmount !== null && rate !== null && result === null && <p className="converter-warning" role="status">{copy.resultRange}</p>}
        <p className={clipboard?.text === resultText && !clipboard.success ? "converter-warning" : "sr-only"} role="status">
          {clipboard?.text === resultText && (clipboard.success ? copy.copied : copy.copyFailed)}
        </p>
      </div>
    </section>
  );
}

function Dashboard({ copy }: { copy: Copy }) {
  const market = useMarket();
  return (
    <div className="dashboard">
      <Converter copy={copy} snapshot={market.snapshot} now={market.now} loading={market.loading} />
      <MarketOverview copy={copy} {...market} />
    </div>
  );
}

function CalculatorApp() {
  const [chosenLanguage, setLanguage] = useState<Language | null>(null);
  const savedLanguage = useSyncExternalStore(subscribeToStorage, readSavedLanguage, (): Language => "en");
  const language = chosenLanguage ?? savedLanguage;
  const copy = messages[language];

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  function changeLanguage(preference: Language) {
    setLanguage(preference);
    try {
      localStorage.setItem(languageKey, preference);
    } catch {
      // Keep the new language for this session.
    }
  }

  return (
    <>
      <a className="skip-link" href="#main-content">{copy.skip}</a>
      <Header language={language} copy={copy} onLanguage={changeLanguage} />
      <main id="main-content" className="shell main-shell" tabIndex={-1}>
        <div className="intro">
          <h1>{copy.title}</h1>
          <p>{copy.introduction}</p>
        </div>
        <Dashboard copy={copy} />
      </main>
    </>
  );
}

export function CryptoCalculator() {
  return <ThemeProvider enableColorScheme storageKey="crypto-calculator-theme"><CalculatorApp /></ThemeProvider>;
}
