import { ChevronDown, Search, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { assets, assetById, isFiat, type Asset, type AssetId } from "@/lib/assets";
import type { Copy } from "@/lib/messages";

export function AssetIcon({ asset }: { asset: Asset }) {
  if (isFiat(asset.id)) return <span className="asset-icon fiat-icon" aria-hidden="true">{asset.id === "usd" ? "$" : "€"}</span>;

  // These bundled PNGs have exact display dimensions and need no runtime optimization.
  /* eslint-disable @next/next/no-img-element */
  return <img className="asset-icon" src={`/assets/${asset.symbol.toLowerCase()}.png`} alt="" width={32} height={32} />;
  /* eslint-enable @next/next/no-img-element */
}

function assetName(asset: Asset, copy: Copy): string {
  return isFiat(asset.id) ? copy[asset.id] : asset.name;
}

export function AssetPicker({ value, label, copy, onChange }: {
  value: AssetId;
  label: string;
  copy: Copy;
  onChange: (id: AssetId) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const options = useRef<HTMLUListElement>(null);
  const active = assetById[value];
  const isOpen = query !== null;
  const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase(copy.locale);
  const filter = normalize(query?.trim() ?? "");
  const matches = isOpen ? assets.filter((asset) =>
    [assetName(asset, copy), asset.symbol].some((text) => normalize(text).includes(filter)),
  ) : [];
  const exactSymbol = matches.find((asset) => normalize(asset.symbol) === filter);
  const optionsByRelevance = exactSymbol ? [exactSymbol, ...matches.filter((asset) => asset !== exactSymbol)] : matches;

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (isOpen && modal && !modal.open) {
      modal.showModal();
      search.current?.focus();
    } else if (!isOpen && modal?.open) {
      modal.close();
      trigger.current?.focus();
    }
  }, [isOpen]);

  function navigate(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = Array.from(options.current?.querySelectorAll("button") ?? []);
    const index = buttons.findIndex((button) => button === document.activeElement);
    if (index < 0 && event.target !== search.current) return;
    const next = index + (event.key === "ArrowDown" ? 1 : -1);
    if (!buttons.length || next < -1 || next >= buttons.length) return;
    event.preventDefault();
    (next < 0 ? search.current : buttons[next])?.focus();
  }

  return (
    <>
      <button className="asset-trigger" type="button" ref={trigger}
        aria-haspopup="dialog" aria-controls={id}
        onClick={() => setQuery("")}>
        <span className="sr-only">{label}: </span>
        <AssetIcon asset={active} />
        <span className="asset-trigger-text">
          <strong>{active.symbol}{" "}</strong>
          <span>{assetName(active, copy)}</span>
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <dialog id={id} className="asset-dialog" ref={dialog} aria-labelledby={isOpen ? `${id}-title` : undefined}
        onCancel={(event) => {
          event.preventDefault();
          setQuery(null);
        }} onKeyDown={navigate}>
        {isOpen && <div className="dialog-content">
          <div className="dialog-heading">
            <h2 id={`${id}-title`}>{label}</h2>
            <button type="button" className="icon-button" aria-label={copy.close} onClick={() => setQuery(null)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <label className="asset-search">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">{copy.search}</span>
            <input ref={search} type="search" value={query} placeholder={copy.search}
              onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="sr-only" role="status">{matches.length === 0 ? copy.noResults : ""}</div>
          {matches.length === 0 && <p className="no-results">{copy.noResults}</p>}
          <ul className="asset-options" ref={options}>
            {optionsByRelevance.map((asset) => (
              <li key={asset.id}>
                <button type="button" className="asset-option" aria-pressed={asset.id === value}
                  onClick={() => {
                    onChange(asset.id);
                    setQuery(null);
                  }}>
                  <AssetIcon asset={asset} />
                  <span>{assetName(asset, copy)}</span>
                  <strong>{asset.symbol}</strong>
                </button>
              </li>
            ))}
          </ul>
        </div>}
      </dialog>
    </>
  );
}
