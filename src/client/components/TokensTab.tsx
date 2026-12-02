import { ArrowsLeftRight, ShieldCheck, Warning } from '@phosphor-icons/react';
import type { WalletHolding, WalletPortfolioResponse } from '@shared/types';
import {
  fmtPct,
  fmtPrice,
  fmtPriceCheck,
  fmtTokenAmount,
  fmtUsd,
} from '../lib/format';
import { TokenAvatar } from './BrandMarks';

interface TokensTabProps {
  portfolio: WalletPortfolioResponse | null;
  loading: boolean;
  selectedMint: string;
  onSelectHolding: (holding: WalletHolding) => void;
  onQuickSwap: (holding: WalletHolding) => void;
}

export function TokensTab({
  portfolio,
  loading,
  selectedMint,
  onSelectHolding,
  onQuickSwap,
}: TokensTabProps) {
  if (loading && !portfolio) {
    return (
      <div>
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-14 px-4 sm:px-6 py-3 hairline-b animate-pulse bg-[#0B0E14]/40" />
        ))}
      </div>
    );
  }

  const holdings = portfolio?.holdings ?? [];
  const rwaHoldings = holdings.filter((h) => h.kind === 'rwa');
  const cryptoHoldings = holdings.filter((h) => h.kind === 'crypto');

  if (holdings.length === 0) {
    return (
      <div className="p-8 text-center space-y-1.5 hairline-b">
        <div className="text-[13px] font-medium text-[#D0D7E2]">No tokens found</div>
        <div className="text-[11px] text-[#636E80]">Connect your wallet or pick a demo account</div>
      </div>
    );
  }

  const renderRow = (h: WalletHolding) => {
    const active = h.mint === selectedMint;
    const check =
      h.spreadBps !== null ? fmtPriceCheck(h.spreadBps, 50, 'sell') : { healthy: true, label: 'Fair' };
    const lowLiquidity = h.liquidityUsd > 0 && h.liquidationCostBps > 150;
    const hasRisk = !check.healthy || lowLiquidity;

    return (
      <div
        key={h.mint}
        onClick={() => onSelectHolding(h)}
        className={`group px-4 sm:px-6 py-3 hairline-b flex items-center justify-between gap-2 cursor-pointer ${
          active ? 'flat-row-active' : 'flat-row'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <TokenAvatar src={h.logoUrl} symbol={h.symbol} size={34} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-semibold text-[#F4F6FA] truncate">
                {h.symbol}
              </span>
              {h.kind === 'rwa' && h.spreadBps !== null && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium inline-flex items-center gap-0.5 shrink-0 ${
                    check.healthy ? 'status-pill-pass' : 'status-pill-danger'
                  }`}
                >
                  {check.healthy ? (
                    <ShieldCheck size={10} weight="bold" />
                  ) : (
                    <Warning size={10} weight="bold" />
                  )}
                  {check.label}
                </span>
              )}
              {h.kind === 'crypto' && lowLiquidity && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium status-pill-danger shrink-0">
                  Low Liquidity
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#636E80] font-mono-num truncate">
              {fmtTokenAmount(h.balance)} · {fmtPrice(h.priceUsd)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="text-right">
            <div className="text-[13px] font-semibold font-mono-num text-[#F4F6FA]">
              {fmtUsd(h.valueUsd)}
            </div>
            <div
              className={`text-[11px] font-mono-num ${
                h.priceChange24hPct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
              }`}
            >
              {fmtPct(h.priceChange24hPct)}
            </div>
          </div>

          <button
            type="button"
            title="Sell or trade token"
            onClick={(e) => {
              e.stopPropagation();
              onQuickSwap(h);
            }}
            className={`w-7 h-7 rounded-lg bg-[#141923] hover:bg-[#1B2230] flex items-center justify-center transition-opacity cursor-pointer ${
              hasRisk ? 'text-[#3B82F6]' : 'text-[#98A2B3] opacity-75 group-hover:opacity-100'
            }`}
          >
            <ArrowsLeftRight size={13} weight="bold" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div>
      {rwaHoldings.length > 0 && (
        <div>
          <div className="px-4 sm:px-6 py-2 bg-[#0A0D13] hairline-b flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#636E80]">
              Stocks & Gold
            </span>
            <span className="text-[10px] font-mono-num text-[#636E80]">
              {rwaHoldings.length} assets
            </span>
          </div>
          <div>{rwaHoldings.map(renderRow)}</div>
        </div>
      )}

      {cryptoHoldings.length > 0 && (
        <div>
          <div className="px-4 sm:px-6 py-2 bg-[#0A0D13] hairline-b flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#636E80]">
              Solana Tokens
            </span>
            <span className="text-[10px] font-mono-num text-[#636E80]">
              {cryptoHoldings.length} assets
            </span>
          </div>
          <div>{cryptoHoldings.slice(0, 14).map(renderRow)}</div>
        </div>
      )}
    </div>
  );
}
