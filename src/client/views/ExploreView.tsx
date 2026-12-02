import { useState } from 'react';
import {
  ArrowRight,
  Compass,
  GridNine,
  Pulse,
  ShieldCheck,
  SquaresFour,
  Table,
  TrendUp,
} from '@phosphor-icons/react';
import type { GuardrailSettings, ParityAssetSummary } from '@shared/types';
import {
  fmtBps,
  fmtCompactUsd,
  fmtPct,
  fmtPrice,
  isSpreadHealthy,
} from '../lib/format';
import { DexAvatar, TokenAvatar } from '../components/BrandMarks';

interface ExploreViewProps {
  rwaMarkets: ParityAssetSummary[];
  cryptoMarkets: ParityAssetSummary[];
  settings: GuardrailSettings;
  onSelectAsset: (assetId: string, mint: string) => void;
  onOpenSearch: () => void;
}

type CategoryFilter = 'all' | 'stock' | 'etf' | 'commodity' | 'crypto';
type SortMode = 'liquidity' | 'parity' | 'volume';
type ViewMode = 'grid' | 'compact' | 'table';

export function ExploreView({
  rwaMarkets,
  cryptoMarkets,
  settings,
  onSelectAsset,
  onOpenSearch,
}: ExploreViewProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [sortBy, setSortBy] = useState<SortMode>('liquidity');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const allMarkets = [...rwaMarkets, ...cryptoMarkets];
  const filtered = allMarkets
    .filter((item) => {
      if (category === 'all') return true;
      return item.assetType === category;
    })
    .sort((a, b) => {
      if (sortBy === 'parity') {
        return Math.abs(a.spreadBps) - Math.abs(b.spreadBps);
      }
      if (sortBy === 'volume') {
        return b.totalSolanaVolume24hUsd - a.totalSolanaVolume24hUsd;
      }
      return b.totalSolanaLiquidityUsd - a.totalSolanaLiquidityUsd;
    });

  const totalRwaLiquidity = rwaMarkets.reduce((sum, m) => sum + m.totalSolanaLiquidityUsd, 0);
  const healthiestRwa =
    rwaMarkets.length > 0
      ? [...rwaMarkets].sort((a, b) => a.spreadBps - b.spreadBps)[0]
      : null;

  return (
    <div className="flex flex-col">
      {/* Band 1: Flush Screener Header */}
      <div className="px-4 sm:px-6 py-4 hairline-b bg-[#0B0E14] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <Compass size={18} weight="duotone" className="text-[#3B82F6]" />
            <h1 className="text-[18px] sm:text-[20px] font-bold tracking-tight text-[#F4F6FA]">
              Solana Parity Screener
            </h1>
          </div>
          <p className="text-[12px] text-[#98A2B3] mt-0.5">
            Tokenized stocks, ETFs, gold and Solana DEX markets checked against live oracle parity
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

      {/* Band 2: Flush 4-Column Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 hairline-b bg-[#0A0D13] shrink-0">
        <div className="px-4 sm:px-6 py-3 hairline-r border-b lg:border-b-0 border-white/[0.065]">
          <div className="text-[11px] text-[#636E80]">Solana RWA Depth</div>
          <div className="text-[15px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {totalRwaLiquidity > 0 ? fmtCompactUsd(totalRwaLiquidity) : 'Syncing'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 lg:border-r border-b lg:border-b-0 border-white/[0.065]">
          <div className="text-[11px] text-[#636E80]">Tracked Markets</div>
          <div className="text-[15px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {allMarkets.length} live
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 hairline-r">
          <div className="text-[11px] text-[#636E80]">Tightest Discount</div>
          <div className="text-[14px] sm:text-[15px] font-bold font-mono-num text-[#22C55E] mt-0.5 whitespace-nowrap">
            {healthiestRwa
              ? `${healthiestRwa.displaySymbol} ${fmtBps(healthiestRwa.spreadBps)}`
              : 'Scanning'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3">
          <div className="text-[11px] text-[#636E80]">Spread Cap Active</div>
          <div className="text-[14px] sm:text-[15px] font-bold font-mono-num text-[#3B82F6] mt-0.5 whitespace-nowrap">
            {settings.maxSpreadBps} bps max
          </div>
        </div>
      </div>

      {/* Band 3: Sticky Underline Category Tabs + Sort & View Controls */}
      <div className="px-4 sm:px-6 py-2 sm:py-0 hairline-b bg-[#090B0E]/95 backdrop-blur-md sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              { id: 'all', label: 'All' },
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
                className={`relative h-10 text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'text-[#F4F6FA]' : 'text-[#98A2B3] hover:text-[#F4F6FA]'
                }`}
              >
                <span>{tab.label}</span>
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
                { id: 'liquidity', label: 'Depth' },
                { id: 'parity', label: 'Best Parity' },
                { id: 'volume', label: 'Volume' },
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

      {/* Band 4: Flush Table or Flat Surface Tiles */}
      {filtered.length === 0 ? (
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="surface-tile rounded-xl p-4 h-32 animate-pulse" />
          ))}
        </div>
      ) : viewMode === 'compact' ? (
        <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5">
          {filtered.map((item) => {
            const isRwa = item.kind === 'rwa';
            const healthy =
              !isRwa || isSpreadHealthy(item.spreadBps, settings.maxSpreadBps, 'buy');
            return (
              <button
                key={`${item.id}_${item.bestIssuer.mint}`}
                type="button"
                onClick={() => onSelectAsset(item.id, item.bestIssuer.mint)}
                className="surface-tile rounded-xl p-3 text-left cursor-pointer flex flex-col gap-2.5 group"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <TokenAvatar src={item.logoUrl} symbol={item.displaySymbol} size={26} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[#F4F6FA] truncate">
                      {item.displaySymbol}
                    </div>
                    <div className="text-[10px] text-[#636E80] truncate">{item.name}</div>
                  </div>
                </div>

                <div className="flex items-baseline justify-between gap-1.5">
                  <span className="text-[13px] font-semibold font-mono-num text-[#F4F6FA]">
                    {fmtPrice(item.bestIssuer.priceUsd)}
                  </span>
                  {isRwa ? (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num font-semibold shrink-0 ${
                        healthy ? 'status-pill-pass' : 'status-pill-danger'
                      }`}
                    >
                      {fmtBps(item.spreadBps)}
                    </span>
                  ) : (
                    <span
                      className={`text-[10px] font-mono-num font-semibold shrink-0 ${
                        item.priceChange24hPct >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'
                      }`}
                    >
                      {fmtPct(item.priceChange24hPct)}
                    </span>
                  )}
                </div>

                <div className="pt-2 hairline-t flex items-center justify-between text-[10px] text-[#98A2B3]">
                  <span className="font-mono-num">
                    Depth {fmtCompactUsd(item.totalSolanaLiquidityUsd)}
                  </span>
                  <span className="text-[#3B82F6] font-medium group-hover:translate-x-0.5 transition-transform">
                    Open
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left border-collapse min-w-[660px]">
            <thead>
              <tr className="hairline-b text-[11px] font-medium text-[#636E80] bg-[#0B0E14]/75">
                <th className="py-2.5 px-4 sm:px-6">Token</th>
                <th className="py-2.5 px-3 text-right">Solana Spot</th>
                <th className="py-2.5 px-3 text-right">Oracle / 24h</th>
                <th className="py-2.5 px-3 text-right">Parity Spread</th>
                <th className="py-2.5 px-3 text-right">Pool Depth</th>
                <th className="py-2.5 px-3 text-right">24h Volume</th>
                <th className="py-2.5 px-4 sm:px-6 text-right">Best Route</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const isRwa = item.kind === 'rwa';
                const healthy =
                  !isRwa || isSpreadHealthy(item.spreadBps, settings.maxSpreadBps, 'buy');
                return (
                  <tr
                    key={`${item.id}_${item.bestIssuer.mint}`}
                    onClick={() => onSelectAsset(item.id, item.bestIssuer.mint)}
                    className="hairline-b flat-row cursor-pointer text-[12px]"
                  >
                    <td className="py-2.5 px-4 sm:px-6">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TokenAvatar src={item.logoUrl} symbol={item.displaySymbol} size={28} />
                        <div className="min-w-0">
                          <div className="font-bold text-[#F4F6FA] truncate">
                            {item.displaySymbol}
                          </div>
                          <div className="text-[11px] text-[#636E80] truncate max-w-[140px]">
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
                        isRwa
                          ? 'text-[#D0D7E2]'
                          : item.priceChange24hPct >= 0
                            ? 'text-[#22C55E]'
                            : 'text-[#F87171]'
                      }`}
                    >
                      {isRwa
                        ? fmtPrice(item.referencePriceUsd)
                        : fmtPct(item.priceChange24hPct)}
                    </td>

                    <td className="py-2.5 px-3 text-right">
                      {isRwa ? (
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-mono-num font-semibold ${
                            healthy ? 'status-pill-pass' : 'status-pill-danger'
                          }`}
                        >
                          {fmtBps(item.spreadBps)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] status-pill-blue">
                          <Pulse size={10} weight="bold" />
                          Live
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono-num text-[#F4F6FA]">
                      {fmtCompactUsd(item.totalSolanaLiquidityUsd)}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono-num text-[#98A2B3]">
                      {fmtCompactUsd(item.totalSolanaVolume24hUsd)}
                    </td>

                    <td className="py-2.5 px-4 sm:px-6 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 text-[11px] text-[#98A2B3]">
                        {item.bestIssuer.bestDexId && (
                          <DexAvatar
                            dexId={item.bestIssuer.bestDexId}
                            name={item.bestIssuer.bestDexName ?? item.bestIssuer.bestDexId}
                            size={14}
                          />
                        )}
                        <span className="text-[#D0D7E2] font-medium">
                          {item.bestIssuer.symbol}
                        </span>
                      </div>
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
            const healthy =
              !isRwa || isSpreadHealthy(item.spreadBps, settings.maxSpreadBps, 'buy');
            const categoryLabel =
              item.assetType === 'stock'
                ? 'Stock'
                : item.assetType === 'etf'
                  ? 'ETF'
                  : item.assetType === 'commodity'
                    ? 'Gold'
                    : 'Solana';

            return (
              <button
                key={`${item.id}_${item.bestIssuer.mint}`}
                type="button"
                onClick={() => onSelectAsset(item.id, item.bestIssuer.mint)}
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
                          {categoryLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#636E80] truncate">{item.name}</div>
                    </div>
                  </div>

                  {isRwa ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono-num font-semibold shrink-0 ${
                        healthy ? 'status-pill-pass' : 'status-pill-danger'
                      }`}
                    >
                      {fmtBps(item.spreadBps)}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium status-pill-blue shrink-0 inline-flex items-center gap-1">
                      <Pulse size={10} weight="bold" />
                      Live
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 pt-2.5 pb-0.5 hairline-t divide-x divide-white/[0.06]">
                  <div className="pr-2">
                    <div className="text-[10px] text-[#636E80]">Solana Spot</div>
                    <div className="text-[13px] font-semibold font-mono-num text-[#F4F6FA] mt-0.5">
                      {fmtPrice(item.bestIssuer.priceUsd)}
                    </div>
                  </div>

                  <div className="px-2.5">
                    <div className="text-[10px] text-[#636E80]">
                      {isRwa ? 'Oracle Ref' : '24h Move'}
                    </div>
                    <div
                      className={`text-[13px] font-semibold font-mono-num mt-0.5 ${
                        isRwa
                          ? 'text-[#D0D7E2]'
                          : item.priceChange24hPct >= 0
                            ? 'text-[#22C55E]'
                            : 'text-[#F87171]'
                      }`}
                    >
                      {isRwa
                        ? fmtPrice(item.referencePriceUsd)
                        : fmtPct(item.priceChange24hPct)}
                    </div>
                  </div>

                  <div className="pl-2.5 text-right">
                    <div className="text-[10px] text-[#636E80]">Pool Depth</div>
                    <div className="text-[13px] font-semibold font-mono-num text-[#F4F6FA] mt-0.5">
                      {fmtCompactUsd(item.totalSolanaLiquidityUsd)}
                    </div>
                  </div>
                </div>

                <div className="pt-2 hairline-t flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 text-[#98A2B3] min-w-0">
                    {item.bestIssuer.bestDexId ? (
                      <DexAvatar
                        dexId={item.bestIssuer.bestDexId}
                        name={item.bestIssuer.bestDexName ?? item.bestIssuer.bestDexId}
                        size={14}
                      />
                    ) : (
                      <ShieldCheck size={13} className="text-[#3B82F6]" />
                    )}
                    <span className="truncate">
                      Best route {item.bestIssuer.symbol}
                      {item.issuers.length > 1 ? ` (${item.issuers.length} wrappers)` : ''}
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 text-[#3B82F6] font-medium shrink-0 group-hover:translate-x-0.5 transition-transform">
                    {isRwa ? (
                      <>
                        <span>Inspect</span>
                        <ArrowRight size={12} weight="bold" />
                      </>
                    ) : (
                      <>
                        <TrendUp size={12} weight="bold" />
                        <span>Terminal</span>
                      </>
                    )}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
