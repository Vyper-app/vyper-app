import type {
  AuditGrade,
  AuditedSwap,
  DexBreakdownRow,
  GuardrailReason,
  GuardrailSettings,
  GuardrailVerdict,
  LiquidityCliffPoint,
  MathFormulaStep,
  ParitySpread,
} from './types';

export const STANDARD_CLIP_BUCKETS_USD = [500, 2500, 10000, 25000, 50000] as const;

export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function inferDexFeeBps(dexId: string): number {
  const normalized = dexId.toLowerCase();
  if (normalized.includes('meteora')) return 20;
  if (normalized.includes('clmm')) return 25;
  if (normalized.includes('orca')) return 30;
  if (normalized.includes('pumpswap')) return 25;
  if (normalized.includes('raydium')) return 25;
  return 30;
}

export function computeParitySpreadBps(
  solanaPriceUsd: number,
  referencePriceUsd: number
): ParitySpread {
  if (
    !Number.isFinite(solanaPriceUsd) ||
    !Number.isFinite(referencePriceUsd) ||
    solanaPriceUsd <= 0 ||
    referencePriceUsd <= 0
  ) {
    return {
      spreadBps: 0,
      spreadPct: 0,
      direction: 'parity',
      absBps: 0,
    };
  }

  const spreadPct = ((solanaPriceUsd - referencePriceUsd) / referencePriceUsd) * 100;
  const spreadBps = roundTo(spreadPct * 100, 1);
  const absBps = roundTo(Math.abs(spreadBps), 1);

  let direction: ParitySpread['direction'] = 'parity';
  if (spreadBps > 5) direction = 'premium';
  else if (spreadBps < -5) direction = 'discount';

  return {
    spreadBps,
    spreadPct: roundTo(spreadPct, 4),
    direction,
    absBps,
  };
}

export function computeConstantProductImpactBps(
  clipUsd: number,
  reserveUsd: number,
  feeBps = 25
): number {
  if (!Number.isFinite(clipUsd) || clipUsd <= 0) return roundTo(feeBps, 1);
  if (!Number.isFinite(reserveUsd) || reserveUsd <= 0) return 5000;

  // Pool TVL typically holds two sides; single-side effective depth is ~50% of total reserve USD.
  const effectiveQuoteReserve = Math.max(reserveUsd * 0.5, 1);
  const impactRatio = clipUsd / (effectiveQuoteReserve + clipUsd);
  const impactBps = impactRatio * 10000;
  return roundTo(Math.min(impactBps + feeBps, 9500), 1);
}

export function computeAllInFillCost(params: {
  clipUsd: number;
  poolPriceUsd: number;
  referencePriceUsd: number;
  impactBps: number;
  feeBps: number;
  direction?: 'buy' | 'sell';
  sourceLabel?: string;
}): {
  spreadBps: number;
  impactBps: number;
  feeBps: number;
  allInCostBps: number;
  allInCostUsd: number;
  effectiveFillPriceUsd: number;
  mathStep: MathFormulaStep;
} {
  const {
    clipUsd,
    poolPriceUsd,
    referencePriceUsd,
    impactBps,
    feeBps,
    direction = 'buy',
    sourceLabel = 'CoinGecko Pool + Reference Feed',
  } = params;

  const spread = computeParitySpreadBps(poolPriceUsd, referencePriceUsd);
  const safeImpact = Math.max(0, Number.isFinite(impactBps) ? impactBps : 0);
  const safeFee = Math.max(0, Number.isFinite(feeBps) ? feeBps : 0);

  // Buying above fair value costs positive spreadBps; buying below fair value offsets execution drag.
  // Selling below fair value costs (-spreadBps); selling above fair value offsets drag.
  const fairValuePenaltyBps = direction === 'buy' ? spread.spreadBps : -spread.spreadBps;
  const allInCostBps = roundTo(fairValuePenaltyBps + safeImpact + safeFee, 1);
  const allInCostUsd = roundTo((clipUsd * allInCostBps) / 10000, 2);

  const effectiveFillPriceUsd =
    poolPriceUsd > 0
      ? roundTo(
          direction === 'buy'
            ? poolPriceUsd * (1 + (safeImpact + safeFee) / 10000)
            : poolPriceUsd * (1 - (safeImpact + safeFee) / 10000),
          6
        )
      : 0;

  const mathStep: MathFormulaStep = {
    label: 'All In Execution Cost',
    formula: 'All In bps = Fair Value Penalty bps + Price Impact bps + Pool Fee bps',
    inputs: {
      clipUsd: roundTo(clipUsd, 2),
      poolPriceUsd: roundTo(poolPriceUsd, 4),
      referencePriceUsd: roundTo(referencePriceUsd, 4),
      fairValuePenaltyBps: roundTo(fairValuePenaltyBps, 1),
      impactBps: roundTo(safeImpact, 1),
      feeBps: roundTo(safeFee, 1),
    },
    result: `${allInCostBps} bps ($${allInCostUsd})`,
    source: sourceLabel,
  };

  return {
    spreadBps: spread.spreadBps,
    impactBps: roundTo(safeImpact, 1),
    feeBps: roundTo(safeFee, 1),
    allInCostBps,
    allInCostUsd,
    effectiveFillPriceUsd,
    mathStep,
  };
}

export function computeLiquidityCliff(
  reserveUsd: number,
  feeBps = 25,
  liveQuotesByClip?: Record<number, number>
): LiquidityCliffPoint[] {
  return STANDARD_CLIP_BUCKETS_USD.map((clipUsd) => {
    const liveImpact = liveQuotesByClip?.[clipUsd];
    const hasLive = typeof liveImpact === 'number' && Number.isFinite(liveImpact) && liveImpact >= 0;
    const totalSlippageBps = hasLive
      ? roundTo(liveImpact + feeBps, 1)
      : computeConstantProductImpactBps(clipUsd, reserveUsd, feeBps);
    const impactBps = roundTo(Math.max(0, totalSlippageBps - feeBps), 1);

    return {
      clipUsd,
      impactBps,
      feeBps: roundTo(feeBps, 1),
      totalSlippageBps,
      costUsd: roundTo((clipUsd * totalSlippageBps) / 10000, 2),
      source: hasLive ? 'jupiter' : 'pool_model',
    };
  });
}

export function computeSafeClipUsd(
  reserveUsd: number,
  maxImpactBps: number,
  feeBps = 25
): number {
  if (!Number.isFinite(reserveUsd) || reserveUsd <= 0) return 0;
  const netBudgetBps = Math.max(1, maxImpactBps - feeBps);
  const ratio = netBudgetBps / 10000;
  if (ratio >= 0.9) return roundTo(reserveUsd * 0.45, 0);
  const effectiveReserve = reserveUsd * 0.5;
  const safeClip = (effectiveReserve * ratio) / (1 - ratio);
  return roundTo(Math.max(50, safeClip), 0);
}

export function evaluateGuardrail(params: {
  direction: 'buy' | 'sell';
  clipUsd: number;
  spreadBps: number;
  impactBps: number;
  feeBps?: number;
  liquidityUsd: number;
  top10HolderPct: number | null;
  isStale: boolean;
  settings: GuardrailSettings;
  betterIssuer?: { symbol: string; mint: string; spreadBps: number } | null;
}): GuardrailVerdict {
  const {
    direction,
    clipUsd,
    spreadBps,
    impactBps,
    feeBps = 25,
    liquidityUsd,
    top10HolderPct,
    isStale,
    settings,
    betterIssuer,
  } = params;

  const reasons: GuardrailReason[] = [];
  const adverseSpread = direction === 'buy' ? spreadBps : -spreadBps;

  if (adverseSpread > settings.maxSpreadBps) {
    reasons.push({
      code: 'SPREAD_CAP',
      label: 'Parity Premium Exceeded',
      detail: `${roundTo(adverseSpread, 1)} bps vs cap ${settings.maxSpreadBps} bps`,
      severity: 'block',
    });
  }

  if (impactBps > settings.maxImpactBps) {
    reasons.push({
      code: 'IMPACT_CAP',
      label: 'Liquidity Cliff Reached',
      detail: `${roundTo(impactBps, 1)} bps vs cap ${settings.maxImpactBps} bps`,
      severity: 'block',
    });
  }

  if (top10HolderPct !== null && top10HolderPct > settings.maxTop10Pct) {
    reasons.push({
      code: 'CONCENTRATION_CAP',
      label: 'Top 10 Holder Concentration',
      detail: `${roundTo(top10HolderPct, 1)}% vs cap ${settings.maxTop10Pct}%`,
      severity: 'block',
    });
  }

  if (liquidityUsd < settings.minLiquidityUsd) {
    reasons.push({
      code: 'MIN_LIQUIDITY',
      label: 'Shallow Pool Depth',
      detail: `$${Math.round(liquidityUsd).toLocaleString('en-US')} vs floor $${Math.round(settings.minLiquidityUsd).toLocaleString('en-US')}`,
      severity: 'block',
    });
  }

  if (settings.blockStale && isStale) {
    reasons.push({
      code: 'STALE_FEED',
      label: 'Stale Pool Activity',
      detail: 'No recent trades inside freshness window',
      severity: 'block',
    });
  }

  const safeClip = computeSafeClipUsd(liquidityUsd, settings.maxImpactBps, feeBps);
  const suggestedClipUsd =
    impactBps > settings.maxImpactBps && safeClip < clipUsd ? safeClip : null;

  const hasBetterIssuer =
    betterIssuer &&
    ((direction === 'buy' && betterIssuer.spreadBps + 3 < spreadBps) ||
      (direction === 'sell' && betterIssuer.spreadBps - 3 > spreadBps));

  return {
    status: reasons.length > 0 ? 'BLOCKED' : 'PASS',
    reasons,
    suggestedClipUsd,
    suggestedIssuerSymbol: hasBetterIssuer ? betterIssuer.symbol : null,
    suggestedMint: hasBetterIssuer ? betterIssuer.mint : null,
  };
}

export function gradeSlippage(slippageBps: number, isAnomalous: boolean): AuditGrade {
  if (isAnomalous || slippageBps > 300) return 'F';
  if (slippageBps <= 25) return 'A';
  if (slippageBps <= 75) return 'B';
  if (slippageBps <= 150) return 'C';
  return 'D';
}

export function auditSwapExecution(params: {
  id: string;
  txHash: string;
  blockTimestamp: string;
  kind: 'buy' | 'sell';
  poolAddress: string;
  dexId: string;
  dexName: string;
  tokenMint: string;
  tokenSymbol: string;
  tokenLogoUrl: string | null;
  counterSymbol: string;
  tokenAmount: number;
  volumeUsd: number;
  executedPriceUsd: number;
  candleOpenUsd: number | null;
  candleHighUsd: number | null;
  candleLowUsd: number | null;
  candleCloseUsd: number | null;
  isAnomalous: boolean;
}): AuditedSwap {
  const {
    executedPriceUsd,
    candleOpenUsd,
    candleHighUsd,
    candleLowUsd,
    candleCloseUsd,
    kind,
    volumeUsd,
    isAnomalous,
  } = params;

  const hasCandle =
    candleHighUsd !== null &&
    candleLowUsd !== null &&
    candleHighUsd > 0 &&
    candleLowUsd > 0 &&
    candleHighUsd >= candleLowUsd;

  const open = hasCandle ? (candleOpenUsd ?? candleLowUsd!) : executedPriceUsd;
  const close = hasCandle ? (candleCloseUsd ?? candleHighUsd!) : executedPriceUsd;
  const low = hasCandle ? candleLowUsd! : executedPriceUsd;
  const high = hasCandle ? candleHighUsd! : executedPriceUsd;

  const benchmarkMidUsd = hasCandle ? (low + high) / 2 : executedPriceUsd;

  const calcSlip = (bench: number) => {
    if (!Number.isFinite(bench) || bench <= 0 || !Number.isFinite(executedPriceUsd)) return 0;
    return kind === 'buy'
      ? ((executedPriceUsd - bench) / bench) * 10000
      : ((bench - executedPriceUsd) / bench) * 10000;
  };

  const slippageBps = roundTo(calcSlip(benchmarkMidUsd), 1);
  const boundA = calcSlip(high);
  const boundB = calcSlip(low);
  const minSlippageBps = roundTo(Math.min(boundA, boundB), 1);
  const maxSlippageBps = roundTo(Math.max(boundA, boundB), 1);

  // Negative slippage represents favorable execution; hidden tax aggregates adverse execution cost.
  const adverseBps = Math.max(0, slippageBps);
  const hiddenCostUsd = roundTo((volumeUsd * adverseBps) / 10000, 2);
  const likelySandwiched = isAnomalous || slippageBps > 250;
  const grade = gradeSlippage(slippageBps, isAnomalous);

  return {
    id: params.id,
    txHash: params.txHash,
    blockTimestamp: params.blockTimestamp,
    kind,
    poolAddress: params.poolAddress,
    dexId: params.dexId,
    dexName: params.dexName,
    tokenMint: params.tokenMint,
    tokenSymbol: params.tokenSymbol,
    tokenLogoUrl: params.tokenLogoUrl,
    counterSymbol: params.counterSymbol,
    tokenAmount: params.tokenAmount,
    volumeUsd: roundTo(volumeUsd, 2),
    executedPriceUsd,
    benchmarkMidUsd,
    candleLowUsd: low,
    candleHighUsd: high,
    candleOpenUsd: open,
    candleCloseUsd: close,
    slippageBps,
    minSlippageBps,
    maxSlippageBps,
    hiddenCostUsd,
    isAnomalous,
    likelySandwiched,
    grade,
    hasCandleMatch: hasCandle,
  };
}

export function summarizeWalletAudit(swaps: AuditedSwap[]): {
  totalVolumeUsd: number;
  totalHiddenSlippageUsd: number;
  avgDragBps: number;
  anomalousCount: number;
  gradeDistribution: Record<AuditGrade, number>;
  dexBreakdown: DexBreakdownRow[];
} {
  const gradeDistribution: Record<AuditGrade, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  const dexMap = new Map<
    string,
    { dexName: string; count: number; volumeUsd: number; weightedBps: number; hiddenCostUsd: number }
  >();

  let totalVolumeUsd = 0;
  let totalHiddenSlippageUsd = 0;
  let weightedSlippageSum = 0;
  let anomalousCount = 0;

  for (const s of swaps) {
    gradeDistribution[s.grade] += 1;
    if (s.likelySandwiched || s.isAnomalous) anomalousCount += 1;
    totalVolumeUsd += s.volumeUsd;
    totalHiddenSlippageUsd += s.hiddenCostUsd;
    weightedSlippageSum += Math.max(0, s.slippageBps) * s.volumeUsd;

    const cur = dexMap.get(s.dexName) ?? {
      dexName: s.dexName,
      count: 0,
      volumeUsd: 0,
      weightedBps: 0,
      hiddenCostUsd: 0,
    };
    cur.count += 1;
    cur.volumeUsd += s.volumeUsd;
    cur.weightedBps += Math.max(0, s.slippageBps) * s.volumeUsd;
    cur.hiddenCostUsd += s.hiddenCostUsd;
    dexMap.set(s.dexName, cur);
  }

  const avgDragBps = totalVolumeUsd > 0 ? roundTo(weightedSlippageSum / totalVolumeUsd, 1) : 0;

  const dexBreakdown: DexBreakdownRow[] = Array.from(dexMap.values())
    .map((d) => ({
      dexName: d.dexName,
      count: d.count,
      volumeUsd: roundTo(d.volumeUsd, 2),
      avgDragBps: d.volumeUsd > 0 ? roundTo(d.weightedBps / d.volumeUsd, 1) : 0,
      hiddenCostUsd: roundTo(d.hiddenCostUsd, 2),
    }))
    .sort((a, b) => b.volumeUsd - a.volumeUsd);

  return {
    totalVolumeUsd: roundTo(totalVolumeUsd, 2),
    totalHiddenSlippageUsd: roundTo(totalHiddenSlippageUsd, 2),
    avgDragBps,
    anomalousCount,
    gradeDistribution,
    dexBreakdown,
  };
}
