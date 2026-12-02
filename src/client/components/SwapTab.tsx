import { useEffect, useState } from 'react';
import {
  ArrowsDownUp,
  CaretDown,
  ChartLineUp,
  Check,
  CheckCircle,
  Lightning,
  MagnifyingGlass,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
  X,
} from '@phosphor-icons/react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { VersionedTransaction } from '@solana/web3.js';
import type {
  GuardrailSettings,
  ParityAssetDetail,
  ParityAssetSummary,
  QuoteResponse,
} from '@shared/types';
import { buildSwapTx, fetchSwapQuote, searchAssets } from '../lib/api';
import { fmtBps, fmtPrice, fmtTokenAmount, fmtUsd, isSpreadHealthy } from '../lib/format';
import { TokenAvatar, USDC_LOGO_URL } from './BrandMarks';
import { useWalletUi } from './WalletProviderShell';

interface SwapTabProps {
  rwaMarkets: ParityAssetSummary[];
  cryptoMarkets: ParityAssetSummary[];
  detail: ParityAssetDetail | null;
  selectedAssetId: string;
  selectedMint: string;
  clipUsd: number;
  direction: 'buy' | 'sell';
  settings: GuardrailSettings;
  onChangeClipUsd: (usd: number) => void;
  onChangeDirection: (dir: 'buy' | 'sell') => void;
  onSelectAsset: (assetId: string, mint: string) => void;
  onChangeSettings: (next: GuardrailSettings) => void;
  onOpenBlink: (actionPath: string) => void;
  onOpenMobileParity?: () => void;
  mobileButtonLabel?: string;
  onSwapSuccess?: () => void;
}

export function SwapTab({
  rwaMarkets,
  cryptoMarkets,
  detail,
  selectedAssetId,
  selectedMint,
  clipUsd,
  direction,
  settings,
  onChangeClipUsd,
  onChangeDirection,
  onSelectAsset,
  onChangeSettings,
  onOpenBlink,
  onOpenMobileParity,
  mobileButtonLabel = 'Parity Chart',
  onSwapSuccess,
}: SwapTabProps) {
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();
  const { openConnectModal } = useWalletUi();

  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'rwa' | 'crypto'>('rwa');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ParityAssetSummary[] | null>(null);
  const [guardsOpen, setGuardsOpen] = useState(false);
  const [cautionAccepted, setCautionAccepted] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [txFeedback, setTxFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    sig?: string;
  } | null>(null);

  useEffect(() => {
    setCautionAccepted(false);
  }, [selectedMint, selectedAssetId, direction, clipUsd]);

  useEffect(() => {
    if (!selectedMint) return;
    let cancelled = false;
    setQuoteLoading(true);
    setTxFeedback(null);

    const timer = setTimeout(() => {
      fetchSwapQuote({
        mint: selectedMint,
        assetId: selectedAssetId,
        direction,
        amountUsd: Math.max(10, clipUsd),
        settings,
      })
        .then((q) => {
          if (!cancelled) setQuote(q);
        })
        .catch(() => {
          if (!cancelled) setQuote(null);
        })
        .finally(() => {
          if (!cancelled) setQuoteLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedMint, selectedAssetId, direction, clipUsd, settings]);

  useEffect(() => {
    if (!pickerOpen) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      searchAssets(q)
        .then(setSearchResults)
        .catch(() => setSearchResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, pickerOpen]);

  const bestIssuer = detail?.asset.bestIssuer ?? null;
  const activeIssuer =
    detail?.asset.issuers.find((i) => i.mint === selectedMint) ?? bestIssuer;
  const isBestSelected = !bestIssuer || bestIssuer.mint === selectedMint;
  const actionVerb = direction === 'buy' ? 'Buy' : 'Sell';
  const displaySymbol = activeIssuer?.symbol ?? detail?.asset.displaySymbol ?? 'SELECT';
  const displayLogo = activeIssuer?.logoUrl ?? detail?.asset.logoUrl ?? null;

  const activeVerdict = quote?.guardrail ?? detail?.guardrail;
  const isBlocked = activeVerdict?.status === 'BLOCKED';
  const assetTokenOut =
    quote?.outAmountUi ??
    (activeIssuer && activeIssuer.priceUsd > 0 ? clipUsd / activeIssuer.priceUsd : 0);

  const handleSwap = async (override = false) => {
    setTxFeedback(null);
    if (!connected || !publicKey) {
      openConnectModal();
      return;
    }
    if (!quote?.quoteResponseRaw) {
      setTxFeedback({
        type: 'error',
        text: 'No live Jupiter swap route for this clip size. Try adjusting size or switching issuer.',
      });
      return;
    }

    setExecuting(true);
    try {
      const txResp = await buildSwapTx({
        userPublicKey: publicKey.toBase58(),
        quoteResponse: quote.quoteResponseRaw,
        guardStatus: activeVerdict?.status ?? 'PASS',
        override,
      });

      const raw = Uint8Array.from(atob(txResp.swapTransaction), (c) => c.charCodeAt(0));
      const transaction = VersionedTransaction.deserialize(raw);
      const signature = await sendTransaction(transaction, connection);
      setTxFeedback({
        type: 'info',
        text: 'Confirming swap on Solana...',
        sig: signature,
      });

      const confirmResult = await Promise.race([
        connection.confirmTransaction(signature, 'confirmed'),
        new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 25000)),
      ]);

      if (confirmResult === 'timeout') {
        setTxFeedback({
          type: 'info',
          text: 'Submitted to Solana (verify on Solscan)',
          sig: signature,
        });
      } else if (confirmResult.value.err) {
        throw new Error('Transaction failed onchain');
      } else {
        setTxFeedback({
          type: 'success',
          text: 'Swap confirmed on Solana',
          sig: signature,
        });
      }
      onSwapSuccess?.();
    } catch (err) {
      setTxFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Transaction rejected',
      });
    } finally {
      setExecuting(false);
    }
  };

  const blinkPath = `/api/actions/guarded-swap?asset=${encodeURIComponent(selectedAssetId)}&mint=${encodeURIComponent(selectedMint)}&maxSpreadBps=${settings.maxSpreadBps}`;
  const pickerItems =
    searchResults !== null ? searchResults : pickerTab === 'rwa' ? rwaMarkets : cryptoMarkets;

  return (
    <div className="relative">
      {/* Section 1: Pay / Flip / Receive Inputs */}
      <div className="px-3.5 py-3 hairline-b space-y-2">
        <div className="rounded-xl bg-[#0D1118] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#636E80]">
              {direction === 'buy' ? 'Pay' : 'Sell'}
            </span>
            <div className="flex items-center gap-1">
              {[500, 1000, 5000, 25000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => onChangeClipUsd(amt)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono-num font-medium cursor-pointer ${
                    clipUsd === amt ? 'status-pill-blue' : 'bg-[#151A22] text-[#98A2B3]'
                  }`}
                >
                  {amt >= 1000 ? `$${amt / 1000}K` : `$${amt}`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <input
              type="number"
              min={10}
              value={clipUsd}
              onChange={(e) => onChangeClipUsd(Math.max(10, Number(e.target.value) || 0))}
              className="w-full bg-transparent text-[22px] font-semibold font-mono-num text-[#F4F6FA] focus:outline-none"
            />
            {direction === 'buy' ? (
              <div className="h-8 px-2.5 rounded-full shade-pill flex items-center gap-1.5 shrink-0">
                <TokenAvatar src={USDC_LOGO_URL} symbol="USDC" size={18} />
                <span className="text-[12px] font-semibold text-[#F4F6FA]">USDC</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="h-8 px-2.5 rounded-full shade-pill flex items-center gap-1.5 shrink-0 hover:bg-[#1E2532] cursor-pointer"
              >
                <TokenAvatar src={displayLogo} symbol={displaySymbol} size={18} />
                <span className="text-[12px] font-semibold text-[#F4F6FA]">{displaySymbol}</span>
                <CaretDown size={11} className="text-[#98A2B3]" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono-num text-[#636E80]">
            <span>Size {fmtUsd(clipUsd)}</span>
            {direction === 'sell' && activeIssuer && (
              <span>
                {fmtTokenAmount(clipUsd / Math.max(0.0001, activeIssuer.priceUsd))} {displaySymbol}
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-center -my-3.5 relative z-10">
          <button
            type="button"
            onClick={() => onChangeDirection(direction === 'buy' ? 'sell' : 'buy')}
            className="w-7 h-7 rounded-lg bg-[#141923] border border-white/[0.07] flex items-center justify-center text-[#98A2B3] hover:text-[#3B82F6] transition-colors cursor-pointer"
          >
            <ArrowsDownUp size={13} weight="bold" />
          </button>
        </div>

        <div className="rounded-xl bg-[#0D1118] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#636E80]">Receive</span>
            {activeIssuer && detail?.asset.kind === 'rwa' && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono-num font-medium ${
                  isSpreadHealthy(activeIssuer.spreadBps, settings.maxSpreadBps, direction)
                    ? 'status-pill-pass'
                    : 'status-pill-danger'
                }`}
              >
                Parity {fmtBps(activeIssuer.spreadBps)}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="text-[22px] font-semibold font-mono-num text-[#F4F6FA] truncate">
              {quoteLoading
                ? '...'
                : direction === 'buy'
                  ? fmtTokenAmount(assetTokenOut)
                  : fmtTokenAmount(quote?.outAmountUi ?? clipUsd)}
            </div>

            {direction === 'buy' ? (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="h-8 px-2.5 rounded-full shade-pill flex items-center gap-1.5 shrink-0 hover:bg-[#1E2532] cursor-pointer"
              >
                <TokenAvatar src={displayLogo} symbol={displaySymbol} size={18} />
                <span className="text-[12px] font-semibold text-[#F4F6FA]">{displaySymbol}</span>
                <CaretDown size={11} className="text-[#98A2B3]" />
              </button>
            ) : (
              <div className="h-8 px-2.5 rounded-full shade-pill flex items-center gap-1.5 shrink-0">
                <TokenAvatar src={USDC_LOGO_URL} symbol="USDC" size={18} />
                <span className="text-[12px] font-semibold text-[#F4F6FA]">USDC</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono-num text-[#636E80]">
            <span>
              {quote
                ? `Fill ${fmtPrice(quote.effectivePriceUsd)}`
                : activeIssuer
                  ? `Spot ${fmtPrice(activeIssuer.priceUsd)}`
                  : 'Select token'}
            </span>
            <span className="truncate max-w-[165px]">
              {quote ? quote.routeLabel : activeIssuer?.bestDexName ?? 'Jupiter'}
            </span>
          </div>
        </div>
      </div>

      {/* Section 2: PARITY Cross Issuer Switcher */}
      {detail && detail.asset.kind === 'rwa' && detail.asset.issuers.length > 1 && (
        <div className="px-3.5 py-3 hairline-b space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#98A2B3]">Issuer Route</span>
            <span className="text-[10px] text-[#636E80]">Sorted by All In Cost</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {detail.asset.issuers.map((iss, idx) => {
              const selected = iss.mint === selectedMint;
              const pass =
                isSpreadHealthy(iss.spreadBps, settings.maxSpreadBps, direction) &&
                iss.liquidityUsd >= settings.minLiquidityUsd;
              return (
                <button
                  key={iss.mint}
                  type="button"
                  onClick={() => onSelectAsset(detail.asset.id, iss.mint)}
                  className={`rounded-lg px-2 py-1.5 text-left cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#3B82F6]/14 border border-[#3B82F6]/35'
                      : 'bg-[#0E131B] hover:bg-[#141A25] border border-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-[#F4F6FA] truncate">
                      {iss.issuerName}
                    </span>
                    {idx === 0 && (
                      <span className="text-[9px] font-semibold uppercase tracking-wide text-[#3B82F6] shrink-0">
                        Best
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[10px] font-mono-num mt-0.5 ${
                      pass ? 'text-[#22C55E]' : 'text-[#EF4444]'
                    }`}
                  >
                    {fmtBps(iss.spreadBps)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Section 3: Flat Quote Metrics, Guard Limits & Caution Recovery */}
      <div className="px-3.5 py-3 hairline-b space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {isBlocked ? (
              <ShieldWarning size={14} weight="duotone" className="text-[#EF4444]" />
            ) : (
              <ShieldCheck size={14} weight="duotone" className="text-[#22C55E]" />
            )}
            <span className="text-[11px] font-semibold text-[#F4F6FA]">
              {isBlocked ? 'Guard Caution' : 'Guardrail Clear'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setGuardsOpen((v) => !v)}
            className="text-[11px] text-[#98A2B3] hover:text-[#F4F6FA] flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal size={12} />
            <span>Limits</span>
          </button>
        </div>

        <div className="grid grid-cols-3 divide-x divide-white/[0.06] py-1 text-[11px]">
          <div className="pr-2">
            <div className="text-[10px] text-[#636E80]">All In Cost</div>
            <div className="font-mono-num font-semibold text-[#F4F6FA] mt-0.5">
              {quote ? fmtBps(quote.allInCostBps) : fmtBps(activeIssuer?.allInCostBps ?? 0)}
            </div>
          </div>
          <div className="px-2.5">
            <div className="text-[10px] text-[#636E80]">Fill Spread</div>
            <div
              className={`font-mono-num font-semibold mt-0.5 ${
                isSpreadHealthy(
                  quote?.spreadBps ?? activeIssuer?.spreadBps ?? 0,
                  settings.maxSpreadBps,
                  direction
                )
                  ? 'text-[#22C55E]'
                  : 'text-[#EF4444]'
              }`}
            >
              {fmtBps(quote?.spreadBps ?? activeIssuer?.spreadBps ?? 0)}
            </div>
          </div>
          <div className="pl-2.5">
            <div className="text-[10px] text-[#636E80]">Impact</div>
            <div className="font-mono-num font-semibold text-[#F4F6FA] mt-0.5">
              {fmtBps(quote?.priceImpactBps ?? activeIssuer?.estimatedImpactBps ?? 0, false)}
            </div>
          </div>
        </div>

        {quote?.routeSource === 'pool_model' && (
          <div className="text-[10px] text-[#98A2B3]">
            Pool model estimate · live Jupiter swap route unavailable for this size
          </div>
        )}

        {guardsOpen && (
          <div className="grid grid-cols-3 gap-2 pt-2 hairline-t">
            <div className="space-y-1">
              <label className="text-[10px] text-[#636E80]">Max Parity bps</label>
              <input
                type="number"
                value={settings.maxSpreadBps}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    maxSpreadBps: Math.max(5, Number(e.target.value) || 50),
                  })
                }
                className="w-full h-8 rounded-lg bg-[#0D1118] border border-white/[0.06] px-2 text-[11px] font-mono-num text-[#F4F6FA] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-[#636E80]">Max Impact bps</label>
              <input
                type="number"
                value={settings.maxImpactBps}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    maxImpactBps: Math.max(5, Number(e.target.value) || 50),
                  })
                }
                className="w-full h-8 rounded-lg bg-[#0D1118] border border-white/[0.06] px-2 text-[11px] font-mono-num text-[#F4F6FA] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-[#636E80]">Top 10 Cap %</label>
              <input
                type="number"
                value={settings.maxTop10Pct}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    maxTop10Pct: Math.max(10, Number(e.target.value) || 75),
                  })
                }
                className="w-full h-8 rounded-lg bg-[#0D1118] border border-white/[0.06] px-2 text-[11px] font-mono-num text-[#F4F6FA] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Guardrail Caution Details & Best Route Recovery */}
        {isBlocked && activeVerdict && (
          <div className="rounded-xl status-pill-danger p-2.5 space-y-2">
            <div className="space-y-0.5">
              {activeVerdict.reasons.slice(0, 2).map((r) => (
                <div key={r.code} className="text-[11px] flex items-center justify-between gap-2">
                  <span className="font-semibold">{r.label}</span>
                  <span className="font-mono-num text-[10px] opacity-90">{r.detail}</span>
                </div>
              ))}
            </div>

            {isBestSelected && (
              <div className="text-[11px] text-[#D0D7E2]">
                Best available route selected. Review caution before signing.
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {activeVerdict.suggestedMint &&
                activeVerdict.suggestedIssuerSymbol &&
                activeVerdict.suggestedMint !== selectedMint && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAsset(detail?.asset.id ?? selectedAssetId, activeVerdict.suggestedMint!)
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#3B82F6] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Switch to Best ({activeVerdict.suggestedIssuerSymbol})
                  </button>
                )}
              {activeVerdict.suggestedClipUsd && (
                <button
                  type="button"
                  onClick={() => onChangeClipUsd(activeVerdict.suggestedClipUsd!)}
                  className="px-2.5 py-1 rounded-lg shade-pill text-[#F4F6FA] text-[11px] font-mono-num cursor-pointer"
                >
                  Resize {fmtUsd(activeVerdict.suggestedClipUsd)}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCautionAccepted((v) => !v)}
              className="w-full pt-1 flex items-center gap-2 text-left text-[11px] font-medium text-[#F4F6FA] cursor-pointer"
            >
              <span
                className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                  cautionAccepted ? 'bg-[#EF4444] text-white' : 'bg-[#11151C]'
                }`}
              >
                {cautionAccepted && <Check size={11} weight="bold" />}
              </span>
              <span>I accept this risk caution</span>
            </button>
          </div>
        )}
      </div>

      {/* Section 4: Primary Execute + Guarded Blink */}
      <div className="px-3.5 py-3 space-y-2">
        {isBlocked ? (
          activeVerdict?.suggestedMint &&
          activeVerdict.suggestedMint !== selectedMint &&
          !cautionAccepted ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() =>
                  onSelectAsset(detail?.asset.id ?? selectedAssetId, activeVerdict.suggestedMint!)
                }
                className="w-full h-11 rounded-2xl shade-btn-blue text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck size={16} weight="bold" />
                <span>Switch to Best Route {activeVerdict.suggestedIssuerSymbol}</span>
              </button>
              <button
                type="button"
                onClick={() => setCautionAccepted(true)}
                className="w-full h-9 rounded-xl shade-btn-danger text-[12px] font-semibold cursor-pointer"
              >
                Proceed with {displaySymbol} Caution
              </button>
            </div>
          ) : !cautionAccepted ? (
            <button
              type="button"
              onClick={() => setCautionAccepted(true)}
              className="w-full h-11 rounded-2xl shade-btn-danger text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldWarning size={16} weight="bold" />
              <span>Accept Caution to {actionVerb} {displaySymbol}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={executing || quoteLoading}
              onClick={() => handleSwap(true)}
              className="w-full h-11 rounded-2xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 transition-colors"
            >
              <ShieldWarning size={16} weight="bold" />
              <span>
                {executing
                  ? 'Signing Transaction'
                  : connected
                    ? `Confirm ${actionVerb} ${displaySymbol} (Caution)`
                    : `Connect Wallet to Confirm (${actionVerb})`}
              </span>
            </button>
          )
        ) : (
          <button
            type="button"
            disabled={executing || quoteLoading}
            onClick={() => handleSwap(false)}
            className="w-full h-11 rounded-2xl shade-btn-blue text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
          >
            <ShieldCheck size={16} weight="bold" />
            <span>
              {executing
                ? 'Signing Transaction'
                : connected
                  ? `${actionVerb} ${displaySymbol}`
                  : `Connect Wallet to ${actionVerb} ${displaySymbol}`}
            </span>
          </button>
        )}

        <div className={`grid gap-2 ${onOpenMobileParity ? 'grid-cols-2 lg:grid-cols-1' : 'grid-cols-1'}`}>
          <button
            type="button"
            onClick={() => onOpenBlink(blinkPath)}
            className="w-full h-9 rounded-xl shade-pill text-[12px] font-medium text-[#D0D7E2] hover:text-[#F4F6FA] hover:bg-[#1C2330] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Lightning size={14} weight="duotone" className="text-[#3B82F6]" />
            <span>Guarded Blink</span>
          </button>

          {onOpenMobileParity && (
            <button
              type="button"
              onClick={onOpenMobileParity}
              className="lg:hidden w-full h-9 rounded-xl shade-pill text-[12px] font-medium text-[#D0D7E2] hover:text-[#F4F6FA] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChartLineUp size={14} weight="duotone" className="text-[#3B82F6]" />
              <span>{mobileButtonLabel}</span>
            </button>
          )}
        </div>
      </div>

      {txFeedback && (
        <div
          className={`mx-3.5 mb-3 rounded-xl px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
            txFeedback.type === 'success'
              ? 'status-pill-pass'
              : txFeedback.type === 'error'
                ? 'status-pill-danger'
                : 'status-pill-blue'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <CheckCircle size={14} weight="bold" />
            <span>{txFeedback.text}</span>
          </div>
          {txFeedback.sig && (
            <a
              href={`https://solscan.io/tx/${txFeedback.sig}`}
              target="_blank"
              rel="noreferrer"
              className="underline font-mono-num"
            >
              Solscan
            </a>
          )}
        </div>
      )}

      {/* Token Picker Sheet */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl shade-modal p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-semibold text-[#F4F6FA]">Select Asset</span>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="w-7 h-7 rounded-full shade-pill flex items-center justify-center text-[#98A2B3] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <div className="shade-well rounded-xl px-3 h-9 flex items-center gap-2">
              <MagnifyingGlass size={14} className="text-[#636E80]" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stock, ETF, token, or mint"
                className="w-full bg-transparent text-[12px] text-[#F4F6FA] placeholder:text-[#636E80] focus:outline-none"
              />
            </div>

            {searchResults === null && (
              <div className="grid grid-cols-2 gap-1 shade-well p-1 rounded-xl">
                {(['rwa', 'crypto'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPickerTab(t)}
                    className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      pickerTab === t ? 'status-pill-blue' : 'text-[#98A2B3]'
                    }`}
                  >
                    {t === 'rwa' ? 'Tokenized RWA' : 'Solana Crypto'}
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {pickerItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectAsset(item.id, item.bestIssuer.mint);
                    setPickerOpen(false);
                    setSearchQuery('');
                  }}
                  className="w-full rounded-2xl shade-row px-3 py-2 flex items-center justify-between text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TokenAvatar src={item.logoUrl} symbol={item.displaySymbol} size={30} />
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold text-[#F4F6FA] truncate">
                        {item.bestIssuer.symbol}
                      </div>
                      <div className="text-[10px] text-[#636E80] truncate">{item.name}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[12px] font-mono-num text-[#F4F6FA]">
                      {fmtPrice(item.bestIssuer.priceUsd)}
                    </div>
                    {item.kind === 'rwa' && (
                      <div
                        className={`text-[10px] font-mono-num ${
                          isSpreadHealthy(item.spreadBps, settings.maxSpreadBps, direction)
                            ? 'text-[#22C55E]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {fmtBps(item.spreadBps)}
                      </div>
                    )}
                  </div>
                </button>
              ))}
              {pickerItems.length === 0 && (
                <div className="py-6 text-center text-[12px] text-[#636E80]">No assets matched</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
