import { useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  CheckCircle,
  Globe,
  Scales,
  ShieldCheck,
  ShieldWarning,
  WarningCircle,
} from '@phosphor-icons/react';
import type {
  GuardrailSettings,
  ParityAssetDetail,
  ParityAssetSummary,
} from '@shared/types';
import {
  fmtBps,
  fmtCompactUsd,
  fmtPct,
  fmtPrice,
  fmtTimeAgo,
  fmtUsd,
  isSpreadHealthy,
  shortAddr,
} from '../lib/format';
import { DexAvatar, TokenAvatar } from '../components/BrandMarks';
import { MathAuditDrawer } from '../components/MathAuditDrawer';
import { PriceChart } from '../components/PriceChart';

interface TerminalViewProps {
  detail: ParityAssetDetail | null;
  loading: boolean;
  rwaMarkets: ParityAssetSummary[];
  selectedAssetId: string;
  selectedMint: string;
  direction: 'buy' | 'sell';
  settings: GuardrailSettings;
  onSelectAsset: (assetId: string, mint: string) => void;
  onBackExplore: () => void;
}

type InspectorSubTab = 'matrix' | 'liquidity' | 'math';

const MARKET_HOURS_LABELS: Record<string, string> = {
  open: 'US Open',
  after_hours: 'After Hours',
  closed: 'Market Closed',
  unknown: '24/7 Spot',
};

export function TerminalView({
  detail,
  loading,
  rwaMarkets,
  selectedAssetId,
  selectedMint,
  direction,
  settings,
  onSelectAsset,
  onBackExplore,
}: TerminalViewProps) {
  const [subTab, setSubTab] = useState<InspectorSubTab>('matrix');

  const activeIssuer =
    detail?.asset.issuers.find((i) => i.mint === detail.selectedMint) ??
    detail?.asset.bestIssuer;
  const activePrice = detail?.selectedPool?.priceUsd ?? activeIssuer?.priceUsd ?? 0;
  const activeSpread = detail?.selectedPool?.spreadBps ?? activeIssuer?.spreadBps ?? 0;
  const isRwa = detail?.asset.kind === 'rwa';
  const isPass = detail?.guardrail.status === 'PASS';
  const spreadHealthy = !isRwa || isSpreadHealthy(activeSpread, settings.maxSpreadBps, direction);

  return (
    <div className="flex flex-col">
      {/* Band 1: Flush Quick RWA Switcher Rail */}
      <div className="h-10 px-3 sm:px-4 hairline-b bg-[#0A0D12] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        <button
          type="button"
          onClick={onBackExplore}
          className="h-7 px-2 rounded-lg text-[11px] font-medium text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-white/[0.04] flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <ArrowLeft size={12} weight="bold" />
          <span>Explore</span>
        </button>

        <span className="h-4 w-px bg-white/[0.08] shrink-0" />

        {rwaMarkets.map((m) => {
          const active = m.id === selectedAssetId;
          const healthy = isSpreadHealthy(m.spreadBps, settings.maxSpreadBps, direction);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectAsset(m.id, m.bestIssuer.mint)}
              className={`h-7 px-2 rounded-lg flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#3B82F6]/14 text-[#F4F6FA]'
                  : 'text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-white/[0.04]'
              }`}
            >
              <TokenAvatar src={m.logoUrl} symbol={m.symbol} size={15} />
              <span className="text-[11px] font-semibold">{m.displaySymbol}</span>
              <span
                className={`text-[10px] font-mono-num ${
                  healthy ? 'text-[#22C55E]' : 'text-[#F87171]'
                }`}
              >
                {fmtBps(m.spreadBps)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Band 2: Flush Workstation Asset Header */}
      {!detail && loading ? (
        <div className="px-4 sm:px-5 py-6 hairline-b h-28 animate-pulse bg-[#0B0E14]" />
      ) : detail ? (
        <>
          <div className="px-4 sm:px-5 py-3.5 hairline-b bg-[#0B0E14] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <TokenAvatar
                  src={activeIssuer?.logoUrl ?? detail.asset.logoUrl}
                  symbol={activeIssuer?.symbol ?? detail.asset.displaySymbol}
                  size={36}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="text-[17px] sm:text-[19px] font-bold tracking-tight text-[#F4F6FA] truncate">
                      {activeIssuer?.symbol ?? detail.asset.displaySymbol}
                    </h1>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                        isPass ? 'status-pill-pass' : 'status-pill-danger'
                      }`}
                    >
                      {isPass ? (
                        <ShieldCheck size={11} weight="fill" />
                      ) : (
                        <ShieldWarning size={11} weight="fill" />
                      )}
                      {isPass ? 'Guard Pass' : 'Guard Caution'}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#98A2B3] truncate">
                    {detail.asset.name}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="flex items-baseline justify-end gap-2">
                  <span className="text-[20px] sm:text-[23px] font-bold font-mono-num text-[#F4F6FA]">
                    {fmtPrice(activePrice)}
                  </span>
                  <span
                    className={`text-[12px] font-mono-num font-medium whitespace-nowrap ${
                      detail.asset.priceChange24hPct >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'
                    }`}
                  >
                    {fmtPct(detail.asset.priceChange24hPct)}
                  </span>
                </div>
                {isRwa && (
                  <div className="flex items-center justify-end gap-1.5 text-[11px] mt-0.5 whitespace-nowrap">
                    <span className="text-[#636E80]">
                      Oracle {fmtPrice(detail.asset.referencePriceUsd)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono-num font-semibold ${
                        spreadHealthy ? 'status-pill-pass' : 'status-pill-danger'
                      }`}
                    >
                      {fmtBps(activeSpread)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#98A2B3]">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Globe size={12} className="text-[#3B82F6]" />
                {MARKET_HOURS_LABELS[detail.asset.marketHoursState] ?? '24/7 Spot'}
              </span>
              <span className="text-[#636E80]">·</span>
              <span className="whitespace-nowrap">{activeIssuer?.issuerName ?? 'Solana Pool'}</span>
              <span className="text-[#636E80]">·</span>
              <span className="font-mono-num whitespace-nowrap">
                Depth {fmtCompactUsd(detail.selectedPool?.liquidityUsd ?? detail.asset.totalSolanaLiquidityUsd)}
              </span>
            </div>
          </div>

          {/* Band 3: Flush Guardrail Caution Strip */}
          {detail.guardrail.reasons.length > 0 && (
            <div
              className={`px-4 sm:px-5 py-2.5 hairline-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                isPass ? 'bg-[#0D121B]' : 'bg-[#EF4444]/[0.08]'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                <WarningCircle
                  size={15}
                  weight="fill"
                  className={`shrink-0 mt-0.5 ${isPass ? 'text-[#3B82F6]' : 'text-[#F87171]'}`}
                />
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-semibold text-[#F4F6FA]">
                      {detail.guardrail.reasons[0].label}
                    </span>
                    {!isPass &&
                      (!detail.guardrail.suggestedMint ||
                        detail.guardrail.suggestedMint === selectedMint) && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium status-pill-blue">
                          Best Available Route
                        </span>
                      )}
                  </div>
                  <div className="text-[11px] text-[#98A2B3]">
                    {detail.guardrail.reasons[0].detail}
                  </div>
                </div>
              </div>

              {detail.guardrail.suggestedMint &&
                detail.guardrail.suggestedMint !== selectedMint && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAsset(detail.asset.id, detail.guardrail.suggestedMint!)
                    }
                    className="h-7 px-2.5 rounded-lg shade-btn-blue text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Switch to {detail.guardrail.suggestedIssuerSymbol ?? 'Better Route'}
                  </button>
                )}
            </div>
          )}

          {/* Band 4: Flush Edge-to-Edge Chart */}
          <div className="hairline-b bg-[#090B0E]">
            <div className="px-4 sm:px-5 pt-2.5 flex items-center justify-between text-[11px] text-[#98A2B3]">
              <span className="font-medium text-[#D0D7E2]">
                {isRwa ? '1H Onchain OHLCV vs Reference Oracle' : '1H Solana Pool OHLCV'}
              </span>
              <span className="font-mono-num text-[#636E80]">
                {detail.ohlcv.length} candles
              </span>
            </div>
            <PriceChart
              ohlcv={detail.ohlcv}
              referencePriceUsd={detail.asset.referencePriceUsd}
              showReferenceLine={isRwa}
              maxSpreadBps={settings.maxSpreadBps}
              direction={direction}
              height={245}
            />
          </div>

          {/* Band 5: Sticky Underline Terminal Tabs + Flush Data Rows */}
          <div>
            <div className="px-4 sm:px-5 hairline-b bg-[#0B0E14] sticky top-0 z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'matrix', label: 'Issuer Matrix', icon: Scales },
                    { id: 'liquidity', label: 'Depth and Risk', icon: ShieldCheck },
                    { id: 'math', label: 'Verify Math', icon: Calculator },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = subTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSubTab(tab.id)}
                      className={`relative h-10 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                        active ? 'text-[#F4F6FA]' : 'text-[#98A2B3] hover:text-[#F4F6FA]'
                      }`}
                    >
                      <Icon
                        size={14}
                        weight={active ? 'fill' : 'duotone'}
                        className={active ? 'text-[#3B82F6]' : undefined}
                      />
                      <span>{tab.label}</span>
                      {active && (
                        <span className="absolute bottom-0 inset-x-0 h-[2px] bg-[#3B82F6] rounded-full" />
                      )}
                    </button>
                  );
                })}
              </div>

              {detail.selectedPool && (
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#98A2B3] shrink-0">
                  <DexAvatar
                    dexId={detail.selectedPool.dexId}
                    name={detail.selectedPool.dexName}
                    size={14}
                  />
                  <span>{detail.selectedPool.pairName}</span>
                </div>
              )}
            </div>

            {/* SubTab 1: Flat Cross-Issuer & Pool Rows */}
            {subTab === 'matrix' && (
              <div>
                <div className="px-4 sm:px-5 py-2 bg-[#0A0D13] hairline-b text-[11px] font-medium text-[#636E80]">
                  Compare Tokenized Wrappers on Solana
                </div>
                <div>
                  {detail.asset.issuers.map((issuer) => {
                    const selected = issuer.mint === detail.selectedMint;
                    const healthy =
                      !isRwa || isSpreadHealthy(issuer.spreadBps, settings.maxSpreadBps, direction);
                    return (
                      <button
                        key={issuer.mint}
                        type="button"
                        onClick={() => onSelectAsset(detail.asset.id, issuer.mint)}
                        className={`w-full px-4 sm:px-5 py-3 hairline-b text-left transition-colors cursor-pointer ${
                          selected ? 'flat-row-active' : 'flat-row'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TokenAvatar src={issuer.logoUrl} symbol={issuer.symbol} size={28} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[13px] font-bold text-[#F4F6FA]">
                                  {issuer.symbol}
                                </span>
                                {selected && (
                                  <CheckCircle
                                    size={14}
                                    weight="fill"
                                    className="text-[#3B82F6] shrink-0"
                                  />
                                )}
                              </div>
                              <div className="text-[11px] text-[#636E80] truncate">
                                {issuer.issuerName} · {issuer.bestDexName ?? 'Solana'}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[13px] font-mono-num font-semibold text-[#F4F6FA]">
                              {fmtPrice(issuer.priceUsd)}
                            </div>
                            {isRwa && (
                              <span
                                className={`inline-block mt-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono-num ${
                                  healthy ? 'status-pill-pass' : 'status-pill-danger'
                                }`}
                              >
                                {fmtBps(issuer.spreadBps)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-2 pt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#98A2B3]">
                          <span>Depth {fmtCompactUsd(issuer.liquidityUsd)}</span>
                          <span>All In {fmtBps(issuer.allInCostBps)}</span>
                          <span className="font-mono-num">
                            Top 10{' '}
                            {issuer.top10HolderPct != null
                              ? `${issuer.top10HolderPct.toFixed(1)}%`
                              : 'N/A'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeIssuer && activeIssuer.pools.length > 0 && (
                  <>
                    <div className="px-4 sm:px-5 py-2 bg-[#0A0D13] hairline-b text-[11px] font-medium text-[#636E80]">
                      Solana Pools for {activeIssuer.symbol}
                    </div>
                    <div>
                      {activeIssuer.pools.map((pool) => (
                        <div
                          key={pool.poolAddress}
                          className="px-4 sm:px-5 py-2.5 hairline-b flat-row flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <DexAvatar dexId={pool.dexId} name={pool.dexName} size={18} />
                            <div className="min-w-0">
                              <div className="text-[12px] font-semibold text-[#F4F6FA] truncate">
                                {pool.pairName}
                              </div>
                              <div className="text-[11px] text-[#636E80] truncate">
                                {pool.dexName} · Fee {pool.feeBps.toFixed(0)} bps ·{' '}
                                {shortAddr(pool.poolAddress)}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[12px] font-mono-num font-semibold text-[#F4F6FA]">
                              {fmtPrice(pool.priceUsd)}
                            </div>
                            <div className="text-[11px] font-mono-num text-[#98A2B3]">
                              {fmtCompactUsd(pool.liquidityUsd)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* SubTab 2: Flat Liquidity Cliff & Token Security Grid */}
            {subTab === 'liquidity' && (
              <div>
                <div className="px-4 sm:px-5 py-2 bg-[#0A0D13] hairline-b text-[11px] font-medium text-[#636E80]">
                  Liquidity Cliff by Trade Size
                </div>
                <div>
                  {detail.liquidityCliff.map((pt) => {
                    const widthPct = Math.min(100, Math.max(8, (pt.totalSlippageBps / 150) * 100));
                    const highImpact = pt.impactBps > settings.maxImpactBps;
                    return (
                      <div key={pt.clipUsd} className="px-4 sm:px-5 py-2.5 hairline-b space-y-1.5">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-mono-num font-semibold text-[#F4F6FA]">
                            {fmtCompactUsd(pt.clipUsd)}
                          </span>
                          <div className="flex items-center gap-3 font-mono-num">
                            <span
                              className={highImpact ? 'text-[#F87171]' : 'text-[#22C55E]'}
                            >
                              Impact {pt.impactBps.toFixed(1)} bps
                            </span>
                            <span className="text-[#98A2B3]">{fmtUsd(pt.costUsd)} cost</span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#151B25] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              highImpact ? 'bg-[#EF4444]' : 'bg-[#3B82F6]'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="px-4 sm:px-5 py-2 bg-[#0A0D13] hairline-b text-[11px] font-medium text-[#636E80]">
                  Holder Distribution and Pool Safety
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 bg-[#090B0E]">
                  <div className="px-4 sm:px-5 py-3 hairline-b hairline-r">
                    <div className="text-[11px] text-[#636E80]">Top 10 Concentration</div>
                    <div
                      className={`text-[14px] font-bold font-mono-num mt-0.5 ${
                        detail.security.top10HolderPct != null &&
                        detail.security.top10HolderPct > settings.maxTop10Pct
                          ? 'text-[#F87171]'
                          : 'text-[#F4F6FA]'
                      }`}
                    >
                      {detail.security.top10HolderPct != null
                        ? `${detail.security.top10HolderPct.toFixed(1)}%`
                        : 'N/A'}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3 hairline-b sm:border-r sm:border-white/[0.065]">
                    <div className="text-[11px] text-[#636E80]">GeckoTerminal Score</div>
                    <div className="text-[14px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
                      {detail.security.gtScore != null
                        ? `${detail.security.gtScore.toFixed(1)} / 100`
                        : 'N/A'}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3 hairline-b border-r border-white/[0.065] sm:border-r-0">
                    <div className="text-[11px] text-[#636E80]">Token Holders</div>
                    <div className="text-[14px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
                      {detail.security.holderCount != null
                        ? detail.security.holderCount.toLocaleString('en-US')
                        : 'Verified'}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3 hairline-b sm:border-r sm:border-white/[0.065]">
                    <div className="text-[11px] text-[#636E80]">Sell Simulation</div>
                    <div
                      className={`text-[13px] font-semibold mt-0.5 ${
                        detail.security.isHoneypotSafe ? 'text-[#22C55E]' : 'text-[#F87171]'
                      }`}
                    >
                      {detail.security.isHoneypotSafe ? 'No Honeypot' : 'Flagged Risk'}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3 hairline-b hairline-r">
                    <div className="text-[11px] text-[#636E80]">Pool Activity</div>
                    <div
                      className={`text-[13px] font-semibold mt-0.5 ${
                        detail.security.isStale ? 'text-[#F87171]' : 'text-[#22C55E]'
                      }`}
                    >
                      {detail.security.lastTradeTs
                        ? fmtTimeAgo(detail.security.lastTradeTs)
                        : detail.security.isStale
                          ? 'Stale Pool'
                          : 'Active'}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3 hairline-b">
                    <div className="text-[11px] text-[#636E80]">Liquidity Check</div>
                    <div
                      className={`text-[13px] font-semibold mt-0.5 ${
                        detail.security.hasLiquidityRisk ? 'text-[#F87171]' : 'text-[#22C55E]'
                      }`}
                    >
                      {detail.security.hasLiquidityRisk ? 'Thin Depth' : 'Healthy Depth'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SubTab 3: Flat Formula Proofs */}
            {subTab === 'math' && <MathAuditDrawer steps={detail.mathAudit} defaultOpen />}
          </div>
        </>
      ) : null}
    </div>
  );
}
