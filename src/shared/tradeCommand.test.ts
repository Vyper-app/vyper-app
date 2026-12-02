import { describe, expect, it } from 'vitest';
import type { ParityAssetSummary } from './types';
import { parseTradeCommand } from './tradeCommand';

function makeMockAsset(params: {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  mint?: string;
}): ParityAssetSummary {
  const mint = params.mint ?? `${params.id}_mint`;
  return {
    id: params.id,
    kind: 'rwa',
    assetType: 'stock',
    symbol: params.symbol,
    displaySymbol: params.symbol,
    name: params.name,
    logoUrl: null,
    referencePriceUsd: params.priceUsd,
    referenceSource: 'Reference',
    referenceUpdatedAt: '2026-12-02T00:00:00Z',
    marketHoursState: 'open',
    nextMarketEventTs: null,
    bestIssuer: {
      coinId: params.id,
      symbol: `${params.symbol}x`,
      name: params.name,
      issuerName: 'xStocks',
      mint,
      logoUrl: null,
      bestPoolAddress: null,
      bestDexId: null,
      bestDexName: null,
      priceUsd: params.priceUsd,
      liquidityUsd: 500_000,
      volume24hUsd: 250_000,
      spreadBps: -15,
      estimatedImpactBps: 5,
      allInCostBps: 10,
      allInCostUsd: 1,
      top10HolderPct: 30,
      pools: [],
    },
    issuers: [],
    priceChange24hPct: 1.2,
    totalSolanaLiquidityUsd: 500_000,
    totalSolanaVolume24hUsd: 250_000,
    spreadBps: -15,
  };
}

const MARKETS: ParityAssetSummary[] = [
  makeMockAsset({ id: 'nvidia', symbol: 'NVDA', name: 'Nvidia', priceUsd: 150 }),
  makeMockAsset({ id: 'tesla', symbol: 'TSLA', name: 'Tesla', priceUsd: 250 }),
  makeMockAsset({ id: 'spdr-s-p-500-etf-trust', symbol: 'SPY', name: 'SPDR S&P 500 ETF', priceUsd: 600 }),
  makeMockAsset({ id: 'gold', symbol: 'XAU', name: 'Gold', priceUsd: 2650 }),
  makeMockAsset({
    id: 'So11111111111111111111111111111111111111112',
    symbol: 'SOL',
    name: 'Wrapped SOL',
    priceUsd: 80,
    mint: 'So11111111111111111111111111111111111111112',
  }),
];

describe('parseTradeCommand', () => {
  it('parses deals shortcut', () => {
    expect(parseTradeCommand('deals', MARKETS, 80)).toEqual({ type: 'deals' });
    expect(parseTradeCommand('DISCOUNT', MARKETS, 80)).toEqual({ type: 'deals' });
  });

  it('parses buy in SOL cleanly', () => {
    const res = parseTradeCommand('buy 1.5 sol nvda', MARKETS, 80);
    expect(res).toMatchObject({
      type: 'trade',
      direction: 'buy',
      payCurrency: 'SOL',
      clipUsd: 120,
      inputAmount: 1.5,
      inputUnitLabel: 'SOL',
    });
    if (res?.type === 'trade') {
      expect(res.asset.displaySymbol).toBe('NVDA');
    }
  });

  it('parses buy in USDC with dollar sign or keyword and alias match', () => {
    const res1 = parseTradeCommand('buy $250 sp500', MARKETS, 80);
    expect(res1).toMatchObject({
      type: 'trade',
      direction: 'buy',
      payCurrency: 'USDC',
      clipUsd: 250,
    });
    if (res1?.type === 'trade') expect(res1.asset.displaySymbol).toBe('SPY');

    const res2 = parseTradeCommand('buy 500 usdc of gold', MARKETS, 80);
    expect(res2).toMatchObject({
      type: 'trade',
      direction: 'buy',
      payCurrency: 'USDC',
      clipUsd: 500,
    });
    if (res2?.type === 'trade') expect(res2.asset.displaySymbol).toBe('XAU');
  });

  it('parses sell quantity vs dollar value and target currency', () => {
    const sellQty = parseTradeCommand('sell 2 nvda for sol', MARKETS, 80);
    expect(sellQty).toMatchObject({
      type: 'trade',
      direction: 'sell',
      payCurrency: 'SOL',
      clipUsd: 300,
      inputAmount: 2,
      inputUnitLabel: 'NVDA',
    });

    const sellUsd = parseTradeCommand('sell $500 tsla', MARKETS, 80);
    expect(sellUsd).toMatchObject({
      type: 'trade',
      direction: 'sell',
      payCurrency: 'USDC',
      clipUsd: 500,
      inputUnitLabel: 'USD',
    });
  });

  it('prevents SOL->SOL self-swap when buying SOL', () => {
    const res = parseTradeCommand('buy 1 sol sol', MARKETS, 80);
    expect(res).toMatchObject({
      type: 'trade',
      direction: 'buy',
      payCurrency: 'USDC',
    });
  });

  it('returns null for normal ticker search or wallet addresses', () => {
    expect(parseTradeCommand('nvda', MARKETS, 80)).toBeNull();
    expect(
      parseTradeCommand('Hasda78TSaT9bjiPxDBvP4GpohFpP3TDTaJEcCYK5kyN', MARKETS, 80)
    ).toBeNull();
  });
});
