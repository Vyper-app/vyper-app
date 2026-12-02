import { useState } from 'react';
import {
  ArrowRight,
  Compass,
  GridNine,
  SquaresFour,
  Star,
  Table,
  Tag,
  TrendUp,
} from '@phosphor-icons/react';
import type { GuardrailSettings, ParityAssetSummary } from '@shared/types';
import {
  fmtCompactUsd,
  fmtPct,
  fmtPrice,
  fmtPriceCheck,
} from '../lib/format';
import { TokenAvatar } from '../components/BrandMarks';

interface ExploreViewProps {
  rwaMarkets: ParityAssetSummary[];
  cryptoMarkets: ParityAssetSummary[];
  settings: GuardrailSettings;
  watchedIds: string[];
  isWatched: (assetId: string) => boolean;
  onToggleWatch: (assetId: string) => void;
  onSelectAsset: (assetId: string, mint: string) => void;
  onBuyDeal?: (assetId: string, mint: string) => void;
  onOpenSearch: () => void;
}

type CategoryFilter = 'all' | 'watchlist' | 'stock' | 'etf' | 'commodity' | 'crypto';
type SortMode = 'liquidity' | 'volume' | 'change';
type ViewMode = 'grid' | 'compact' | 'table';

function categoryLabel(assetType: ParityAssetSummary['assetType']): string {
  if (assetType === 'stock') return 'Stock';
  if (assetType === 'etf') return 'ETF';
  if (assetType === 'commodity') return 'Gold';
  return 'Crypto';
}

export function ExploreView({
  rwaMarkets,
  cryptoMarkets,
  settings,
  watchedIds,
  isWatched,
  onToggleWatch,
  onSelectAsset,
  onBuyDeal,
  onOpenSearch,
}: ExploreViewProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [sortBy, setSortBy] = useState<SortMode>('liquidity');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const allMarkets = [...rwaMarkets, ...cryptoMarkets];
  const filtered = allMarkets
    .filter((item) => {
      if (category === 'watchlist') return isWatched(item.id);
      if (category === 'all') return true;
      return item.assetType === category;
    })
    .sort((a, b) => {
      if (sortBy === 'volume') {
        return b.totalSolanaVolume24hUsd - a.totalSolanaVolume24hUsd;
      }
      if (sortBy === 'change') {
        return b.priceChange24hPct - a.priceChange24hPct;
      }
      return b.totalSolanaLiquidityUsd - a.totalSolanaLiquidityUsd;
    });

  const totalLiquidity = allMarkets.reduce((sum, m) => sum + m.totalSolanaLiquidityUsd, 0);
  const totalVolume24h = allMarkets.reduce((sum, m) => sum + m.totalSolanaVolume24hUsd, 0);

  const belowMarketDeals = rwaMarkets
    .filter((m) => m.spreadBps < -5 && m.bestIssuer.priceUsd > 0)
    .sort((a, b) => a.spreadBps - b.spreadBps)
    .slice(0, 3);
  const hasBelowMarketDeals = belowMarketDeals.length > 0;
  const fallbackDeals = rwaMarkets
    .filter((m) => m.bestIssuer.priceUsd > 0 && m.spreadBps <= 20)
    .sort((a, b) => a.spreadBps - b.spreadBps)
    .slice(0, 3);
  const topDeals = hasBelowMarketDeals
    ? belowMarketDeals
    : fallbackDeals.length > 0
      ? fallbackDeals
      : [...rwaMarkets].sort((a, b) => a.spreadBps - b.spreadBps).slice(0, 3);

  return (
    <div className="flex flex-col">
      {/* Band 1: Clean Markets Header */}
      <div className="px-4 sm:px-6 py-4 hairline-b bg-[#0B0E14] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <Compass size={18} weight="duotone" className="text-[#3B82F6]" />
            <h1 className="text-[18px] sm:text-[20px] font-bold tracking-tight text-[#F4F6FA]">
              Markets
            </h1>
          </div>
          <p className="text-[12px] text-[#98A2B3] mt-0.5">
            Buy and sell tokenized stocks, ETFs, gold, and Solana tokens with automatic price protection
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="h-8 px-3 rounded-lg bg-[#141923] hover:bg-[#1B2230] border border-white/[0.06] text-[12px] font-medium text-[#D0D7E2] hover:text-[#F4F6FA] transition-colors cursor-pointer"
        >
          Quick Find ⌘K
        </button>
      </div>

      {/* Band 2: Clean 3-Column Overview Strip */}
      <div className="grid grid-cols-3 hairline-b bg-[#0A0D13] shrink-0">
        <div className="px-4 sm:px-6 py-3 hairline-r">
          <div className="text-[11px] text-[#636E80]">Markets</div>
          <div className="text-[15px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {allMarkets.length} live
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 hairline-r">
          <div className="text-[11px] text-[#636E80]">Total Liquidity</div>
          <div className="text-[15px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {totalLiquidity > 0 ? fmtCompactUsd(totalLiquidity) : 'Syncing'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3">
          <div className="text-[11px] text-[#636E80]">24h Volume</div>
          <div className="text-[15px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {totalVolume24h > 0 ? fmtCompactUsd(totalVolume24h) : 'Syncing'}
          </div>
        </div>
      </div>

      {/* Band 2.5: Live Top Deals Strip */}
      {topDeals.length > 0 && (
        <div className="px-4 sm:px-6 py-3 hairline-b bg-[#0B0F16] space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md status-pill-pass flex items-center justify-center shrink-0">
                <Tag size={12} weight="fill" />
              </span>
              <span className="text-[12px] font-bold text-[#F4F6FA]">
                {hasBelowMarketDeals ? 'Top Deals' : 'Best Live Prices'}
              </span>
              <span className="text-[11px] text-[#98A2B3] hidden sm:inline">
                {hasBelowMarketDeals
                  ? 'Tokenized stocks & gold currently below live market price'
                  : 'Tightest live Solana prices vs US markets'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {topDeals.map((deal) => {
              const discPct = Math.abs(deal.spreadBps / 100);
              const badgeText =
                deal.spreadBps < -5
                  ? `${discPct >= 1 ? discPct.toFixed(1) : discPct.toFixed(2)}% below market`
                  : 'Fair Price';
              return (
                <button
                  key={`deal_${deal.id}`}
                  type="button"
                  onClick={() =>
                    (onBuyDeal ?? onSelectAsset)(deal.id, deal.bestIssuer.mint)
                  }
                  className="surface-tile rounded-xl px-3 py-2.5 text-left cursor-pointer flex items-center justify-between gap-2 group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <TokenAvatar src={deal.logoUrl} symbol={deal.displaySymbol} size={26} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-bold text-[#F4F6FA]">
                          {deal.displaySymbol}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold status-pill-pass whitespace-nowrap">
                          {badgeText}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-num text-[#98A2B3] truncate mt-0.5">
                        {fmtPrice(deal.bestIssuer.priceUsd)}
                        {deal.referencePriceUsd > 0 && (
                          <span className="text-[#636E80] ml-1.5">
                            vs {fmtPrice(deal.referencePriceUsd)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#22C55E] shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <span>Buy</span>
                    <ArrowRight size={11} weight="bold" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Band 3: Sticky Category Tabs + Sort & View Controls */}
      <div className="px-4 sm:px-6 py-2 sm:py-0 hairline-b bg-[#090B0E]/95 backdrop-blur-md sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'watchlist', label: 'Watchlist' },
              { id: 'stock', label: 'Stocks' },
              { id: 'etf', label: 'ETFs' },
              { id: 'commodity', label: 'Gold' },
              { id: 'crypto', label: 'Crypto' },
            ] as const
          ).map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`relative h-10 text-[12px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active ? 'text-[#F4F6FA]' : 'text-[#98A2B3] hover:text-[#F4F6FA]'
                }`}
              >
                {tab.id === 'watchlist' && (
                  <Star
                    size={12}
                    weight={watchedIds.length > 0 ? 'fill' : 'regular'}
                    className={active || watchedIds.length > 0 ? 'text-[#3B82F6]' : 'text-[#636E80]'}
                  />
                )}
                <span>{tab.label}</span>
                {tab.id === 'watchlist' && watchedIds.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono-num bg-[#161C26] text-[#98A2B3]">
                    {watchedIds.length}
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 inset-x-0 h-[2px] bg-[#3B82F6] rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 bg-[#0E131B] p-0.5 rounded-lg border border-white/[0.05] shrink-0">
            {(
              [
                { id: 'liquidity', label: 'Liquidity' },
                { id: 'volume', label: 'Volume' },
                { id: 'change', label: '24h Move' },
              ] as const
            ).map((mode) => {
              const active = sortBy === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSortBy(mode.id)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1A212E] text-[#F4F6FA]'
                      : 'text-[#636E80] hover:text-[#D0D7E2]'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Explore view options"
            className="flex items-center gap-0.5 bg-[#0E131B] p-0.5 rounded-lg border border-white/[0.05] shrink-0"
          >
            {(
              [
                { id: 'grid', label: 'Grid view', icon: SquaresFour },
                { id: 'compact', label: 'Compact grid view', icon: GridNine },
                { id: 'table', label: 'Table view', icon: Table },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              const active = viewMode === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  title={v.label}
                  aria-label={v.label}
                  aria-pressed={active}
                  onClick={() => setViewMode(v.id)}
                  className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-[#171D27]'
                  }`}
                >
                  <Icon size={14} weight={active ? 'fill' : 'duotone'} />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Band 4: Content */}
      {allMarkets.length === 0 ? (
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="surface-tile rounded-xl p-4 h-32 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center space-y-2 hairline-b">
          <Star size={24} className="mx-auto text-[#636E80]" />
          <div className="text-[13px] font-semibold text-[#F4F6FA]">
            {category === 'watchlist' ? 'Your watchlist is empty' : 'No markets match this filter'}
          </div>
          <p className="text-[12px] text-[#636E80]">
            {category === 'watchlist'
              ? 'Click the star icon on any stock or token to pin it here.'
              : 'Try switching back to All markets.'}
          </p>
        </div>
      ) : viewMode === 'compact' ? (
        <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5">
          {filtered.map((item) => {
            const isRwa = item.kind === 'rwa';
            const check = fmtPriceCheck(item.spreadBps, settings.maxSpreadBps, 'buy');
            const watched = isWatched(item.id);
            return (
              <div
                key={`${item.id}_${item.bestIssuer.mint}`}
                role="button"
                tabIndex={0}
                onClick={() => onSelectAsset(item.id, item.bestIssuer.mint)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectAsset(item.id, item.bestIssuer.mint);
                  }
                }}
                className="surface-tile rounded-xl p-3 text-left cursor-pointer flex flex-col gap-2.5 group"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <TokenAvatar src={item.logoUrl} symbol={item.displaySymbol} size={26} />
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[#F4F6FA] truncate">
                        {item.displaySymbol}
                      </div>
                      <div className="text-[10px] text-[#636E80] truncate">{item.name}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={watched ? `Remove ${item.displaySymbol} from watchlist` : `Star ${item.displaySymbol}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWatch(item.id);
                    }}
                    className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      watched
                        ? 'text-[#3B82F6] bg-[#3B82F6]/12'
                        : 'text-[#636E80] hover:text-[#F4F6FA] hover:bg-white/[0.04]'
                    }`}
                  >
                    <Star size={12} weight={watched ? 'fill' : 'regular'} />
                  </button>
                </div>

                <div className="flex items-baseline justify-between gap-1.5">
                  <span className="text-[13px] font-semibold font-mono-num text-[#F4F6FA]">
                    {fmtPrice(item.bestIssuer.priceUsd)}
                  </span>
                  <span
                    className={`text-[10px] font-mono-num font-semibold shrink-0 ${
                      item.priceChange24hPct >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'
                    }`}
                  >
                    {fmtPct(item.priceChange24hPct)}
                  </span>
                </div>

                <div className="pt-2 hairline-t flex items-center justify-between text-[10px] text-[#98A2B3]">
                  {isRwa ? (
                    <span className={check.healthy ? 'text-[#22C55E] font-medium' : 'text-[#F87171] font-medium'}>
                      {check.label}
                    </span>
                  ) : (
                    <span className="font-mono-num">
                      Liq {fmtCompactUsd(item.totalSolanaLiquidityUsd)}
                    </span>
                  )}
                  <span className="text-[#3B82F6] font-medium group-hover:translate-x-0.5 transition-transform">
                    Trade
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="hairline-b text-[11px] font-medium text-[#636E80] bg-[#0B0E14]/75">
                <th className="py-2.5 pl-4 pr-2 w-8" />
                <th className="py-2.5 pr-4">Token</th>
                <th className="py-2.5 px-3 text-right">Price</th>
                <th className="py-2.5 px-3 text-right">24h</th>
                <th className="py-2.5 px-3 text-right">Status</th>
                <th className="py-2.5 px-3 text-right">Liquidity</th>
                <th className="py-2.5 px-4 sm:px-6 text-right">24h Volume</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const isRwa = item.kind === 'rwa';
                const check = fmtPriceCheck(item.spreadBps, settings.maxSpreadBps, 'buy');
                const watched = isWatched(item.id);
                return (
                  <tr
                    key={`${item.id}_${item.bestIssuer.mint}`}
                    onClick={() => onSelectAsset(item.id, item.bestIssuer.mint)}
                    className="hairline-b flat-row cursor-pointer text-[12px]"
                  >
                    <td className="py-2.5 pl-4 pr-2">
                      <button
                        type="button"
                        aria-label={watched ? `Remove ${item.displaySymbol} from watchlist` : `Star ${item.displaySymbol}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleWatch(item.id);
                        }}
                        className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                          watched
                            ? 'text-[#3B82F6]'
                            : 'text-[#636E80] hover:text-[#F4F6FA]'
                        }`}
                      >
                        <Star size={13} weight={watched ? 'fill' : 'regular'} />
                      </button>
                    </td>

                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TokenAvatar src={item.logoUrl} symbol={item.displaySymbol} size={28} />
                        <div className="min-w-0">
                          <div className="font-bold text-[#F4F6FA] truncate">
                            {item.displaySymbol}
                          </div>
                          <div className="text-[11px] text-[#636E80] truncate max-w-[160px]">
                            {item.name}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-[#F4F6FA]">
                      {fmtPrice(item.bestIssuer.priceUsd)}
                    </td>

                    <td
                      className={`py-2.5 px-3 text-right font-mono-num ${
                        item.priceChange24hPct >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'
                      }`}
                    >
                      {fmtPct(item.priceChange24hPct)}
                    </td>

                    <td className="py-2.5 px-3 text-right">
                      {isRwa ? (
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            check.healthy ? 'status-pill-pass' : 'status-pill-danger'
                          }`}
                        >
                          {check.label}
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-medium status-pill-blue">
                          Live
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono-num text-[#F4F6FA]">
                      {fmtCompactUsd(item.totalSolanaLiquidityUsd)}
                    </td>

                    <td className="py-2.5 px-4 sm:px-6 text-right font-mono-num text-[#98A2B3]">
                      {fmtCompactUsd(item.totalSolanaVolume24hUsd)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-3">
          {filtered.map((item) => {
            const isRwa = item.kind === 'rwa';
            const check = fmtPriceCheck(item.spreadBps, settings.maxSpreadBps, 'buy');
            const watched = isWatched(item.id);

            return (
              <div
                key={`${item.id}_${item.bestIssuer.mint}`}
                role="button"
                tabIndex={0}
                onClick={() => onSelectAsset(item.id, item.bestIssuer.mint)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectAsset(item.id, item.bestIssuer.mint);
                  }
                }}
                className="surface-tile rounded-xl p-4 text-left cursor-pointer flex flex-col gap-3 group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TokenAvatar src={item.logoUrl} symbol={item.displaySymbol} size={34} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[14px] font-bold text-[#F4F6FA]">
                          {item.displaySymbol}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] status-pill-neutral">
                          {categoryLabel(item.assetType)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#636E80] truncate">{item.name}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isRwa ? (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          check.healthy ? 'status-pill-pass' : 'status-pill-danger'
                        }`}
                      >
                        {check.label}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium status-pill-blue">
                        Live
                      </span>
                    )}

                    <button
                      type="button"
                      aria-label={watched ? `Remove ${item.displaySymbol} from watchlist` : `Star ${item.displaySymbol}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWatch(item.id);
                      }}
                      className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                        watched
                          ? 'text-[#3B82F6] bg-[#3B82F6]/12'
                          : 'text-[#636E80] hover:text-[#F4F6FA] hover:bg-white/[0.04]'
                      }`}
                    >
                      <Star size={13} weight={watched ? 'fill' : 'regular'} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 pt-2.5 pb-0.5 hairline-t divide-x divide-white/[0.06]">
                  <div className="pr-2">
                    <div className="text-[10px] text-[#636E80]">Price</div>
                    <div className="text-[13px] font-semibold font-mono-num text-[#F4F6FA] mt-0.5">
                      {fmtPrice(item.bestIssuer.priceUsd)}
                    </div>
                  </div>

                  <div className="px-2.5">
                    <div className="text-[10px] text-[#636E80]">24h Change</div>
                    <div
                      className={`text-[13px] font-semibold font-mono-num mt-0.5 ${
                        item.priceChange24hPct >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'
                      }`}
                    >
                      {fmtPct(item.priceChange24hPct)}
                    </div>
                  </div>

                  <div className="pl-2.5 text-right">
                    <div className="text-[10px] text-[#636E80]">Liquidity</div>
                    <div className="text-[13px] font-semibold font-mono-num text-[#F4F6FA] mt-0.5">
                      {fmtCompactUsd(item.totalSolanaLiquidityUsd)}
                    </div>
                  </div>
                </div>

                <div className="pt-2 hairline-t flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#98A2B3] font-mono-num truncate">
                    Vol {fmtCompactUsd(item.totalSolanaVolume24hUsd)}
                  </span>

                  <span className="inline-flex items-center gap-1 text-[#3B82F6] font-medium shrink-0 group-hover:translate-x-0.5 transition-transform">
                    {isRwa ? (
                      <>
                        <span>Trade</span>
                        <ArrowRight size={12} weight="bold" />
                      </>
                    ) : (
                      <>
                        <TrendUp size={12} weight="bold" />
                        <span>Trade</span>
                      </>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
