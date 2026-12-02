import { useEffect, useRef, useState } from 'react';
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
  PayCurrency,
  QuoteResponse,
} from '@shared/types';
import { buildSwapTx, fetchSwapQuote, searchAssets } from '../lib/api';
import {
  fmtGuardWarning,
  fmtPrice,
  fmtPriceCheck,
  fmtTokenAmount,
  fmtUsd,
} from '../lib/format';
import { SOL_MINT, type WalletBalancesState } from '../lib/useWalletBalances';
import { SOL_LOGO_URL, TokenAvatar, USDC_LOGO_URL } from './BrandMarks';
import { useWalletUi } from './WalletProviderShell';

interface SwapTabProps {
  rwaMarkets: ParityAssetSummary[];
  cryptoMarkets: ParityAssetSummary[];
  detail: ParityAssetDetail | null;
  selectedAssetId: string;
  selectedMint: string;
  clipUsd: number;
  direction: 'buy' | 'sell';
  payCurrency: PayCurrency;
  solPriceUsd: number;
  walletBalances: WalletBalancesState;
  settings: GuardrailSettings;
  onChangeClipUsd: (usd: number) => void;
  onChangeDirection: (dir: 'buy' | 'sell') => void;
  onChangePayCurrency: (currency: PayCurrency) => void;
  onSelectAsset: (assetId: string, mint: string) => void;
  onChangeSettings: (next: GuardrailSettings) => void;
  onOpenBlink: (actionPath: string) => void;
  onOpenMobileParity?: () => void;
  mobileButtonLabel?: string;
  onSwapSuccess?: () => void;
  onRecordSaving?: (entry: { txSig: string; symbol: string; savedUsd: number }) => void;
}

function formatInputNum(value: number, maxDecimals = 4): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value >= 100) return String(Math.round(value * 100) / 100);
  const factor = 10 ** maxDecimals;
  return String(Math.round(value * factor) / factor);
}

export function SwapTab({
  rwaMarkets,
  cryptoMarkets,
  detail,
  selectedAssetId,
  selectedMint,
  clipUsd,
  direction,
  payCurrency,
  solPriceUsd,
  walletBalances,
  settings,
  onChangeClipUsd,
  onChangeDirection,
  onChangePayCurrency,
  onSelectAsset,
  onChangeSettings,
  onOpenBlink,
  onOpenMobileParity,
  mobileButtonLabel = 'View Chart',
  onSwapSuccess,
  onRecordSaving,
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
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [cautionAccepted, setCautionAccepted] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [txFeedback, setTxFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    sig?: string;
  } | null>(null);

  const isTargetSol = selectedMint === SOL_MINT;
  const effectivePayCurrency: PayCurrency = isTargetSol ? 'USDC' : payCurrency;
  const safeSolPrice = solPriceUsd > 0 ? solPriceUsd : 150;

  const selectedSummary =
    rwaMarkets.find((m) => m.id === selectedAssetId || m.bestIssuer.mint === selectedMint) ??
    cryptoMarkets.find((m) => m.id === selectedAssetId || m.bestIssuer.mint === selectedMint) ??
    null;

  const activeAsset = detail?.asset ?? selectedSummary;
  const bestIssuer = activeAsset?.bestIssuer ?? null;
  const activeIssuer =
    activeAsset?.issuers.find((i) => i.mint === selectedMint) ?? bestIssuer;
  const isBestSelected = !bestIssuer || bestIssuer.mint === selectedMint;
  const isMultiIssuerRwa = Boolean(activeAsset && activeAsset.kind === 'rwa' && activeAsset.issuers.length > 1);
  const actionVerb = direction === 'buy' ? 'Buy' : 'Sell';
  const displaySymbol = activeAsset?.displaySymbol ?? activeIssuer?.symbol ?? 'TOKEN';
  const displayLogo = activeAsset?.logoUrl ?? activeIssuer?.logoUrl ?? null;
  const spotPriceUsd =
    detail?.selectedPool?.priceUsd ??
    activeIssuer?.priceUsd ??
    activeAsset?.referencePriceUsd ??
    0;

  const computePayFromUsd = (usd: number): string => {
    if (direction === 'buy') {
      if (effectivePayCurrency === 'SOL') {
        return formatInputNum(usd / safeSolPrice, 4);
      }
      return formatInputNum(usd, 2);
    }
    if (spotPriceUsd > 0) {
      return formatInputNum(usd / spotPriceUsd, 4);
    }
    return formatInputNum(usd, 2);
  };

  const [payAmountStr, setPayAmountStr] = useState<string>(() => computePayFromUsd(clipUsd));
  const localSyncedClipRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      localSyncedClipRef.current !== null &&
      Math.abs(localSyncedClipRef.current - clipUsd) < 0.05
    ) {
      return;
    }
    localSyncedClipRef.current = null;
    setPayAmountStr(computePayFromUsd(clipUsd));
  }, [clipUsd, direction, effectivePayCurrency, selectedMint, spotPriceUsd, safeSolPrice]);

  useEffect(() => {
    setCautionAccepted(false);
  }, [selectedMint, selectedAssetId, direction, clipUsd, effectivePayCurrency]);

  const parsedPayAmount = Number(payAmountStr);
  const activePayAmountUi =
    Number.isFinite(parsedPayAmount) && parsedPayAmount > 0 ? parsedPayAmount : undefined;

  useEffect(() => {
    if (!selectedMint) return;
    if (activePayAmountUi !== undefined && activePayAmountUi <= 0) return;

    let cancelled = false;
    setQuoteLoading(true);
    setTxFeedback(null);

    const timer = setTimeout(() => {
      fetchSwapQuote({
        mint: selectedMint,
        assetId: selectedAssetId,
        direction,
        amountUsd: Math.max(1, clipUsd),
        settings,
        payCurrency: effectivePayCurrency,
        payAmountUi: activePayAmountUi,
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
  }, [
    selectedMint,
    selectedAssetId,
    direction,
    clipUsd,
    settings,
    effectivePayCurrency,
    activePayAmountUi,
  ]);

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

  const activeBalance =
    direction === 'buy'
      ? effectivePayCurrency === 'SOL'
        ? walletBalances.solBalance
        : walletBalances.usdcBalance
      : walletBalances.tokenBalance;

  const activeBalanceLabel =
    direction === 'buy' ? effectivePayCurrency : displaySymbol;

  const hasSpendableBalance = Boolean(connected && activeBalance !== null && activeBalance > 0);

  const handlePayInputChange = (raw: string) => {
    setPayAmountStr(raw);
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return;
    const nextUsd =
      direction === 'buy'
        ? effectivePayCurrency === 'SOL'
          ? num * safeSolPrice
          : num
        : spotPriceUsd > 0
          ? num * spotPriceUsd
          : num;
    const clampedUsd = Math.max(1, Math.round(nextUsd * 100) / 100);
    localSyncedClipRef.current = clampedUsd;
    onChangeClipUsd(clampedUsd);
  };

  const handleSelectPct = (pct: number) => {
    if (activeBalance === null || activeBalance <= 0) return;
    let amount = activeBalance * pct;
    if (direction === 'buy' && effectivePayCurrency === 'SOL' && pct >= 0.99) {
      amount = Math.max(0, activeBalance - 0.01);
    }
    if (amount <= 0) return;
    const formatted = formatInputNum(amount, 4);
    handlePayInputChange(formatted);
  };

  const handleSelectUsdPreset = (usd: number) => {
    localSyncedClipRef.current = null;
    onChangeClipUsd(usd);
    setPayAmountStr(computePayFromUsd(usd));
  };

  const handleToggleCurrency = () => {
    if (isTargetSol) return;
    const next: PayCurrency = effectivePayCurrency === 'USDC' ? 'SOL' : 'USDC';
    localSyncedClipRef.current = null;
    onChangePayCurrency(next);
  };

  const activeVerdict = quote?.guardrail ?? detail?.guardrail;
  const isBlocked = activeVerdict?.status === 'BLOCKED';
  const activeSpread =
    quote?.spreadBps ?? detail?.selectedPool?.spreadBps ?? activeIssuer?.spreadBps ?? 0;
  const priceCheck = fmtPriceCheck(activeSpread, settings.maxSpreadBps, direction);

  const payUsdValue =
    activePayAmountUi !== undefined
      ? direction === 'buy'
        ? effectivePayCurrency === 'SOL'
          ? activePayAmountUi * safeSolPrice
          : activePayAmountUi
        : spotPriceUsd > 0
          ? activePayAmountUi * spotPriceUsd
          : clipUsd
      : clipUsd;

  const fallbackOutAmount =
    direction === 'buy'
      ? spotPriceUsd > 0
        ? payUsdValue / spotPriceUsd
        : 0
      : effectivePayCurrency === 'SOL'
        ? payUsdValue / safeSolPrice
        : payUsdValue;

  const displayOutAmount = quote?.outAmountUi ?? fallbackOutAmount;
  const receiveUsdValue =
    quote?.outUsd ??
    (direction === 'buy'
      ? spotPriceUsd > 0
        ? displayOutAmount * spotPriceUsd
        : payUsdValue
      : effectivePayCurrency === 'SOL'
        ? displayOutAmount * safeSolPrice
        : displayOutAmount);

  const unitRateUsd =
    quote?.effectivePriceUsd && quote.effectivePriceUsd > 0
      ? quote.effectivePriceUsd
      : spotPriceUsd;

  const altLiquidIssuers = (detail?.asset.issuers ?? []).filter(
    (iss) =>
      iss.mint !== activeIssuer?.mint &&
      iss.liquidityUsd >= 25000 &&
      iss.priceUsd > 0 &&
      activeIssuer &&
      activeIssuer.priceUsd > 0 &&
      iss.priceUsd >= activeIssuer.priceUsd * 0.85 &&
      iss.priceUsd <= activeIssuer.priceUsd * 1.15,
  );
  let wrapperSaveUsd = 0;
  if (activeIssuer && activeIssuer.priceUsd > 0 && altLiquidIssuers.length > 0) {
    if (direction === 'buy') {
      const runnerUpPrice = Math.min(...altLiquidIssuers.map((i) => i.priceUsd));
      if (runnerUpPrice > activeIssuer.priceUsd) {
        wrapperSaveUsd = payUsdValue * ((runnerUpPrice - activeIssuer.priceUsd) / runnerUpPrice);
      }
    } else {
      const runnerUpPrice = Math.max(...altLiquidIssuers.map((i) => i.priceUsd));
      if (activeIssuer.priceUsd > runnerUpPrice) {
        wrapperSaveUsd =
          payUsdValue * ((activeIssuer.priceUsd - runnerUpPrice) / activeIssuer.priceUsd);
      }
    }
  }
  const marketDiscountUsd =
    detail?.asset.kind === 'rwa' && direction === 'buy' && activeSpread < -10
      ? payUsdValue * (Math.abs(activeSpread) / 10000)
      : 0;
  const bestSavingUsd = Math.max(wrapperSaveUsd, marketDiscountUsd);
  const savingsBadgeText =
    wrapperSaveUsd >= 0.5
      ? `Best price · Saves ${fmtUsd(wrapperSaveUsd)}`
      : marketDiscountUsd >= 0.5
        ? `Below market · Saves ${fmtUsd(marketDiscountUsd)}`
        : isMultiIssuerRwa && isBestSelected
          ? 'Best price'
          : null;

  const handleSwap = async (override = false) => {
    setTxFeedback(null);
    if (!connected || !publicKey) {
      openConnectModal();
      return;
    }
    if (!quote?.quoteResponseRaw) {
      setTxFeedback({
        type: 'error',
        text: 'No live swap route for this amount. Try adjusting the size.',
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
          text: 'Submitted to Solana (check Solscan)',
          sig: signature,
        });
      } else if (confirmResult.value.err) {
        throw new Error('Transaction failed onchain');
      } else {
        setTxFeedback({
          type: 'success',
          text: 'Swap confirmed',
          sig: signature,
        });
        if (bestSavingUsd >= 0.5) {
          onRecordSaving?.({
            txSig: signature,
            symbol: displaySymbol,
            savedUsd: bestSavingUsd,
          });
        }
      }
      walletBalances.refresh();
      onSwapSuccess?.();
    } catch (err) {
      setTxFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Transaction cancelled',
      });
    } finally {
      setExecuting(false);
    }
  };

  const blinkPath = `/api/actions/guarded-swap?asset=${encodeURIComponent(selectedAssetId)}&mint=${encodeURIComponent(selectedMint)}&maxSpreadBps=${settings.maxSpreadBps}`;
  const pickerItems =
    searchResults !== null ? searchResults : pickerTab === 'rwa' ? rwaMarkets : cryptoMarkets;

  const tolerancePct = Number((settings.maxSpreadBps / 100).toFixed(2));

  return (
    <div className="relative">
      {/* Buy / Sell Segmented Bar */}
      <div className="px-3.5 pt-3 pb-2">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0D1118]">
          {(['buy', 'sell'] as const).map((side) => {
            const active = direction === side;
            return (
              <button
                key={side}
                type="button"
                onClick={() => {
                  localSyncedClipRef.current = null;
                  onChangeDirection(side);
                }}
                className={`h-8 rounded-lg text-[12px] font-semibold capitalize cursor-pointer transition-colors ${
                  active
                    ? side === 'buy'
                      ? 'bg-[#22C55E]/18 text-[#22C55E]'
                      : 'bg-[#EF4444]/18 text-[#F87171]'
                    : 'text-[#98A2B3] hover:text-[#F4F6FA]'
                }`}
              >
                {side}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 1: Pay / Flip / Receive Inputs */}
      <div className="px-3.5 pb-3 hairline-b space-y-2">
        <div className="rounded-xl bg-[#0D1118] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#636E80]">
              {direction === 'buy' ? 'You Pay' : 'You Sell'}
            </span>

            {hasSpendableBalance ? (
              <div className="flex items-center gap-1">
                {[0.25, 0.5, 1].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleSelectPct(pct)}
                    className="px-2 py-0.5 rounded-md text-[10px] font-mono-num font-medium bg-[#151A22] hover:bg-[#1E2532] text-[#D0D7E2] cursor-pointer transition-colors"
                  >
                    {pct === 1 ? 'Max' : `${pct * 100}%`}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1">
                {[50, 100, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleSelectUsdPreset(amt)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono-num font-medium cursor-pointer ${
                      Math.abs(clipUsd - amt) < 1 ? 'status-pill-blue' : 'bg-[#151A22] text-[#98A2B3]'
                    }`}
                  >
                    {amt >= 1000 ? `$${amt / 1000}K` : `$${amt}`}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <input
              type="number"
              min={0}
              step="any"
              aria-label={direction === 'buy' ? 'Pay amount' : 'Sell amount'}
              value={payAmountStr}
              onChange={(e) => handlePayInputChange(e.target.value)}
              placeholder="0"
              className="w-full bg-transparent text-[22px] font-semibold font-mono-num text-[#F4F6FA] focus:outline-none"
            />
            {direction === 'buy' ? (
              <button
                type="button"
                aria-label="Select payment currency"
                disabled={isTargetSol}
                onClick={handleToggleCurrency}
                className={`h-8 px-2.5 rounded-full shade-pill flex items-center gap-1.5 shrink-0 ${
                  isTargetSol ? 'cursor-default' : 'hover:bg-[#1E2532] cursor-pointer'
                }`}
              >
                <TokenAvatar
                  src={effectivePayCurrency === 'SOL' ? SOL_LOGO_URL : USDC_LOGO_URL}
                  symbol={effectivePayCurrency}
                  size={18}
                />
                <span className="text-[12px] font-semibold text-[#F4F6FA]">
                  {effectivePayCurrency}
                </span>
                {!isTargetSol && <CaretDown size={11} className="text-[#98A2B3]" />}
              </button>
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
            <span>≈ {fmtUsd(payUsdValue)}</span>
            {connected && activeBalance !== null && (
              <span className="text-[#98A2B3]">
                Bal: {fmtTokenAmount(activeBalance)} {activeBalanceLabel}
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-center -my-3.5 relative z-10">
          <button
            type="button"
            aria-label="Flip Buy and Sell"
            onClick={() => {
              localSyncedClipRef.current = null;
              onChangeDirection(direction === 'buy' ? 'sell' : 'buy');
            }}
            className="w-7 h-7 rounded-lg bg-[#141923] border border-white/[0.07] flex items-center justify-center text-[#98A2B3] hover:text-[#3B82F6] transition-colors cursor-pointer"
          >
            <ArrowsDownUp size={13} weight="bold" />
          </button>
        </div>

        <div className="rounded-xl bg-[#0D1118] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#636E80]">Receive</span>
            {detail?.asset.kind === 'rwa' && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  priceCheck.healthy ? 'status-pill-pass' : 'status-pill-danger'
                }`}
              >
                {priceCheck.label}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="text-[22px] font-semibold font-mono-num text-[#F4F6FA] truncate">
              {quoteLoading ? '...' : fmtTokenAmount(displayOutAmount)}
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
              <button
                type="button"
                aria-label="Select receive currency"
                disabled={isTargetSol}
                onClick={handleToggleCurrency}
                className={`h-8 px-2.5 rounded-full shade-pill flex items-center gap-1.5 shrink-0 ${
                  isTargetSol ? 'cursor-default' : 'hover:bg-[#1E2532] cursor-pointer'
                }`}
              >
                <TokenAvatar
                  src={effectivePayCurrency === 'SOL' ? SOL_LOGO_URL : USDC_LOGO_URL}
                  symbol={effectivePayCurrency}
                  size={18}
                />
                <span className="text-[12px] font-semibold text-[#F4F6FA]">
                  {effectivePayCurrency}
                </span>
                {!isTargetSol && <CaretDown size={11} className="text-[#98A2B3]" />}
              </button>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono-num text-[#636E80]">
            <span>≈ {fmtUsd(receiveUsdValue)}</span>
            {effectivePayCurrency === 'SOL' && (
              <span>1 SOL ≈ {fmtPrice(safeSolPrice)}</span>
            )}
          </div>
        </div>
      </div>

      {/* Section 2: Clean Rate, Protection Status & Simple Tolerance Selector */}
      <div className="px-3.5 py-3 hairline-b space-y-2.5">
        <div className="flex items-center justify-between text-[11px] gap-2">
          <span className="text-[#636E80] shrink-0">Rate</span>
          <div className="flex items-center gap-1.5 min-w-0 justify-end">
            {savingsBadgeText && (
              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold status-pill-pass whitespace-nowrap shrink-0">
                {savingsBadgeText}
              </span>
            )}
            <span className="font-mono-num text-[#D0D7E2] truncate">
              1 {displaySymbol} ≈ {fmtPrice(unitRateUsd)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {isBlocked ? (
              <ShieldWarning size={14} weight="duotone" className="text-[#EF4444]" />
            ) : (
              <ShieldCheck size={14} weight="duotone" className="text-[#22C55E]" />
            )}
            <span className="text-[11px] font-semibold text-[#F4F6FA]">
              {isBlocked ? 'Price Warning' : 'Price Protected'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLimitsOpen((v) => !v)}
            className="text-[11px] text-[#98A2B3] hover:text-[#F4F6FA] flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal size={12} />
            <span>{tolerancePct}% max gap</span>
          </button>
        </div>

        {limitsOpen && (
          <div className="pt-2 hairline-t space-y-1.5">
            <div className="text-[10px] text-[#636E80]">Price protection tolerance</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: '0.5%', bps: 50 },
                { label: '1%', bps: 100 },
                { label: '2%', bps: 200 },
              ].map((opt) => {
                const active = settings.maxSpreadBps === opt.bps;
                return (
                  <button
                    key={opt.bps}
                    type="button"
                    onClick={() =>
                      onChangeSettings({
                        ...settings,
                        maxSpreadBps: opt.bps,
                        maxImpactBps: opt.bps,
                      })
                    }
                    className={`h-8 rounded-lg text-[11px] font-mono-num font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'status-pill-blue'
                        : 'bg-[#0D1118] text-[#98A2B3] hover:text-[#F4F6FA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Caution Recovery Box (Only when blocked) */}
        {isBlocked && activeVerdict && (
          <div className="rounded-xl status-pill-danger p-2.5 space-y-2">
            <div className="space-y-0.5">
              {activeVerdict.reasons.slice(0, 1).map((r) => {
                const warn = fmtGuardWarning(r);
                return (
                  <div key={r.code} className="text-[11px] space-y-0.5">
                    <div className="font-semibold">{warn.title}</div>
                    <div className="text-[10px] opacity-90">{warn.subtitle}</div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activeVerdict.suggestedMint &&
                activeVerdict.suggestedMint !== selectedMint && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAsset(detail?.asset.id ?? selectedAssetId, activeVerdict.suggestedMint!)
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#3B82F6] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Use Best Price
                  </button>
                )}
              {activeVerdict.suggestedClipUsd && (
                <button
                  type="button"
                  onClick={() => handleSelectUsdPreset(activeVerdict.suggestedClipUsd!)}
                  className="px-2.5 py-1 rounded-lg shade-pill text-[#F4F6FA] text-[11px] font-mono-num cursor-pointer"
                >
                  Lower to {fmtUsd(activeVerdict.suggestedClipUsd)}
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
              <span>I understand, continue anyway</span>
            </button>
          </div>
        )}
      </div>

      {/* Section 3: Primary Execute + Share Blink */}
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
                <span>Use Best Price</span>
              </button>
              <button
                type="button"
                onClick={() => setCautionAccepted(true)}
                className="w-full h-9 rounded-xl shade-btn-danger text-[12px] font-semibold cursor-pointer"
              >
                Continue Anyway
              </button>
            </div>
          ) : !cautionAccepted ? (
            <button
              type="button"
              onClick={() => setCautionAccepted(true)}
              className="w-full h-11 rounded-2xl shade-btn-danger text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldWarning size={16} weight="bold" />
              <span>Review Warning to {actionVerb} {displaySymbol}</span>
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
                  ? 'Confirming in Wallet'
                  : connected
                    ? `${actionVerb} ${displaySymbol}`
                    : `Connect Wallet to ${actionVerb} ${displaySymbol}`}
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
                ? 'Confirming in Wallet'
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
            <span>Share Blink</span>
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
              <span className="text-[14px] font-semibold text-[#F4F6FA]">Select Token</span>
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
                    {t === 'rwa' ? 'Stocks & Gold' : 'Solana Tokens'}
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {pickerItems.map((item) => {
                const check = fmtPriceCheck(item.spreadBps, settings.maxSpreadBps, direction);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      localSyncedClipRef.current = null;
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
                          {item.displaySymbol}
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
                          className={`text-[10px] font-medium ${
                            check.healthy ? 'text-[#22C55E]' : 'text-[#F87171]'
                          }`}
                        >
                          {check.label}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
              {pickerItems.length === 0 && (
                <div className="py-6 text-center text-[12px] text-[#636E80]">No tokens found</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
