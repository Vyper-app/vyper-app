import { describe, expect, it } from 'vitest';
import {
  auditSwapExecution,
  computeAllInFillCost,
  computeConstantProductImpactBps,
  computeLiquidityCliff,
  computeParitySpreadBps,
  computeSafeClipUsd,
  evaluateGuardrail,
  gradeSlippage,
  summarizeWalletAudit,
} from './math';
import { DEFAULT_GUARDRAIL_SETTINGS } from './types';

describe('Parity Spread Math', () => {
  it('computes positive premium in bps accurately', () => {
    const res = computeParitySpreadBps(157.84, 156.67);
    expect(res.direction).toBe('premium');
    expect(res.spreadBps).toBeCloseTo(74.7, 1);
    expect(res.absBps).toBeCloseTo(74.7, 1);
  });

  it('computes discount in bps accurately', () => {
    const res = computeParitySpreadBps(155.89, 156.67);
    expect(res.direction).toBe('discount');
    expect(res.spreadBps).toBeCloseTo(-49.8, 1);
  });

  it('marks near-zero spread within +-5 bps as parity', () => {
    const res = computeParitySpreadBps(100.03, 100.0);
    expect(res.direction).toBe('parity');
    expect(res.spreadBps).toBe(3);
  });

  it('handles invalid or zero prices gracefully', () => {
    const res = computeParitySpreadBps(0, 100);
    expect(res.spreadBps).toBe(0);
    expect(res.direction).toBe('parity');
  });
});

describe('Liquidity Cliff & All In Fill Math', () => {
  it('computes strictly increasing price impact across clip sizes', () => {
    const cliff = computeLiquidityCliff(500000, 25);
    expect(cliff).toHaveLength(5);
    for (let i = 1; i < cliff.length; i += 1) {
      expect(cliff[i].totalSlippageBps).toBeGreaterThan(cliff[i - 1].totalSlippageBps);
      expect(cliff[i].costUsd).toBeGreaterThan(cliff[i - 1].costUsd);
    }
  });

  it('uses live Jupiter quote impact when supplied for a bucket', () => {
    const cliff = computeLiquidityCliff(500000, 20, { 10000: 14.5 });
    const bucket = cliff.find((c) => c.clipUsd === 10000);
    expect(bucket?.source).toBe('jupiter');
    expect(bucket?.impactBps).toBe(14.5);
    expect(bucket?.totalSlippageBps).toBe(34.5);
  });

  it('computes constant product impact conservatively for thin reserves', () => {
    const thin = computeConstantProductImpactBps(25000, 50000, 25);
    const deep = computeConstantProductImpactBps(25000, 5000000, 25);
    expect(thin).toBeGreaterThan(4000);
    expect(deep).toBeLessThan(150);
  });

  it('computes all in buy fill cost combining premium, impact, and fee', () => {
    const res = computeAllInFillCost({
      clipUsd: 10000,
      poolPriceUsd: 100.5,
      referencePriceUsd: 100,
      impactBps: 15,
      feeBps: 25,
      direction: 'buy',
    });
    expect(res.spreadBps).toBe(50);
    expect(res.allInCostBps).toBe(90);
    expect(res.allInCostUsd).toBe(90);
    expect(res.effectiveFillPriceUsd).toBeCloseTo(100.902, 3);
  });

  it('credits a discount on buys against execution drag', () => {
    const res = computeAllInFillCost({
      clipUsd: 10000,
      poolPriceUsd: 99.5,
      referencePriceUsd: 100,
      impactBps: 10,
      feeBps: 20,
      direction: 'buy',
    });
    expect(res.spreadBps).toBe(-50);
    expect(res.allInCostBps).toBe(-20);
    expect(res.allInCostUsd).toBe(-20);
  });

  it('computes safe clip size bounded by impact cap', () => {
    const safe = computeSafeClipUsd(1000000, 50, 25);
    const resulting = computeConstantProductImpactBps(safe, 1000000, 25);
    expect(resulting).toBeLessThanOrEqual(50.5);
  });

  it('returns zero safe clip when pool reserve is zero', () => {
    expect(computeSafeClipUsd(0, 50, 25)).toBe(0);
  });
});

describe('Guardrail Evaluator', () => {
  it('passes when all spread, impact, holder, liquidity, and freshness checks pass', () => {
    const verdict = evaluateGuardrail({
      direction: 'buy',
      clipUsd: 2500,
      spreadBps: 12,
      impactBps: 18,
      liquidityUsd: 800000,
      top10HolderPct: 24,
      isStale: false,
      settings: DEFAULT_GUARDRAIL_SETTINGS,
    });
    expect(verdict.status).toBe('PASS');
    expect(verdict.reasons).toHaveLength(0);
  });

  it('blocks when parity premium breaches maxSpreadBps and suggests better issuer', () => {
    const verdict = evaluateGuardrail({
      direction: 'buy',
      clipUsd: 5000,
      spreadBps: 95,
      impactBps: 12,
      liquidityUsd: 400000,
      top10HolderPct: 18,
      isStale: false,
      settings: DEFAULT_GUARDRAIL_SETTINGS,
      betterIssuer: { symbol: 'NVDAon', mint: 'gEGt...', spreadBps: -8 },
    });
    expect(verdict.status).toBe('BLOCKED');
    expect(verdict.reasons.map((r) => r.code)).toContain('SPREAD_CAP');
    expect(verdict.suggestedIssuerSymbol).toBe('NVDAon');
  });

  it('blocks when top 10 holders, shallow liquidity, or impact cap fail', () => {
    const verdict = evaluateGuardrail({
      direction: 'buy',
      clipUsd: 30000,
      spreadBps: 10,
      impactBps: 180,
      liquidityUsd: 12000,
      top10HolderPct: 78,
      isStale: true,
      settings: DEFAULT_GUARDRAIL_SETTINGS,
    });
    expect(verdict.status).toBe('BLOCKED');
    expect(verdict.reasons.map((r) => r.code)).toEqual([
      'IMPACT_CAP',
      'CONCENTRATION_CAP',
      'MIN_LIQUIDITY',
      'STALE_FEED',
    ]);
    expect(verdict.suggestedClipUsd).not.toBeNull();
    expect(verdict.suggestedClipUsd!).toBeLessThan(30000);
  });

  it('blocks sells when selling at an excessive discount below fair value', () => {
    const verdict = evaluateGuardrail({
      direction: 'sell',
      clipUsd: 1000,
      spreadBps: -85,
      impactBps: 10,
      liquidityUsd: 400000,
      top10HolderPct: 10,
      isStale: false,
      settings: DEFAULT_GUARDRAIL_SETTINGS,
    });
    expect(verdict.status).toBe('BLOCKED');
    expect(verdict.reasons[0].code).toBe('SPREAD_CAP');
  });
});

describe('Execution Quality Audit Math', () => {
  it('detects adverse buy slippage and candle confidence band', () => {
    const swap = auditSwapExecution({
      id: 's1',
      txHash: 'tx1',
      blockTimestamp: '2026-12-01T22:00:00Z',
      kind: 'buy',
      poolAddress: 'pool1',
      dexId: 'raydium',
      dexName: 'Raydium',
      tokenMint: 'mint1',
      tokenSymbol: 'TOKEN',
      tokenLogoUrl: null,
      counterSymbol: 'USDC',
      tokenAmount: 1000,
      volumeUsd: 1020,
      executedPriceUsd: 1.02,
      candleOpenUsd: 1.0,
      candleHighUsd: 1.01,
      candleLowUsd: 0.99,
      candleCloseUsd: 1.0,
      isAnomalous: false,
    });
    expect(swap.benchmarkMidUsd).toBe(1.0);
    expect(swap.slippageBps).toBe(200);
    expect(swap.minSlippageBps).toBeCloseTo(99, 1);
    expect(swap.maxSlippageBps).toBeCloseTo(303, 1);
    expect(swap.hiddenCostUsd).toBe(20.4);
    expect(swap.grade).toBe('D');
  });

  it('detects adverse sell slippage when selling below market mid', () => {
    const swap = auditSwapExecution({
      id: 's2',
      txHash: 'tx2',
      blockTimestamp: '2026-12-01T22:05:00Z',
      kind: 'sell',
      poolAddress: 'pool1',
      dexId: 'meteora',
      dexName: 'Meteora',
      tokenMint: 'mint1',
      tokenSymbol: 'TOKEN',
      tokenLogoUrl: null,
      counterSymbol: 'USDC',
      tokenAmount: 1000,
      volumeUsd: 960,
      executedPriceUsd: 0.96,
      candleOpenUsd: 1.0,
      candleHighUsd: 1.005,
      candleLowUsd: 0.995,
      candleCloseUsd: 1.0,
      isAnomalous: true,
    });
    expect(swap.slippageBps).toBe(400);
    expect(swap.likelySandwiched).toBe(true);
    expect(swap.grade).toBe('F');
    expect(swap.hiddenCostUsd).toBe(38.4);
  });

  it('does not invent hidden tax when execution beats benchmark mid', () => {
    const swap = auditSwapExecution({
      id: 's3',
      txHash: 'tx3',
      blockTimestamp: '2026-12-01T22:10:00Z',
      kind: 'buy',
      poolAddress: 'pool1',
      dexId: 'orca',
      dexName: 'Orca',
      tokenMint: 'mint1',
      tokenSymbol: 'TOKEN',
      tokenLogoUrl: null,
      counterSymbol: 'USDC',
      tokenAmount: 100,
      volumeUsd: 998,
      executedPriceUsd: 9.98,
      candleOpenUsd: 10,
      candleHighUsd: 10.02,
      candleLowUsd: 9.98,
      candleCloseUsd: 10,
      isAnomalous: false,
    });
    expect(swap.slippageBps).toBe(-20);
    expect(swap.hiddenCostUsd).toBe(0);
    expect(swap.grade).toBe('A');
  });

  it('assigns deterministic grades A through F', () => {
    expect(gradeSlippage(12, false)).toBe('A');
    expect(gradeSlippage(50, false)).toBe('B');
    expect(gradeSlippage(120, false)).toBe('C');
    expect(gradeSlippage(240, false)).toBe('D');
    expect(gradeSlippage(350, false)).toBe('F');
    expect(gradeSlippage(10, true)).toBe('F');
  });

  it('handles unmatched candle gracefully without fabricating slippage', () => {
    const swap = auditSwapExecution({
      id: 's4',
      txHash: 'tx4',
      blockTimestamp: '2026-12-01T22:15:00Z',
      kind: 'buy',
      poolAddress: 'pool1',
      dexId: 'orca',
      dexName: 'Orca',
      tokenMint: 'mint1',
      tokenSymbol: 'TOKEN',
      tokenLogoUrl: null,
      counterSymbol: 'USDC',
      tokenAmount: 50,
      volumeUsd: 500,
      executedPriceUsd: 10,
      candleOpenUsd: null,
      candleHighUsd: null,
      candleLowUsd: null,
      candleCloseUsd: null,
      isAnomalous: false,
    });
    expect(swap.hasCandleMatch).toBe(false);
    expect(swap.slippageBps).toBe(0);
    expect(swap.hiddenCostUsd).toBe(0);
  });

  it('aggregates wallet audit metrics and dex breakdown accurately', () => {
    const s1 = auditSwapExecution({
      id: '1',
      txHash: 't1',
      blockTimestamp: '2026-12-01T22:00:00Z',
      kind: 'buy',
      poolAddress: 'p1',
      dexId: 'raydium',
      dexName: 'Raydium',
      tokenMint: 'm1',
      tokenSymbol: 'AAA',
      tokenLogoUrl: null,
      counterSymbol: 'USDC',
      tokenAmount: 10,
      volumeUsd: 1000,
      executedPriceUsd: 101,
      candleOpenUsd: 100,
      candleHighUsd: 100.2,
      candleLowUsd: 99.8,
      candleCloseUsd: 100,
      isAnomalous: false,
    });
    const s2 = auditSwapExecution({
      id: '2',
      txHash: 't2',
      blockTimestamp: '2026-12-01T22:01:00Z',
      kind: 'buy',
      poolAddress: 'p2',
      dexId: 'meteora',
      dexName: 'Meteora',
      tokenMint: 'm2',
      tokenSymbol: 'BBB',
      tokenLogoUrl: null,
      counterSymbol: 'USDC',
      tokenAmount: 10,
      volumeUsd: 3000,
      executedPriceUsd: 100.1,
      candleOpenUsd: 100,
      candleHighUsd: 100.2,
      candleLowUsd: 99.8,
      candleCloseUsd: 100,
      isAnomalous: false,
    });
    const summary = summarizeWalletAudit([s1, s2]);
    expect(summary.totalVolumeUsd).toBe(4000);
    expect(summary.totalHiddenSlippageUsd).toBe(13);
    expect(summary.avgDragBps).toBe(32.5);
    expect(summary.dexBreakdown[0].dexName).toBe('Meteora');
  });
});
