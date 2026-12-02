import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Lightning, MagnifyingGlass, Tag, Wallet, X } from '@phosphor-icons/react';
import { parseTradeCommand, type ParsedTradeCommand } from '@shared/tradeCommand';
import type { ParityAssetSummary } from '@shared/types';
import { searchAssets } from '../lib/api';
import { fmtPct, fmtPrice, fmtPriceCheck, fmtUsd, shortAddr } from '../lib/format';
import { TokenAvatar } from './BrandMarks';

export type QuickTradeAction = Extract<ParsedTradeCommand, { type: 'trade' }>;

interface CommandPaletteModalProps {
  open: boolean;
  rwaMarkets: ParityAssetSummary[];
  cryptoMarkets: ParityAssetSummary[];
  solPriceUsd: number;
  onClose: () => void;
  onSelectAsset: (assetId: string, mint: string) => void;
  onQuickTradeCommand: (cmd: QuickTradeAction) => void;
  onSelectWallet: (address: string) => void;
}

const SOLANA_ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,48}$/;

export function CommandPaletteModal({
  open,
  rwaMarkets,
  cryptoMarkets,
  solPriceUsd,
  onClose,
  onSelectAsset,
  onQuickTradeCommand,
  onSelectWallet,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<ParityAssetSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const localAll = useMemo(() => [...rwaMarkets, ...cryptoMarkets], [rwaMarkets, cryptoMarkets]);
  const parsedCommand = useMemo(
    () => parseTradeCommand(query, localAll, solPriceUsd),
    [query, localAll, solPriceUsd],
  );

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
    if (trimmed.length < 2 || SOLANA_ADDR_RE.test(trimmed) || parsedCommand !== null) {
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
  }, [open, query, parsedCommand]);

  if (!open) return null;

  const trimmed = query.trim();
  const isSolanaWallet = SOLANA_ADDR_RE.test(trimmed);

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

  const liveDeals =
    parsedCommand?.type === 'deals'
      ? [...rwaMarkets]
          .filter((m) => m.bestIssuer.priceUsd > 0)
          .sort((a, b) => a.spreadBps - b.spreadBps)
          .slice(0, 5)
      : [];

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
            onKeyDown={(e) => {
              if (e.key === 'Enter' && parsedCommand?.type === 'trade') {
                e.preventDefault();
                onQuickTradeCommand(parsedCommand);
                onClose();
              } else if (e.key === 'Enter' && parsedCommand?.type === 'deals' && liveDeals[0]) {
                e.preventDefault();
                onSelectAsset(liveDeals[0].id, liveDeals[0].bestIssuer.mint);
                onClose();
              } else if (e.key === 'Enter' && isSolanaWallet) {
                e.preventDefault();
                onSelectWallet(trimmed);
                onClose();
              }
            }}
            placeholder="Search tokens, wallets, or try 'buy 1 sol nvda'"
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

        {!trimmed && (
          <div className="px-4 py-1.5 hairline-b bg-[#0E131B] text-[11px] text-[#636E80]">
            Try: <span className="text-[#98A2B3] font-mono-num">&quot;buy 1 sol nvda&quot;</span> ·{' '}
            <span className="text-[#98A2B3] font-mono-num">&quot;sell 2 nvda&quot;</span> ·{' '}
            <span className="text-[#98A2B3] font-mono-num">&quot;deals&quot;</span>
          </div>
        )}

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-2 no-scrollbar">
          {parsedCommand?.type === 'trade' && (
            <button
              type="button"
              onClick={() => {
                onQuickTradeCommand(parsedCommand);
                onClose();
              }}
              className="w-full px-3 py-3 rounded-2xl shade-row-active flex items-center justify-between gap-2 text-left cursor-pointer border border-[#3B82F6]/35"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#3B82F6] text-white flex items-center justify-center shrink-0">
                  <Lightning size={16} weight="fill" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F4F6FA] truncate">
                    {parsedCommand.direction === 'buy'
                      ? `Buy ${parsedCommand.asset.displaySymbol} with ${parsedCommand.inputAmount} ${parsedCommand.inputUnitLabel}`
                      : `Sell ${parsedCommand.inputAmount} ${parsedCommand.inputUnitLabel} of ${parsedCommand.asset.displaySymbol}`}
                    <span className="text-[#98A2B3] font-mono-num font-normal ml-1.5">
                      (~{fmtUsd(parsedCommand.clipUsd)})
                    </span>
                  </div>
                  <div className="text-[11px] text-[#98A2B3] truncate">
                    Instant trade setup in {parsedCommand.payCurrency}
                  </div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#3B82F6] text-white shrink-0 inline-flex items-center gap-1">
                <span>Open</span>
                <ArrowRight size={10} weight="bold" />
              </span>
            </button>
          )}

          {parsedCommand?.type === 'deals' && liveDeals.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 px-1 text-[11px] font-medium text-[#22C55E]">
                <Tag size={12} weight="fill" />
                <span>Live Deals vs Market</span>
              </div>
              {liveDeals.map((deal) => {
                const disc = Math.abs(deal.spreadBps / 100);
                const label =
                  deal.spreadBps < -5
                    ? `${disc >= 1 ? disc.toFixed(1) : disc.toFixed(2)}% below market`
                    : 'Fair Price';
                return (
                  <button
                    key={`cmd_deal_${deal.id}`}
                    type="button"
                    onClick={() => {
                      onSelectAsset(deal.id, deal.bestIssuer.mint);
                      onClose();
                    }}
                    className="w-full px-3 py-2.5 rounded-2xl shade-row flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TokenAvatar src={deal.logoUrl} symbol={deal.displaySymbol} size={28} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-[#F4F6FA]">
                            {deal.displaySymbol}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold status-pill-pass">
                            {label}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#636E80] truncate">{deal.name}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[12px] font-mono-num font-semibold text-[#F4F6FA]">
                        {fmtPrice(deal.bestIssuer.priceUsd)}
                      </div>
                      <div className="text-[10px] text-[#22C55E] font-medium">Buy →</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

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

          {parsedCommand === null && (
            <>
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
