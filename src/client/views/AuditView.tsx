import {
  ArrowSquareOut,
  ChartLineUp,
  ShieldCheck,
  ShieldWarning,
} from '@phosphor-icons/react';
import type { AuditedSwap, WalletAuditResponse } from '@shared/types';
import {
  fmtBps,
  fmtCompactUsd,
  fmtPrice,
  fmtTimeAgo,
  fmtUsd,
  shortAddr,
} from '../lib/format';
import { ActivityTab } from '../components/ActivityTab';
import { DexAvatar, TokenAvatar } from '../components/BrandMarks';
import { MathAuditDrawer } from '../components/MathAuditDrawer';

interface AuditViewProps {
  audit: WalletAuditResponse | null;
  loading: boolean;
  selectedSwap: AuditedSwap | null;
  onSelectSwap: (swap: AuditedSwap) => void;
  onTradeGuarded: (mint: string) => void;
}

export function AuditView({
  audit,
  loading,
  selectedSwap,
  onSelectSwap,
  onTradeGuarded,
}: AuditViewProps) {
  const inspectedSwap = selectedSwap ?? audit?.swaps[0] ?? null;

  const candleMin = inspectedSwap
    ? Math.min(inspectedSwap.candleLowUsd, inspectedSwap.executedPriceUsd, inspectedSwap.benchmarkMidUsd)
    : 0;
  const candleMax = inspectedSwap
    ? Math.max(inspectedSwap.candleHighUsd, inspectedSwap.executedPriceUsd, inspectedSwap.benchmarkMidUsd)
    : 1;
  const span = Math.max(candleMax - candleMin, 1e-9);
  const pct = (v: number) => Math.max(2, Math.min(98, ((v - candleMin) / span) * 100));

  return (
    <div className="flex flex-col">
      {/* Band 1: Flush Execution Audit Header */}
      <div className="px-4 sm:px-6 py-4 hairline-b bg-[#0B0E14] shrink-0">
        <div className="flex items-center gap-2">
          <ShieldCheck size={18} weight="duotone" className="text-[#3B82F6]" />
          <h1 className="text-[18px] font-bold tracking-tight text-[#F4F6FA]">
            Solana Execution Quality Audit
          </h1>
        </div>
        <p className="text-[12px] text-[#98A2B3] mt-0.5">
          Every historical fill scored against its exact 1m CoinGecko pool candle
        </p>
      </div>

      {/* Band 2: Flush 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 hairline-b bg-[#0A0D13]">
        <div className="px-4 sm:px-6 py-3 hairline-r border-b lg:border-b-0 border-white/[0.065]">
          <div className="text-[11px] text-[#636E80]">Audited Volume</div>
          <div className="text-[16px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {audit ? fmtCompactUsd(audit.totalVolumeUsd) : loading ? 'Scanning' : '$0'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 lg:border-r border-b lg:border-b-0 border-white/[0.065]">
          <div className="text-[11px] text-[#636E80]">Hidden Slippage</div>
          <div
            className={`text-[16px] font-bold font-mono-num mt-0.5 ${
              (audit?.totalHiddenSlippageUsd ?? 0) > 25 ? 'text-[#F87171]' : 'text-[#22C55E]'
            }`}
          >
            {audit ? fmtUsd(audit.totalHiddenSlippageUsd) : '$0.00'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 hairline-r">
          <div className="text-[11px] text-[#636E80]">Average Fill Drag</div>
          <div className="text-[16px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {audit ? `${audit.avgDragBps.toFixed(1)} bps` : '0 bps'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3">
          <div className="text-[11px] text-[#636E80]">Flagged Swaps</div>
          <div
            className={`text-[16px] font-bold font-mono-num mt-0.5 ${
              (audit?.anomalousCount ?? 0) > 0 ? 'text-[#F87171]' : 'text-[#22C55E]'
            }`}
          >
            {audit ? `${audit.anomalousCount} of ${audit.swapsCount}` : '0'}
          </div>
        </div>
      </div>

      {/* Band 3: Flush Edge-to-Edge Split Pane */}
      <div className="grid grid-cols-1 xl:grid-cols-12 flex-1 min-h-0">
        {/* Left Pane: Audited Swaps Stream */}
        <div className="xl:col-span-5 xl:border-r xl:border-white/[0.065] flex flex-col">
          <div className="px-4 py-2.5 bg-[#0A0D13] hairline-b flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#F4F6FA]">Audited Swaps</span>
            <span className="text-[11px] font-mono-num text-[#636E80]">
              {audit?.swapsCount ?? 0} filled
            </span>
          </div>
          <ActivityTab
            audit={audit}
            loading={loading}
            selectedSwapId={inspectedSwap?.id ?? null}
            onSelectSwap={onSelectSwap}
            hideSummary
          />
        </div>

        {/* Right Pane: Forensic Execution Inspector + Venue Summary + Verify Math */}
        <div className="xl:col-span-7 flex flex-col">
          {inspectedSwap ? (
            <div className="px-4 sm:px-6 py-4 hairline-b space-y-4 bg-[#090B0E]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <TokenAvatar
                    src={inspectedSwap.tokenLogoUrl}
                    symbol={inspectedSwap.tokenSymbol}
                    size={36}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[16px] font-bold text-[#F4F6FA]">
                        {inspectedSwap.kind === 'buy' ? 'Buy' : 'Sell'}{' '}
                        {inspectedSwap.tokenSymbol}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          inspectedSwap.grade === 'A' || inspectedSwap.grade === 'B'
                            ? 'status-pill-pass'
                            : inspectedSwap.isAnomalous
                              ? 'status-pill-danger'
                              : 'status-pill-neutral'
                        }`}
                      >
                        Grade {inspectedSwap.grade}
                      </span>
                      {inspectedSwap.likelySandwiched && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold status-pill-danger inline-flex items-center gap-1">
                          <ShieldWarning size={11} weight="fill" />
                          Slippage Spike
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-[#98A2B3]">
                      <DexAvatar
                        dexId={inspectedSwap.dexId}
                        name={inspectedSwap.dexName}
                        size={14}
                      />
                      <span>{inspectedSwap.dexName}</span>
                      <span className="text-[#636E80]">·</span>
                      <span>{fmtTimeAgo(inspectedSwap.blockTimestamp)}</span>
                      <span className="text-[#636E80]">·</span>
                      <span className="font-mono-num">{shortAddr(inspectedSwap.txHash)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`https://solscan.io/tx/${inspectedSwap.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="h-8 px-3 rounded-lg bg-[#141923] hover:bg-[#1B2230] border border-white/[0.06] text-[11px] font-medium text-[#D0D7E2] hover:text-[#F4F6FA] inline-flex items-center gap-1"
                  >
                    <span>Solscan</span>
                    <ArrowSquareOut size={12} />
                  </a>
                  <button
                    type="button"
                    onClick={() => onTradeGuarded(inspectedSwap.tokenMint)}
                    className="h-8 px-3 rounded-lg shade-btn-blue text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChartLineUp size={13} weight="bold" />
                    <span>Trade Guarded</span>
                  </button>
                </div>
              </div>

              {/* Flat 1m Candle Forensic Track */}
              <div className="pt-3 hairline-t space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#D0D7E2]">1m Candle Range vs Fill</span>
                  <span className="font-mono-num text-[#98A2B3]">
                    Low {fmtPrice(inspectedSwap.candleLowUsd)} · High{' '}
                    {fmtPrice(inspectedSwap.candleHighUsd)}
                  </span>
                </div>

                <div className="relative h-6 flex items-center">
                  <div className="w-full h-2 rounded-full bg-[#151B25] relative">
                    <div
                      className="absolute top-0 bottom-0 rounded-full bg-[#3B82F6]/35"
                      style={{
                        left: `${pct(inspectedSwap.candleLowUsd)}%`,
                        width: `${Math.max(
                          4,
                          pct(inspectedSwap.candleHighUsd) - pct(inspectedSwap.candleLowUsd),
                        )}%`,
                      }}
                    />
                    <div
                      title="1m Benchmark Mid"
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-4 rounded-sm bg-[#22C55E]"
                      style={{ left: `${pct(inspectedSwap.benchmarkMidUsd)}%` }}
                    />
                    <div
                      title="Executed Fill Price"
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
                        inspectedSwap.isAnomalous ? 'bg-[#EF4444]' : 'bg-[#F4F6FA]'
                      }`}
                      style={{ left: `${pct(inspectedSwap.executedPriceUsd)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-[11px]">
                  <div>
                    <div className="text-[#636E80]">Executed Fill</div>
                    <div className="font-mono-num font-semibold text-[#F4F6FA] mt-0.5">
                      {fmtPrice(inspectedSwap.executedPriceUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#636E80]">1m Mid Price</div>
                    <div className="font-mono-num font-semibold text-[#22C55E] mt-0.5">
                      {fmtPrice(inspectedSwap.benchmarkMidUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#636E80]">Slippage Drag</div>
                    <div
                      className={`font-mono-num font-semibold mt-0.5 ${
                        inspectedSwap.isAnomalous ? 'text-[#F87171]' : 'text-[#F4F6FA]'
                      }`}
                    >
                      {fmtBps(inspectedSwap.slippageBps)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#636E80]">Hidden Cost</div>
                    <div
                      className={`font-mono-num font-semibold mt-0.5 ${
                        inspectedSwap.hiddenCostUsd > 1 ? 'text-[#F87171]' : 'text-[#22C55E]'
                      }`}
                    >
                      {fmtUsd(inspectedSwap.hiddenCostUsd)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="px-4 sm:px-6 py-8 hairline-b text-center text-[13px] text-[#636E80]">
              {loading ? 'Decoding historical wallet swaps...' : 'Select a swap to inspect fill math'}
            </div>
          )}

          {/* Flush Venue Execution Breakdown */}
          {audit && audit.dexBreakdown.length > 0 && (
            <div>
              <div className="px-4 sm:px-6 py-2.5 bg-[#0A0D13] hairline-b text-[12px] font-semibold text-[#F4F6FA]">
                Venue Execution Summary
              </div>
              <div>
                {audit.dexBreakdown.map((row) => (
                  <div
                    key={row.dexName}
                    className="px-4 sm:px-6 py-3 hairline-b flat-row flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <DexAvatar dexId={row.dexName.toLowerCase()} name={row.dexName} size={18} />
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[#F4F6FA] truncate">
                          {row.dexName}
                        </div>
                        <div className="text-[11px] text-[#636E80]">
                          {row.count} {row.count === 1 ? 'swap' : 'swaps'} ·{' '}
                          {fmtCompactUsd(row.volumeUsd)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[12px] font-mono-num font-semibold text-[#F4F6FA]">
                        {row.avgDragBps.toFixed(1)} bps
                      </div>
                      <div
                        className={`text-[11px] font-mono-num ${
                          row.hiddenCostUsd > 1 ? 'text-[#F87171]' : 'text-[#22C55E]'
                        }`}
                      >
                        {fmtUsd(row.hiddenCostUsd)} cost
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {audit && audit.mathAudit.length > 0 && <MathAuditDrawer steps={audit.mathAudit} />}
        </div>
      </div>
    </div>
  );
}
