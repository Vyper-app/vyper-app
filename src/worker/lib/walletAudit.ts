import type {
  AuditedSwap,
  MathFormulaStep,
  WalletAuditResponse,
  WalletHolding,
  WalletPortfolioResponse,
} from '@shared/types';
import {
  auditSwapExecution,
  computeConstantProductImpactBps,
  computeParitySpreadBps,
  roundTo,
  summarizeWalletAudit,
} from '@shared/math';
import {
  cgFetch,
  type CgOhlcvResponse,
  type CgTradeResource,
  type CgWalletBalancesResponse,
  type CgWalletPnlResponse,
} from './coingecko';
import { SOL_MINT, USDC_MINT } from './jupiter';
import { fetchReferenceQuote } from './reference';
import { formatDexName, MINT_TO_RWA_ID, parseNum } from './rwaCatalog';
import {
  getStaticLogo,
  resolveTokenMetadataBatch,
  sanitizeLogoUrl,
} from './tokenLogos';

const STABLE_MINTS = new Set([
  USDC_MINT,
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
]);

export async function fetchWalletPortfolio(
  apiKey: string,
  address: string,
  label: string | null = null
): Promise<WalletPortfolioResponse> {
  const [balResp, pnlResp] = await Promise.all([
    cgFetch<CgWalletBalancesResponse>(
      `/onchain/wallets/${encodeURIComponent(address)}/balances?networks=solana`,
      { apiKey, ttlSeconds: 20 }
    ).catch(() => null),
    cgFetch<CgWalletPnlResponse>(
      `/onchain/wallets/${encodeURIComponent(address)}/pnl?networks=solana`,
      { apiKey, ttlSeconds: 30 }
    ).catch(() => null),
  ]);

  const balAttr = balResp?.data?.attributes;
  const pnlAttr = pnlResp?.data?.attributes;

  const rawBalances = balAttr?.balances ?? [];
  const sorted = [...rawBalances]
    .filter((b) => parseNum(b.value_usd) >= 0.01)
    .sort((a, b) => parseNum(b.value_usd) - parseNum(a.value_usd))
    .slice(0, 32);

  // Fetch reference prices for RWA holdings + batch resolve all missing token logos in 0-1 calls
  const uniqueRwaIds = new Set<string>();
  const unresolvedLogoMints: string[] = [];
  const coinIdByMint = new Map<string, string>();

  for (const b of sorted) {
    const rwa = MINT_TO_RWA_ID.get(b.address);
    if (rwa) uniqueRwaIds.add(rwa.rwaId);
    if (b.coingecko_coin_id) coinIdByMint.set(b.address, b.coingecko_coin_id);
    if (!getStaticLogo(b.address, b.coingecko_coin_id) && !sanitizeLogoUrl(b.logo_url)) {
      unresolvedLogoMints.push(b.address);
    }
  }

  const refByRwaId = new Map<string, number>();
  const [resolvedMeta] = await Promise.all([
    unresolvedLogoMints.length > 0
      ? resolveTokenMetadataBatch(apiKey, unresolvedLogoMints, coinIdByMint)
      : Promise.resolve(new Map()),
    Promise.all(
      Array.from(uniqueRwaIds).map(async (rwaId) => {
        const ref = await fetchReferenceQuote(rwaId, 0);
        if (ref.priceUsd > 0) refByRwaId.set(rwaId, ref.priceUsd);
      })
    ),
  ]);

  const holdings: WalletHolding[] = sorted.map((b) => {
    const priceUsd = parseNum(b.price_usd);
    const valueUsd = parseNum(b.value_usd);
    const liquidityUsd = parseNum(b.total_reserve_in_usd);
    const rwaMatch = MINT_TO_RWA_ID.get(b.address);
    const refPriceUsd = rwaMatch ? refByRwaId.get(rwaMatch.rwaId) ?? null : null;
    const spreadBps =
      refPriceUsd && priceUsd > 0
        ? computeParitySpreadBps(priceUsd, refPriceUsd).spreadBps
        : null;
    const liquidationCostBps =
      liquidityUsd > 0 ? computeConstantProductImpactBps(valueUsd, liquidityUsd, 25) : 0;

    return {
      mint: b.address,
      symbol: b.symbol,
      name: b.name,
      logoUrl:
        getStaticLogo(b.address, b.coingecko_coin_id) ??
        sanitizeLogoUrl(b.logo_url) ??
        resolvedMeta.get(b.address)?.logoUrl ??
        null,
      balance: parseNum(b.balance),
      priceUsd,
      valueUsd: roundTo(valueUsd, 2),
      priceChange24hPct: parseNum(b.h24_price_change_percentage),
      liquidityUsd: roundTo(liquidityUsd, 2),
      kind: rwaMatch ? 'rwa' : 'crypto',
      rwaId: rwaMatch?.rwaId ?? null,
      issuerName: rwaMatch?.issuer.issuerName ?? null,
      referencePriceUsd: refPriceUsd,
      spreadBps,
      liquidationCostBps,
    };
  });

  return {
    address,
    label,
    totalValueUsd: roundTo(parseNum(balAttr?.total_value_usd), 2),
    realizedPnlUsd: roundTo(parseNum(pnlAttr?.total_realized_pnl_usd), 2),
    unrealizedPnlUsd: roundTo(parseNum(pnlAttr?.total_unrealized_pnl_usd), 2),
    holdingsCount: balAttr?.total_holdings ?? holdings.length,
    holdings,
    updatedAt: new Date().toISOString(),
  };
}

function chooseTargetSide(attr: CgTradeResource['attributes']): {
  tokenMint: string;
  counterMint: string;
  tokenAmount: number;
  executedPriceUsd: number;
  kind: 'buy' | 'sell';
} {
  const fromMint = attr.from_token_address;
  const toMint = attr.to_token_address;
  const fromAmt = parseNum(attr.from_token_amount);
  const toAmt = parseNum(attr.to_token_amount);
  const fromPrice = parseNum(attr.price_from_in_usd);
  const toPrice = parseNum(attr.price_to_in_usd);

  const fromBase = STABLE_MINTS.has(fromMint) || fromMint === SOL_MINT;
  const toBase = STABLE_MINTS.has(toMint) || toMint === SOL_MINT;

  if (fromBase && !toBase) {
    return {
      tokenMint: toMint,
      counterMint: fromMint,
      tokenAmount: toAmt,
      executedPriceUsd: toPrice,
      kind: 'buy',
    };
  }
  if (!fromBase && toBase) {
    return {
      tokenMint: fromMint,
      counterMint: toMint,
      tokenAmount: fromAmt,
      executedPriceUsd: fromPrice,
      kind: 'sell',
    };
  }

  // Fallback to CoinGecko's trade kind
  if (attr.kind === 'buy') {
    return {
      tokenMint: toMint,
      counterMint: fromMint,
      tokenAmount: toAmt,
      executedPriceUsd: toPrice,
      kind: 'buy',
    };
  }
  return {
    tokenMint: fromMint,
    counterMint: toMint,
    tokenAmount: fromAmt,
    executedPriceUsd: fromPrice,
    kind: 'sell',
  };
}

export async function fetchWalletAudit(
  apiKey: string,
  address: string
): Promise<WalletAuditResponse> {
  const [tradesResp, pnlResp] = await Promise.all([
    cgFetch<{ data: CgTradeResource[] }>(
      `/onchain/networks/solana/wallets/${encodeURIComponent(address)}/trades`,
      { apiKey, ttlSeconds: 20 }
    ).catch(() => ({ data: [] })),
    cgFetch<CgWalletPnlResponse>(
      `/onchain/wallets/${encodeURIComponent(address)}/pnl?networks=solana`,
      { apiKey, ttlSeconds: 30 }
    ).catch(() => null),
  ]);

  const rawTrades = (tradesResp.data ?? []).slice(0, 28);
  const pnlAttr = pnlResp?.data?.attributes;

  // Map token symbols from pnl token_stats if available
  const symbolByMint = new Map<string, string>();
  symbolByMint.set(USDC_MINT, 'USDC');
  symbolByMint.set(SOL_MINT, 'SOL');
  symbolByMint.set('Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'USDT');
  for (const entry of MINT_TO_RWA_ID.entries()) {
    symbolByMint.set(entry[0], entry[1].issuer.symbol);
  }
  for (const stat of pnlAttr?.token_stats ?? []) {
    if (stat.address && stat.symbol) {
      symbolByMint.set(stat.address, stat.symbol);
    }
  }

  // Batch-resolve symbol and logo URL across all unique traded mints (static instant + 24h edge-cached batch)
  const targetSides = rawTrades.map((t) => ({ raw: t, side: chooseTargetSide(t.attributes) }));
  const uniqueTargetMints = Array.from(
    new Set(targetSides.map((x) => x.side.tokenMint))
  ).slice(0, 30);

  const resolvedMeta = await resolveTokenMetadataBatch(apiKey, uniqueTargetMints);
  const logoByMint = new Map<string, string>();
  for (const [mint, meta] of resolvedMeta.entries()) {
    if (meta.symbol && !symbolByMint.has(mint)) {
      symbolByMint.set(mint, meta.symbol);
    }
    if (meta.logoUrl) {
      logoByMint.set(mint, meta.logoUrl);
    }
  }

  // Group trades by pool and grab 1-minute OHLCV around latest trade timestamp
  const poolMaxTs = new Map<string, number>();
  for (const { raw } of targetSides) {
    const ts = Math.floor(new Date(raw.attributes.block_timestamp).getTime() / 1000);
    const prev = poolMaxTs.get(raw.attributes.pool_address) ?? 0;
    if (ts > prev) poolMaxTs.set(raw.attributes.pool_address, ts);
  }

  const uniquePools = Array.from(poolMaxTs.entries()).slice(0, 8);
  const candlesByPool = new Map<string, Array<[number, number, number, number, number, number]>>();

  await Promise.all(
    uniquePools.map(async ([poolAddr, maxTs]) => {
      const beforeTs = maxTs + 120;
      const ohlcv = await cgFetch<CgOhlcvResponse>(
        `/onchain/networks/solana/pools/${poolAddr}/ohlcv/minute?limit=120&before_timestamp=${beforeTs}`,
        { apiKey, ttlSeconds: 60 }
      ).catch(() => null);
      const list = ohlcv?.data?.attributes?.ohlcv_list ?? [];
      if (list.length > 0) {
        candlesByPool.set(poolAddr, list);
      }
    })
  );

  const auditedSwaps: AuditedSwap[] = targetSides.map(({ raw, side }) => {
    const attr = raw.attributes;
    const tradeTs = Math.floor(new Date(attr.block_timestamp).getTime() / 1000);
    const candles = candlesByPool.get(attr.pool_address) ?? [];

    let matchedCandle: [number, number, number, number, number, number] | null = null;
    let bestDelta = Infinity;
    for (const c of candles) {
      const delta = Math.abs(c[0] - tradeTs);
      if (delta <= 180 && delta < bestDelta) {
        bestDelta = delta;
        matchedCandle = c;
      }
    }

    const tokenSymbol =
      symbolByMint.get(side.tokenMint) ?? `${side.tokenMint.slice(0, 4)}..${side.tokenMint.slice(-3)}`;
    const counterSymbol = symbolByMint.get(side.counterMint) ?? 'SOL';
    const volumeUsd = parseNum(attr.volume_in_usd);

    return auditSwapExecution({
      id: raw.id,
      txHash: attr.tx_hash,
      blockTimestamp: attr.block_timestamp,
      kind: side.kind,
      poolAddress: attr.pool_address,
      dexId: attr.pool_dex ?? 'solana',
      dexName: formatDexName(attr.pool_dex ?? 'solana'),
      tokenMint: side.tokenMint,
      tokenSymbol,
      tokenLogoUrl: logoByMint.get(side.tokenMint) ?? null,
      counterSymbol,
      tokenAmount: side.tokenAmount,
      volumeUsd,
      executedPriceUsd: side.executedPriceUsd,
      candleOpenUsd: matchedCandle ? matchedCandle[1] : null,
      candleHighUsd: matchedCandle ? matchedCandle[2] : null,
      candleLowUsd: matchedCandle ? matchedCandle[3] : null,
      candleCloseUsd: matchedCandle ? matchedCandle[4] : null,
      isAnomalous: Boolean(attr.is_anomalous),
    });
  });

  const summary = summarizeWalletAudit(auditedSwaps);

  const mathAudit: MathFormulaStep[] = [
    {
      label: 'Swap Slippage Benchmark',
      formula: 'Buy bps = ((Fill Price - Candle Mid) / Candle Mid) * 10000 | Mid = (High + Low) / 2',
      inputs: {
        swapsAudited: auditedSwaps.length,
        matchedCandles: auditedSwaps.filter((s) => s.hasCandleMatch).length,
        anomalousFills: summary.anomalousCount,
      },
      result: `${summary.avgDragBps} bps avg drag`,
      source: 'CoinGecko Wallet Trades + 1m Pool OHLCV',
    },
    {
      label: 'Hidden Execution Tax',
      formula: 'Sum of Volume USD * max(0, Adverse Slippage bps) / 10000',
      inputs: {
        totalVolumeUsd: summary.totalVolumeUsd,
        avgDragBps: summary.avgDragBps,
      },
      result: `$${summary.totalHiddenSlippageUsd}`,
      source: 'Vyper Execution Forensics Engine',
    },
  ];

  return {
    address,
    realizedPnlUsd: roundTo(parseNum(pnlAttr?.total_realized_pnl_usd), 2),
    unrealizedPnlUsd: roundTo(parseNum(pnlAttr?.total_unrealized_pnl_usd), 2),
    totalVolumeUsd: summary.totalVolumeUsd,
    totalHiddenSlippageUsd: summary.totalHiddenSlippageUsd,
    avgDragBps: summary.avgDragBps,
    anomalousCount: summary.anomalousCount,
    swapsCount: auditedSwaps.length,
    gradeDistribution: summary.gradeDistribution,
    dexBreakdown: summary.dexBreakdown,
    swaps: auditedSwaps,
    mathAudit,
  };
}
