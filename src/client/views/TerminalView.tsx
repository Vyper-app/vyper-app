import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowSquareOut,
  Bell,
  BellRinging,
  CaretDown,
  Clock,
  Globe,
  ShieldCheck,
  ShieldWarning,
  Star,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type {
  ChartTimeframe,
  GuardrailSettings,
  OhlcvPoint,
  ParityAssetDetail,
  ParityAssetSummary,
} from '@shared/types';
import {
  fmtCompactUsd,
  fmtGuardWarning,
  fmtMarketCountdown,
  fmtPct,
  fmtPrice,
  fmtPriceCheck,
} from '../lib/format';
import type { PriceAlert, PriceAlertMode } from '../lib/usePriceAlerts';
import { TokenAvatar } from '../components/BrandMarks';
import { PriceChart } from '../components/PriceChart';

interface TerminalViewProps {
  detail: ParityAssetDetail | null;
  loading: boolean;
  rwaMarkets: ParityAssetSummary[];
  selectedAssetId: string;
  selectedMint: string;
  direction: 'buy' | 'sell';
  settings: GuardrailSettings;
  timeframe: ChartTimeframe;
  chartOhlcv: OhlcvPoint[] | null;
  chartLoading: boolean;
  isWatched: (assetId: string) => boolean;
  onToggleWatch: (assetId: string) => void;
  assetAlerts: PriceAlert[];
  onAddAlert: (params: {
    assetId: string;
    mint: string;
    symbol: string;
    mode: PriceAlertMode;
    targetPriceUsd?: number;
  }) => void;
  onRemoveAlert: (id: string) => void;
  onChangeTimeframe: (tf: ChartTimeframe) => void;
  onSelectAsset: (assetId: string, mint: string, manualOverride?: boolean) => void;
  onBackExplore: () => void;
}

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
  timeframe,
  chartOhlcv,
  chartLoading,
  isWatched,
  onToggleWatch,
  assetAlerts,
  onAddAlert,
  onRemoveAlert,
  onChangeTimeframe,
  onSelectAsset,
  onBackExplore,
}: TerminalViewProps) {
  const [wrapperMenuOpen, setWrapperMenuOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertDirection, setAlertDirection] = useState<'below_price' | 'above_price'>('below_price');
  const [alertPriceInput, setAlertPriceInput] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const activeIssuer =
    detail?.asset.issuers.find((i) => i.mint === detail.selectedMint) ??
    detail?.asset.bestIssuer;
  const activePrice = detail?.selectedPool?.priceUsd ?? activeIssuer?.priceUsd ?? 0;
  const activeSpread = detail?.selectedPool?.spreadBps ?? activeIssuer?.spreadBps ?? 0;
  const isRwa = detail?.asset.kind === 'rwa';
  const isPass = detail?.guardrail.status === 'PASS';
  const priceCheck = fmtPriceCheck(activeSpread, settings.maxSpreadBps, direction);
  const marketStatusLabel =
    detail && isRwa ? MARKET_HOURS_LABELS[detail.asset.marketHoursState] ?? '24/7 Spot' : '24/7';
  const marketCountdown =
    detail && isRwa && detail.asset.assetType !== 'commodity'
      ? fmtMarketCountdown(detail.asset.nextMarketEventTs, detail.asset.marketHoursState, nowMs)
      : null;
  const watched = detail ? isWatched(detail.asset.id) : isWatched(selectedAssetId);

  useEffect(() => {
    setAlertOpen(false);
    if (activePrice > 0) {
      const target = activePrice * 0.99;
      setAlertPriceInput(target >= 1 ? target.toFixed(2) : target.toFixed(4));
    }
  }, [selectedAssetId, activePrice]);

  const sortedQuickMarkets = [...rwaMarkets].sort((a, b) => {
    const aw = isWatched(a.id) ? 0 : 1;
    const bw = isWatched(b.id) ? 0 : 1;
    return aw - bw;
  });

  const activeSeries = chartOhlcv && chartOhlcv.length >= 2 ? chartOhlcv : detail?.ohlcv ?? [];

  return (
    <div className="flex flex-col">
      {/* Band 1: Flush Quick Switcher Rail */}
      <div className="h-10 px-3 sm:px-4 hairline-b bg-[#0A0D12] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        <button
          type="button"
          onClick={onBackExplore}
          className="h-7 px-2 rounded-lg text-[11px] font-medium text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-white/[0.04] flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <ArrowLeft size={12} weight="bold" />
          <span>Markets</span>
        </button>

        <span className="h-4 w-px bg-white/[0.08] shrink-0" />

        {sortedQuickMarkets.map((m) => {
          const active = m.id === selectedAssetId;
          const up = m.priceChange24hPct >= 0;
          const starred = isWatched(m.id);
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
              {starred && <Star size={10} weight="fill" className="text-[#3B82F6] shrink-0" />}
              <TokenAvatar src={m.logoUrl} symbol={m.symbol} size={15} />
              <span className="text-[11px] font-semibold">{m.displaySymbol}</span>
              <span
                className={`text-[10px] font-mono-num ${
                  up ? 'text-[#22C55E]' : 'text-[#F87171]'
                }`}
              >
                {fmtPct(m.priceChange24hPct)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Band 2: Clean Asset Header */}
      {!detail && loading ? (
        <div className="px-4 sm:px-5 py-6 hairline-b h-28 animate-pulse bg-[#0B0E14]" />
      ) : detail ? (
        <>
          <div className="px-4 sm:px-5 py-3.5 hairline-b bg-[#0B0E14] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <TokenAvatar
                  src={activeIssuer?.logoUrl ?? detail.asset.logoUrl}
                  symbol={detail.asset.displaySymbol}
                  size={36}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h1 className="text-[17px] sm:text-[19px] font-bold tracking-tight text-[#F4F6FA] shrink-0">
                      {detail.asset.displaySymbol}
                    </h1>
                    <button
                      type="button"
                      aria-label={watched ? 'Remove from watchlist' : 'Add to watchlist'}
                      onClick={() => onToggleWatch(detail.asset.id)}
                      className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        watched
                          ? 'text-[#3B82F6] bg-[#3B82F6]/12'
                          : 'text-[#636E80] hover:text-[#F4F6FA] hover:bg-white/[0.04]'
                      }`}
                    >
                      <Star size={13} weight={watched ? 'fill' : 'regular'} />
                    </button>
                    <button
                      type="button"
                      aria-label="Set price alert"
                      aria-expanded={alertOpen}
                      onClick={() => setAlertOpen((v) => !v)}
                      className={`relative w-6 h-6 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        assetAlerts.length > 0 || alertOpen
                          ? 'text-[#3B82F6] bg-[#3B82F6]/12'
                          : 'text-[#636E80] hover:text-[#F4F6FA] hover:bg-white/[0.04]'
                      }`}
                    >
                      {assetAlerts.length > 0 ? (
                        <BellRinging size={13} weight="fill" />
                      ) : (
                        <Bell size={13} />
                      )}
                      {assetAlerts.length > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#3B82F6]" />
                      )}
                    </button>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                        isPass && (!isRwa || priceCheck.healthy)
                          ? 'status-pill-pass'
                          : 'status-pill-danger'
                      }`}
                    >
                      {isPass && (!isRwa || priceCheck.healthy) ? (
                        <ShieldCheck size={11} weight="fill" />
                      ) : (
                        <ShieldWarning size={11} weight="fill" />
                      )}
                      {isPass ? (isRwa ? priceCheck.label : 'Price Protected') : 'Price Warning'}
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
                {isRwa && detail.asset.referencePriceUsd > 0 && (
                  <div className="text-[11px] font-mono-num text-[#636E80] mt-0.5 whitespace-nowrap">
                    Market {fmtPrice(detail.asset.referencePriceUsd)}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#98A2B3]">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Globe size={12} className="text-[#3B82F6]" />
                {marketStatusLabel}
              </span>
              {marketCountdown && (
                <>
                  <span className="text-[#636E80]">·</span>
                  <span className="inline-flex items-center gap-1 font-mono-num text-[#D0D7E2] whitespace-nowrap">
                    <Clock size={11} className="text-[#98A2B3]" />
                    {marketCountdown}
                  </span>
                </>
              )}
              <span className="text-[#636E80]">·</span>
              <span className="font-mono-num whitespace-nowrap">
                Liquidity {fmtCompactUsd(detail.selectedPool?.liquidityUsd ?? detail.asset.totalSolanaLiquidityUsd)}
              </span>
            </div>
          </div>

          {/* Band 2.5: Inline Price Alert Creator */}
          {alertOpen && (
            <div className="px-4 sm:px-5 py-3 hairline-b bg-[#0D1119] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#F4F6FA]">
                  <BellRinging size={14} weight="fill" className="text-[#3B82F6]" />
                  <span>Price Alerts for {detail.asset.displaySymbol}</span>
                </div>
                <button
                  type="button"
                  aria-label="Close price alerts"
                  onClick={() => setAlertOpen(false)}
                  className="text-[#636E80] hover:text-[#F4F6FA] cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-0.5 bg-[#090B0E] p-0.5 rounded-lg border border-white/[0.06]">
                  {(['below_price', 'above_price'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setAlertDirection(mode)}
                      className={`h-7 px-2.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                        alertDirection === mode
                          ? 'bg-[#3B82F6] text-white'
                          : 'text-[#98A2B3] hover:text-[#F4F6FA]'
                      }`}
                    >
                      {mode === 'below_price' ? 'Drops Below' : 'Rises Above'}
                    </button>
                  ))}
                </div>

                <div className="h-8 px-2.5 rounded-lg bg-[#090B0E] border border-white/[0.07] flex items-center gap-1">
                  <span className="text-[12px] text-[#636E80]">$</span>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    aria-label="Target alert price"
                    value={alertPriceInput}
                    onChange={(e) => setAlertPriceInput(e.target.value)}
                    className="w-24 bg-transparent text-[12px] font-mono-num text-[#F4F6FA] focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const target = Number(alertPriceInput);
                    if (!Number.isFinite(target) || target <= 0) return;
                    onAddAlert({
                      assetId: detail.asset.id,
                      mint: detail.selectedMint,
                      symbol: detail.asset.displaySymbol,
                      mode: alertDirection,
                      targetPriceUsd: target,
                    });
                  }}
                  className="h-8 px-3 rounded-lg shade-btn-blue text-white text-[11px] font-semibold cursor-pointer"
                >
                  Set Alert
                </button>

                {isRwa && (
                  <button
                    type="button"
                    onClick={() =>
                      onAddAlert({
                        assetId: detail.asset.id,
                        mint: detail.selectedMint,
                        symbol: detail.asset.displaySymbol,
                        mode: 'below_market',
                      })
                    }
                    className="h-8 px-2.5 rounded-lg bg-[#141923] hover:bg-[#1B2230] text-[11px] font-medium text-[#22C55E] cursor-pointer"
                  >
                    + Alert below market price
                  </button>
                )}
              </div>

              {assetAlerts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {assetAlerts.map((a) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141923] text-[11px] text-[#D0D7E2]"
                    >
                      <span>
                        {a.mode === 'below_market'
                          ? 'Below market price'
                          : `${a.mode === 'below_price' ? 'Below' : 'Above'} ${fmtPrice(a.targetPriceUsd ?? 0)}`}
                      </span>
                      <button
                        type="button"
                        aria-label="Remove alert"
                        onClick={() => onRemoveAlert(a.id)}
                        className="text-[#636E80] hover:text-[#F87171] cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Band 3: Plain-English Warning Strip (Only visible when guardrail triggers) */}
          {!isPass && detail.guardrail.reasons.length > 0 && (() => {
            const warn = fmtGuardWarning(detail.guardrail.reasons[0]);
            return (
              <div className="px-4 sm:px-5 py-2.5 hairline-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#EF4444]/[0.08]">
                <div className="flex items-start gap-2 min-w-0">
                  <WarningCircle size={15} weight="fill" className="shrink-0 mt-0.5 text-[#F87171]" />
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[12px] font-semibold text-[#F4F6FA]">
                      {warn.title}
                    </div>
                    <div className="text-[11px] text-[#98A2B3]">
                      {warn.subtitle}
                    </div>
                  </div>
                </div>

                {detail.guardrail.suggestedMint &&
                  detail.guardrail.suggestedMint !== selectedMint && (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectAsset(detail.asset.id, detail.guardrail.suggestedMint!, true)
                      }
                      className="h-7 px-2.5 rounded-lg shade-btn-blue text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      Use Best Price
                    </button>
                  )}
              </div>
            );
          })()}

          {/* Band 4: Flush Edge-to-Edge Chart with Timeframe Switcher */}
          <div className="hairline-b bg-[#090B0E]">
            <PriceChart
              ohlcv={activeSeries}
              referencePriceUsd={detail.asset.referencePriceUsd}
              showReferenceLine={isRwa}
              maxSpreadBps={settings.maxSpreadBps}
              direction={direction}
              timeframe={timeframe}
              onChangeTimeframe={onChangeTimeframe}
              loading={chartLoading}
              height={265}
            />
          </div>

          {/* Band 5: Clean Market Overview (No heavy audit tabs or math drawers) */}
          <div>
            <div className="grid grid-cols-2 sm:grid-cols-4 hairline-b bg-[#0A0D13]">
              <div className="px-4 sm:px-5 py-3 hairline-r border-b sm:border-b-0 border-white/[0.065]">
                <div className="text-[11px] text-[#636E80]">24h Volume</div>
                <div className="text-[14px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
                  {fmtCompactUsd(detail.asset.totalSolanaVolume24hUsd)}
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 sm:border-r border-b sm:border-b-0 border-white/[0.065]">
                <div className="text-[11px] text-[#636E80]">Liquidity</div>
                <div className="text-[14px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
                  {fmtCompactUsd(detail.selectedPool?.liquidityUsd ?? detail.asset.totalSolanaLiquidityUsd)}
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 hairline-r">
                <div className="text-[11px] text-[#636E80]">Market Status</div>
                <div className="text-[13px] font-semibold text-[#F4F6FA] mt-0.5">
                  {marketStatusLabel}
                </div>
                {marketCountdown && (
                  <div className="text-[10px] font-mono-num text-[#636E80] mt-0.5">
                    {marketCountdown}
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-5 py-3">
                <div className="text-[11px] text-[#636E80]">Price Check</div>
                <div
                  className={`text-[13px] font-semibold mt-0.5 ${
                    isPass && (!isRwa || priceCheck.healthy) ? 'text-[#22C55E]' : 'text-[#F87171]'
                  }`}
                >
                  {!isPass
                    ? priceCheck.healthy
                      ? 'Caution'
                      : priceCheck.label
                    : isRwa
                      ? priceCheck.label
                      : 'Fair Price'}
                </div>
              </div>
            </div>

            {/* Subtle Asset Info & Optional Auto-Route Switcher */}
            <div className="px-4 sm:px-5 py-3 bg-[#090B0E] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2 text-[#98A2B3]">
                <span className="font-medium text-[#D0D7E2]">{detail.asset.name}</span>
                {isRwa && detail.asset.issuers.length > 1 && activeIssuer && (
                  <button
                    type="button"
                    onClick={() => setWrapperMenuOpen((v) => !v)}
                    className="px-2 py-0.5 rounded-full bg-[#141923] hover:bg-[#1B2230] text-[#98A2B3] hover:text-[#F4F6FA] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>
                      Auto-routed · {activeIssuer.mint === detail.asset.bestIssuer.mint ? 'Best price' : activeIssuer.issuerName} ({activeIssuer.symbol})
                    </span>
                    <CaretDown size={10} />
                  </button>
                )}
              </div>

              <a
                href={`https://solscan.io/token/${detail.selectedMint}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#98A2B3] hover:text-[#3B82F6] transition-colors"
              >
                <span>Solscan</span>
                <ArrowSquareOut size={11} />
              </a>
            </div>

            {wrapperMenuOpen && isRwa && detail.asset.issuers.length > 1 && (
              <div className="px-4 sm:px-5 pb-3 pt-1 hairline-t bg-[#0A0D13] flex flex-wrap gap-1.5">
                {detail.asset.issuers.map((iss, idx) => {
                  const selected = iss.mint === detail.selectedMint;
                  const issCheck = fmtPriceCheck(iss.spreadBps, settings.maxSpreadBps, direction);
                  return (
                    <button
                      key={iss.mint}
                      type="button"
                      onClick={() => {
                        onSelectAsset(detail.asset.id, iss.mint, idx !== 0);
                        setWrapperMenuOpen(false);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors ${
                        selected
                          ? 'status-pill-blue font-semibold'
                          : 'bg-[#141923] text-[#98A2B3] hover:text-[#F4F6FA]'
                      }`}
                    >
                      <span>{iss.symbol}</span>
                      <span className={issCheck.healthy ? 'text-[#22C55E]' : 'text-[#F87171]'}>
                        {fmtPrice(iss.priceUsd)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
