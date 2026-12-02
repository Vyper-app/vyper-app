import { useEffect, useRef, useState } from 'react';
import { MagnifyingGlass, Wallet, X } from '@phosphor-icons/react';
import type { ParityAssetSummary } from '@shared/types';
import { searchAssets } from '../lib/api';
import { fmtPct, fmtPrice, fmtPriceCheck, shortAddr } from '../lib/format';
import { TokenAvatar } from './BrandMarks';

interface CommandPaletteModalProps {
  open: boolean;
  rwaMarkets: ParityAssetSummary[];
  cryptoMarkets: ParityAssetSummary[];
  onClose: () => void;
  onSelectAsset: (assetId: string, mint: string) => void;
  onSelectWallet: (address: string) => void;
}

const SOLANA_ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,48}$/;

export function CommandPaletteModal({
  open,
  rwaMarkets,
  cryptoMarkets,
  onClose,
  onSelectAsset,
  onSelectWallet,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<ParityAssetSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setRemoteResults([]);
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2 || SOLANA_ADDR_RE.test(trimmed)) {
      setRemoteResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      searchAssets(trimmed)
        .then((items) => {
          if (!cancelled) setRemoteResults(items);
        })
        .catch(() => {
          if (!cancelled) setRemoteResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const trimmed = query.trim();
  const isSolanaWallet = SOLANA_ADDR_RE.test(trimmed);

  const localAll = [...rwaMarkets, ...cryptoMarkets];
  const localMatches = trimmed
    ? localAll.filter(
        (m) =>
          m.symbol.toLowerCase().includes(trimmed.toLowerCase()) ||
          m.name.toLowerCase().includes(trimmed.toLowerCase()) ||
          m.bestIssuer.mint.toLowerCase() === trimmed.toLowerCase(),
      )
    : localAll.slice(0, 10);

  const seenMints = new Set(localMatches.map((m) => m.bestIssuer.mint));
  const combined = [
    ...localMatches,
    ...remoteResults.filter((m) => !seenMints.has(m.bestIssuer.mint)),
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl shade-modal overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 h-14 flex items-center gap-2.5 bg-[#121721]">
          <MagnifyingGlass size={17} className="text-[#3B82F6] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stocks, ETFs, gold, tokens or Solana wallet"
            className="flex-1 bg-transparent text-[13px] text-[#F4F6FA] placeholder:text-[#636E80] focus:outline-none"
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="w-8 h-8 rounded-xl shade-pill flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-2 no-scrollbar">
          {isSolanaWallet && (
            <button
              type="button"
              onClick={() => {
                onSelectWallet(trimmed);
                onClose();
              }}
              className="w-full px-3 py-2.5 rounded-2xl shade-row-active flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl status-pill-blue flex items-center justify-center shrink-0">
                  <Wallet size={16} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F4F6FA]">
                    Inspect Solana Wallet
                  </div>
                  <div className="text-[11px] font-mono-num text-[#98A2B3] truncate">
                    {shortAddr(trimmed)}
                  </div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold status-pill-blue shrink-0">
                Load Portfolio
              </span>
            </button>
          )}

          <div className="flex items-center justify-between px-1 pt-0.5">
            <span className="text-[11px] font-medium text-[#636E80]">
              {trimmed ? 'Matching Markets' : 'Popular Markets'}
            </span>
            {searching && <span className="text-[11px] text-[#3B82F6]">Searching...</span>}
          </div>

          {combined.length > 0 ? (
            <div className="space-y-1.5">
              {combined.map((item) => {
                const spot = item.bestIssuer.priceUsd;
                const priceCheck = fmtPriceCheck(item.spreadBps, 50, 'buy');
                const categoryLabel =
                  item.assetType === 'stock'
                    ? 'Tokenized Stock'
                    : item.assetType === 'etf'
                      ? 'ETF'
                      : item.assetType === 'commodity'
                        ? 'Gold'
                        : 'Solana Token';
                return (
                  <button
                    key={`${item.id}_${item.bestIssuer.mint}`}
                    type="button"
                    onClick={() => {
                      onSelectAsset(item.id, item.bestIssuer.mint);
                      onClose();
                    }}
                    className="w-full px-3 py-2.5 rounded-2xl shade-row flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TokenAvatar src={item.logoUrl} symbol={item.symbol} size={28} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-[#F4F6FA]">
                            {item.displaySymbol}
                          </span>
                          <span className="text-[11px] text-[#636E80] truncate">{item.name}</span>
                        </div>
                        <div className="text-[11px] text-[#636E80] truncate">
                          {categoryLabel}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[12px] font-mono-num font-semibold text-[#F4F6FA]">
                        {spot > 0 ? fmtPrice(spot) : 'Live'}
                      </div>
                      {item.kind === 'rwa' ? (
                        <div
                          className={`text-[10px] font-medium ${
                            priceCheck.healthy ? 'text-[#22C55E]' : 'text-[#F87171]'
                          }`}
                        >
                          {priceCheck.label}
                        </div>
                      ) : (
                        <div
                          className={`text-[10px] font-mono-num ${
                            item.priceChange24hPct >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'
                          }`}
                        >
                          {fmtPct(item.priceChange24hPct)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-[12px] text-[#636E80]">
              {searching ? 'Searching markets...' : 'No matching tokens found'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
