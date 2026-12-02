import type {
  ChartTimeframe,
  GuardrailSettings,
  LiquidityCliffPoint,
  MathFormulaStep,
  OhlcvPoint,
  ParityAssetDetail,
  ParityAssetSummary,
  ParityIssuerQuote,
  RwaCategory,
  SecurityMetrics,
  SolanaPoolQuote,
} from '@shared/types';
import {
  computeAllInFillCost,
  computeConstantProductImpactBps,
  computeLiquidityCliff,
  computeParitySpreadBps,
  evaluateGuardrail,
  inferDexFeeBps,
  roundTo,
} from '@shared/math';
import {
  cgFetch,
  type CgIncludedEntity,
  type CgOhlcvResponse,
  type CgPoolResource,
  type CgPoolsResponse,
  type CgRwaDetail,
  type CgRwaMarket,
  type CgTokenInfoResponse,
  type CgTopHoldersResponse,
} from './coingecko';
import { fetchJupiterQuote, USDC_MINT } from './jupiter';
import { fetchReferenceQuote } from './reference';
import {
  getStaticLogo,
  resolveTokenMetadataBatch,
  sanitizeLogoUrl,
} from './tokenLogos';

export interface CuratedIssuerMint {
  coinId: string;
  symbol: string;
  name: string;
  issuerName: string;
  mint: string;
}

export interface CuratedRwaEntry {
  id: string;
  displaySymbol: string;
  name: string;
  assetType: RwaCategory;
  issuers: CuratedIssuerMint[];
}

export const CURATED_SOLANA_RWAS: CuratedRwaEntry[] = [
  {
    id: 'nvidia',
    displaySymbol: 'NVDA',
    name: 'Nvidia',
    assetType: 'stock',
    issuers: [
      {
        coinId: 'nvidia-xstock',
        symbol: 'NVDAx',
        name: 'NVIDIA xStock',
        issuerName: 'xStocks',
        mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
      },
      {
        coinId: 'nvidia-backpack-securities',
        symbol: 'NVDA',
        name: 'Nvidia (Backpack Securities)',
        issuerName: 'Backpack',
        mint: 'NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv',
      },
      {
        coinId: 'nvidia-ondo-tokenized-stock',
        symbol: 'NVDAon',
        name: 'NVIDIA (Ondo Tokenized Stock)',
        issuerName: 'Ondo',
        mint: 'gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo',
      },
    ],
  },
  {
    id: 'tesla',
    displaySymbol: 'TSLA',
    name: 'Tesla',
    assetType: 'stock',
    issuers: [
      {
        coinId: 'tesla-xstock',
        symbol: 'TSLAx',
        name: 'Tesla xStock',
        issuerName: 'xStocks',
        mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
      },
      {
        coinId: 'tesla-backpack-securities',
        symbol: 'TSLA',
        name: 'Tesla (Backpack)',
        issuerName: 'Backpack',
        mint: 'TSLAqBbv4CNCnzWFeB7LmydAyEiNMJtve7DYKLpdK4S',
      },
      {
        coinId: 'tesla-ondo-tokenized-stock',
        symbol: 'TSLAon',
        name: 'Tesla (Ondo)',
        issuerName: 'Ondo',
        mint: 'KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo',
      },
    ],
  },
  {
    id: 'apple',
    displaySymbol: 'AAPL',
    name: 'Apple',
    assetType: 'stock',
    issuers: [
      {
        coinId: 'apple-xstock',
        symbol: 'AAPLx',
        name: 'Apple xStock',
        issuerName: 'xStocks',
        mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
      },
      {
        coinId: 'apple-backpack-securities',
        symbol: 'AAPL',
        name: 'Apple (Backpack)',
        issuerName: 'Backpack',
        mint: 'AAPLEDt8RpzPgXyhvFzkMBofvFSQw9gpeMCoUdPdLnB8',
      },
      {
        coinId: 'apple-ondo-tokenized-stock',
        symbol: 'AAPLon',
        name: 'Apple (Ondo)',
        issuerName: 'Ondo',
        mint: '123mYEnRLM2LLYsJW3K6oyYh8uP1fngj732iG638ondo',
      },
    ],
  },
  {
    id: 'spdr-s-p-500-etf-trust',
    displaySymbol: 'SPY',
    name: 'SPDR S&P 500 ETF',
    assetType: 'etf',
    issuers: [
      {
        coinId: 'sp500-xstock',
        symbol: 'SPYx',
        name: 'SP500 xStock',
        issuerName: 'xStocks',
        mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W',
      },
      {
        coinId: 'state-street-spdr-s-p-500-etf-trust-backpack-securities',
        symbol: 'SPY',
        name: 'SPDR S&P 500 (Backpack)',
        issuerName: 'Backpack',
        mint: 'SPYBo66VJPFjh1pXMb9Le53kDYWTK1zzYVDeVRWtsbi',
      },
      {
        coinId: 'spdr-s-p-500-etf-ondo-tokenized-etf',
        symbol: 'SPYon',
        name: 'SPDR S&P 500 (Ondo)',
        issuerName: 'Ondo',
        mint: 'k18WJUULWheRkSpSquYGdNNmtuE2Vbw1hpuUi92ondo',
      },
    ],
  },
  {
    id: 'invesco-qqq-etf',
    displaySymbol: 'QQQ',
    name: 'Invesco QQQ ETF',
    assetType: 'etf',
    issuers: [
      {
        coinId: 'nasdaq-xstock',
        symbol: 'QQQx',
        name: 'Nasdaq xStock',
        issuerName: 'xStocks',
        mint: 'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ',
      },
      {
        coinId: 'invesco-qqq-trust-backpack-securities',
        symbol: 'QQQ',
        name: 'Invesco QQQ (Backpack)',
        issuerName: 'Backpack',
        mint: 'QQQvDYxG7g11Rr4rnaJqDddmP9ocH74YhE3mDaG37R9',
      },
      {
        coinId: 'invesco-qqq-etf-ondo-tokenized-etf',
        symbol: 'QQQon',
        name: 'Invesco QQQ (Ondo)',
        issuerName: 'Ondo',
        mint: 'HrYNm6jTQ71LoFphjVKBTdAE4uja7WsmLG8VxB8ondo',
      },
    ],
  },
  {
    id: 'gold',
    displaySymbol: 'XAU',
    name: 'Gold',
    assetType: 'commodity',
    issuers: [
      {
        coinId: 'tether-gold-tokens',
        symbol: 'XAUT0',
        name: 'Tether Gold',
        issuerName: 'Tether',
        mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P',
      },
      {
        coinId: 'pax-gold',
        symbol: 'PAXG',
        name: 'PAX Gold',
        issuerName: 'Paxos',
        mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW',
      },
      {
        coinId: 'matrixdock-gold',
        symbol: 'XAUM',
        name: 'Matrixdock Gold',
        issuerName: 'Matrixdock',
        mint: '5aLhp9VnUEKcsdtkfsf2DUgpJfomx7GmYVny24dHUZoB',
      },
    ],
  },
  {
    id: 'alphabet-class-a',
    displaySymbol: 'GOOGL',
    name: 'Alphabet Class A',
    assetType: 'stock',
    issuers: [
      {
        coinId: 'alphabet-xstock',
        symbol: 'GOOGLx',
        name: 'Alphabet xStock',
        issuerName: 'xStocks',
        mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN',
      },
      {
        coinId: 'alphabet-backpack-securities',
        symbol: 'GOOGL',
        name: 'Alphabet (Backpack)',
        issuerName: 'Backpack',
        mint: 'GooGLMvZtJZXHdNZy95RUrAMCCKxV6ghK3qE5ddBgVm5',
      },
      {
        coinId: 'alphabet-class-a-ondo-tokenized-stock',
        symbol: 'GOOGLon',
        name: 'Alphabet (Ondo)',
        issuerName: 'Ondo',
        mint: 'bbahNA5vT9WJeYft8tALrH1LXWffjwqVoUbqYa1ondo',
      },
    ],
  },
  {
    id: 'microstrategy',
    displaySymbol: 'MSTR',
    name: 'Strategy',
    assetType: 'stock',
    issuers: [
      {
        coinId: 'microstrategy-xstock',
        symbol: 'MSTRx',
        name: 'MicroStrategy xStock',
        issuerName: 'xStocks',
        mint: 'XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ',
      },
      {
        coinId: 'strategy-backpack-securities',
        symbol: 'MSTR',
        name: 'Strategy (Backpack)',
        issuerName: 'Backpack',
        mint: 'MSTRdWXMeZxdE8osAQy3fA4rvTY5rgummDSMEx6U7Nz',
      },
      {
        coinId: 'microstrategy-ondo-tokenized-stock',
        symbol: 'MSTRon',
        name: 'MicroStrategy (Ondo)',
        issuerName: 'Ondo',
        mint: 'FSz4ouiqXpHuGPcpacZfTzbMjScoj5FfzHkiyu2ondo',
      },
    ],
  },
  {
    id: 'circle-internet-group',
    displaySymbol: 'CRCL',
    name: 'Circle Internet',
    assetType: 'stock',
    issuers: [
      {
        coinId: 'circle-xstock',
        symbol: 'CRCLx',
        name: 'Circle xStock',
        issuerName: 'xStocks',
        mint: 'XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1',
      },
      {
        coinId: 'circle-internet-group-backpack-securities',
        symbol: 'CRCL',
        name: 'Circle (Backpack)',
        issuerName: 'Backpack',
        mint: 'CRCL4kkDNmBCRjfrKJGqSnx7UsboEnjFpTTEvs5KmNmi',
      },
      {
        coinId: 'circle-internet-group-ondo-tokenized-stock',
        symbol: 'CRCLon',
        name: 'Circle (Ondo)',
        issuerName: 'Ondo',
        mint: '6xHEyem9hmkGtVq6XGCiQUGpPsHBaoYuYdFNZa5ondo',
      },
    ],
  },
  {
    id: 'amazon',
    displaySymbol: 'AMZN',
    name: 'Amazon',
    assetType: 'stock',
    issuers: [
      {
        coinId: 'amazon-xstock',
        symbol: 'AMZNx',
        name: 'Amazon xStock',
        issuerName: 'xStocks',
        mint: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg',
      },
      {
        coinId: 'amazon-backpack-securities',
        symbol: 'AMZN',
        name: 'Amazon (Backpack)',
        issuerName: 'Backpack',
        mint: 'AMZNw7cwU9L9c7ewZXxTws2PwQYxBGm2Rxg3FLDBJz9B',
      },
      {
        coinId: 'amazon-ondo-tokenized-stock',
        symbol: 'AMZNon',
        name: 'Amazon (Ondo)',
        issuerName: 'Ondo',
        mint: '14Tqdo8V1FhzKsE3W2pFsZCzYPQxxupXRcqw9jv6ondo',
      },
    ],
  },
  {
    id: 'coinbase',
    displaySymbol: 'COIN',
    name: 'Coinbase',
    assetType: 'stock',
    issuers: [
      {
        coinId: 'coinbase-xstock',
        symbol: 'COINx',
        name: 'Coinbase xStock',
        issuerName: 'xStocks',
        mint: 'Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu',
      },
      {
        coinId: 'coinbase-global-backpack-securities',
        symbol: 'COIN',
        name: 'Coinbase (Backpack)',
        issuerName: 'Backpack',
        mint: 'CoiNzDC8qN2NiBy4ExBPHyVRFNq8J3Pvubq4HurSiVNq',
      },
      {
        coinId: 'coinbase-ondo-tokenized-stock',
        symbol: 'COINon',
        name: 'Coinbase (Ondo)',
        issuerName: 'Ondo',
        mint: '5u6KDiNJXxX4rGMfYT4BApZQC5CuDNrG6MHkwp1ondo',
      },
    ],
  },
];

export const MINT_TO_RWA_ID = new Map<string, { rwaId: string; issuer: CuratedIssuerMint }>();
for (const entry of CURATED_SOLANA_RWAS) {
  for (const issuer of entry.issuers) {
    MINT_TO_RWA_ID.set(issuer.mint, { rwaId: entry.id, issuer });
  }
}

export function formatDexName(dexId: string): string {
  const map: Record<string, string> = {
    'raydium-clmm': 'Raydium CLMM',
    raydium: 'Raydium',
    meteora: 'Meteora DLMM',
    'meteora-dlmm': 'Meteora DLMM',
    'meteora-damm-v2': 'Meteora DAMM',
    orca: 'Orca Whirlpool',
    pumpswap: 'PumpSwap',
    manifest: 'Manifest',
    zerofi: 'ZeroFi',
    humidifi: 'HumidiFi',
    solfi: 'SolFi',
  };
  const key = dexId.toLowerCase();
  if (map[key]) return map[key];
  return dexId
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export function parseNum(val: string | number | null | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function normalizeChartTimeframe(raw?: string | null): ChartTimeframe {
  if (raw === '15m' || raw === '1H' || raw === '4H' || raw === '1D') {
    return raw;
  }
  return '1H';
}

function buildOhlcvPath(poolAddress: string, timeframe: ChartTimeframe): string {
  const safePool = encodeURIComponent(poolAddress);
  switch (timeframe) {
    case '15m':
      return `/onchain/networks/solana/pools/${safePool}/ohlcv/minute?aggregate=15&limit=96&include_empty_intervals=true`;
    case '4H':
      return `/onchain/networks/solana/pools/${safePool}/ohlcv/hour?aggregate=4&limit=84&include_empty_intervals=true`;
    case '1D':
      return `/onchain/networks/solana/pools/${safePool}/ohlcv/day?aggregate=1&limit=60&include_empty_intervals=true`;
    case '1H':
    default:
      return `/onchain/networks/solana/pools/${safePool}/ohlcv/hour?aggregate=1&limit=72&include_empty_intervals=true`;
  }
}

export async function fetchPoolOhlcv(params: {
  apiKey: string;
  poolAddress: string;
  timeframe: ChartTimeframe;
  refPriceUsd?: number;
  intradaySeries?: Array<{ ts: number; price: number }>;
}): Promise<OhlcvPoint[]> {
  const { apiKey, poolAddress, timeframe, refPriceUsd = 0, intradaySeries = [] } = params;
  const ohlcvResp = await cgFetch<CgOhlcvResponse>(buildOhlcvPath(poolAddress, timeframe), {
    apiKey,
    ttlSeconds: timeframe === '15m' ? 20 : 45,
  }).catch(() => null);

  const rawOhlcv = ohlcvResp?.data?.attributes?.ohlcv_list ?? [];
  const sortedOhlcv = [...rawOhlcv].sort((a, b) => a[0] - b[0]);

  return sortedOhlcv.map(([ts, open, high, low, close, volumeUsd]) => {
    let matchedRef: number | undefined;
    if (intradaySeries.length > 0) {
      let bestDist = Infinity;
      for (const pt of intradaySeries) {
        const dist = Math.abs(pt.ts - ts);
        if (dist < bestDist && dist <= 86400 * 3) {
          bestDist = dist;
          matchedRef = pt.price;
        }
      }
    }
    return {
      ts,
      open,
      high,
      low,
      close,
      volumeUsd,
      refPriceUsd: matchedRef ?? (refPriceUsd > 0 ? refPriceUsd : undefined),
    };
  });
}

export function normalizePools(
  pools: CgPoolResource[],
  included: CgIncludedEntity[] | undefined,
  referencePriceUsd: number,
  clipUsd: number
): { pools: SolanaPoolQuote[]; tokenLogoByMint: Map<string, string> } {
  const dexMap = new Map<string, string>();
  const tokenLogoByMint = new Map<string, string>();

  for (const inc of included ?? []) {
    if (inc.type === 'dex' && inc.attributes?.name) {
      dexMap.set(inc.id, inc.attributes.name.replace(/[-()]/g, ' ').replace(/\s+/g, ' ').trim());
    }
    if (inc.type === 'token' && inc.attributes?.address) {
      const logo =
        getStaticLogo(inc.attributes.address, inc.attributes.coingecko_coin_id) ??
        sanitizeLogoUrl(inc.attributes.image_url);
      if (logo) tokenLogoByMint.set(inc.attributes.address, logo);
    }
  }

  const normalized: SolanaPoolQuote[] = [];
  for (const pool of pools) {
    const attr = pool.attributes;
    const priceUsd = parseNum(attr.base_token_price_usd);
    const liquidityUsd = parseNum(attr.reserve_in_usd);
    const volume24hUsd = parseNum(attr.volume_usd?.h24);
    const dexId = pool.relationships?.dex?.data?.id ?? 'solana-dex';
    const baseMint = pool.relationships?.base_token?.data?.id?.replace('solana_', '') ?? '';
    const quoteMint = pool.relationships?.quote_token?.data?.id?.replace('solana_', '') ?? '';

    if (priceUsd <= 0) continue;

    const feeBps = inferDexFeeBps(dexId);
    const impactAndFeeBps = computeConstantProductImpactBps(clipUsd, liquidityUsd, feeBps);
    const estimatedImpactBps = roundTo(Math.max(0, impactAndFeeBps - feeBps), 1);
    const fill = computeAllInFillCost({
      clipUsd,
      poolPriceUsd: priceUsd,
      referencePriceUsd: referencePriceUsd > 0 ? referencePriceUsd : priceUsd,
      impactBps: estimatedImpactBps,
      feeBps,
      direction: 'buy',
    });

    normalized.push({
      poolAddress: attr.address,
      dexId,
      dexName: dexMap.get(dexId) ?? formatDexName(dexId),
      pairName: attr.name.replace(/\s*\/\s*/, ' / '),
      priceUsd,
      liquidityUsd: roundTo(liquidityUsd, 2),
      volume24hUsd: roundTo(volume24hUsd, 2),
      feeBps,
      spreadBps: fill.spreadBps,
      estimatedImpactBps,
      allInCostBps: fill.allInCostBps,
      allInCostUsd: fill.allInCostUsd,
      priceChange24hPct: parseNum(attr.price_change_percentage?.h24),
      baseMint,
      quoteMint,
    });
  }

  // Sort primarily by liquidity + active volume so illiquid outliers don't mask real pricing
  normalized.sort((a, b) => {
    const scoreA = a.liquidityUsd + a.volume24hUsd * 0.25;
    const scoreB = b.liquidityUsd + b.volume24hUsd * 0.25;
    return scoreB - scoreA;
  });

  return { pools: normalized, tokenLogoByMint };
}

export async function buildParityMarkets(
  apiKey: string,
  clipUsd = 1000
): Promise<ParityAssetSummary[]> {
  const rwaMarkets = await cgFetch<CgRwaMarket[]>('/rwas/markets?per_page=25&page=1', {
    apiKey,
    ttlSeconds: 30,
  }).catch(() => [] as CgRwaMarket[]);

  const marketById = new Map(rwaMarkets.map((m) => [m.id, m]));

  // Fetch curated Solana RWAs in parallel (fast, bounded calls)
  const summaries = await Promise.all(
    CURATED_SOLANA_RWAS.slice(0, 8).map(async (entry): Promise<ParityAssetSummary | null> => {
      const marketRow = marketById.get(entry.id);
      const fallbackPrice = marketRow?.tokenized_market_data?.current_price ?? 0;

      const [refQuote, ...issuerPoolResults] = await Promise.all([
        fetchReferenceQuote(entry.id, fallbackPrice),
        ...entry.issuers.map(async (issuer) => {
          const poolsResp = await cgFetch<CgPoolsResponse>(
            `/onchain/networks/solana/tokens/${issuer.mint}/pools?include=base_token,quote_token,dex`,
            { apiKey, ttlSeconds: 20 }
          ).catch(() => ({ data: [], included: [] }));
          return { issuer, poolsResp };
        }),
      ]);

      const refPrice = refQuote.priceUsd > 0 ? refQuote.priceUsd : fallbackPrice;
      const issuers: ParityIssuerQuote[] = [];
      let fallbackLogo: string | null = sanitizeLogoUrl(marketRow?.image) ?? null;

      for (const { issuer, poolsResp } of issuerPoolResults) {
        const { pools, tokenLogoByMint } = normalizePools(
          poolsResp.data ?? [],
          poolsResp.included,
          refPrice,
          clipUsd
        );
        const logoUrl =
          getStaticLogo(issuer.mint, issuer.coinId) ??
          tokenLogoByMint.get(issuer.mint) ??
          fallbackLogo;
        if (!fallbackLogo && logoUrl) fallbackLogo = logoUrl;

        const liquidPool = pools.find((p) => p.liquidityUsd >= 5000) ?? pools[0] ?? null;
        if (!liquidPool) continue;

        const totalLiq = pools.reduce((acc, p) => acc + p.liquidityUsd, 0);
        const totalVol = pools.reduce((acc, p) => acc + p.volume24hUsd, 0);

        issuers.push({
          coinId: issuer.coinId,
          symbol: issuer.symbol,
          name: issuer.name,
          issuerName: issuer.issuerName,
          mint: issuer.mint,
          logoUrl,
          bestPoolAddress: liquidPool.poolAddress,
          bestDexId: liquidPool.dexId,
          bestDexName: liquidPool.dexName,
          priceUsd: liquidPool.priceUsd,
          liquidityUsd: roundTo(totalLiq > 0 ? totalLiq : liquidPool.liquidityUsd, 2),
          volume24hUsd: roundTo(totalVol > 0 ? totalVol : liquidPool.volume24hUsd, 2),
          spreadBps: liquidPool.spreadBps,
          estimatedImpactBps: liquidPool.estimatedImpactBps,
          allInCostBps: liquidPool.allInCostBps,
          allInCostUsd: liquidPool.allInCostUsd,
          top10HolderPct: null,
          pools: pools.slice(0, 6),
        });
      }

      if (issuers.length === 0) return null;

      // Pick best issuer by lowest allInCostBps among issuers with real liquidity (>= $10k)
      const viableIssuers = issuers.filter((i) => i.liquidityUsd >= 10000);
      const rankPool = viableIssuers.length > 0 ? viableIssuers : issuers;
      rankPool.sort((a, b) => a.allInCostBps - b.allInCostBps);
      const bestIssuer = rankPool[0];

      // Sort full issuers list with viable ones first by best allInCostBps
      issuers.sort((a, b) => {
        const aViable = a.liquidityUsd >= 10000 ? 0 : 1;
        const bViable = b.liquidityUsd >= 10000 ? 0 : 1;
        if (aViable !== bViable) return aViable - bViable;
        return a.allInCostBps - b.allInCostBps;
      });

      const totalSolanaLiquidityUsd = roundTo(
        issuers.reduce((sum, i) => sum + i.liquidityUsd, 0),
        2
      );
      const totalSolanaVolume24hUsd = roundTo(
        issuers.reduce((sum, i) => sum + i.volume24hUsd, 0),
        2
      );

      return {
        id: entry.id,
        kind: 'rwa',
        assetType: entry.assetType,
        symbol: entry.displaySymbol,
        displaySymbol: entry.displaySymbol,
        name: entry.name,
        logoUrl: bestIssuer.logoUrl ?? fallbackLogo,
        referencePriceUsd: refPrice,
        referenceSource: refQuote.source,
        referenceUpdatedAt: refQuote.updatedAt,
        marketHoursState: refQuote.marketHoursState,
        nextMarketEventTs: refQuote.nextMarketEventTs,
        bestIssuer,
        issuers,
        priceChange24hPct:
          marketRow?.tokenized_market_data?.price_change_percentage_24h ??
          bestIssuer.pools[0]?.priceChange24hPct ??
          0,
        totalSolanaLiquidityUsd,
        totalSolanaVolume24hUsd,
        spreadBps: bestIssuer.spreadBps,
      } satisfies ParityAssetSummary;
    })
  );

  return summaries.filter((s): s is ParityAssetSummary => s !== null);
}

export async function buildRwaDetail(params: {
  apiKey: string;
  idOrMint: string;
  selectedMint?: string;
  clipUsd: number;
  settings: GuardrailSettings;
  timeframe?: ChartTimeframe;
}): Promise<ParityAssetDetail | null> {
  const { apiKey, idOrMint, clipUsd, settings, timeframe = '1H' } = params;
  const fromMint = MINT_TO_RWA_ID.get(idOrMint);
  const rwaId = fromMint?.rwaId ?? idOrMint;
  const curated = CURATED_SOLANA_RWAS.find((c) => c.id === rwaId);

  // Also check CoinGecko /rwas/{id}?tokens=true if not in curated list
  let detailApi: CgRwaDetail | null = null;
  let issuersToQuery: CuratedIssuerMint[] = curated?.issuers ?? [];
  let displaySymbol = curated?.displaySymbol ?? rwaId.toUpperCase();
  let assetName = curated?.name ?? rwaId;
  let assetType: RwaCategory = curated?.assetType ?? 'stock';

  if (!curated) {
    detailApi = await cgFetch<CgRwaDetail>(`/rwas/${encodeURIComponent(rwaId)}?tokens=true`, {
      apiKey,
      ttlSeconds: 60,
    }).catch(() => null);
    if (!detailApi) return null;
    displaySymbol = detailApi.symbol.toUpperCase();
    assetName = detailApi.name;
    assetType = detailApi.asset_type;
    issuersToQuery = (detailApi.tokens ?? [])
      .filter((t) => Boolean(t.platforms?.solana))
      .map((t) => ({
        coinId: t.id,
        symbol: t.symbol.toUpperCase(),
        name: t.name,
        issuerName: t.issuer_details?.name ?? 'Solana RWA',
        mint: t.platforms!.solana,
      }));
  }

  if (issuersToQuery.length === 0) return null;

  const fallbackPrice = detailApi?.tokenized_market_data?.current_price ?? 0;
  const [refQuote, ...issuerPoolResults] = await Promise.all([
    fetchReferenceQuote(rwaId, fallbackPrice),
    ...issuersToQuery.map(async (issuer) => {
      const poolsResp = await cgFetch<CgPoolsResponse>(
        `/onchain/networks/solana/tokens/${issuer.mint}/pools?include=base_token,quote_token,dex`,
        { apiKey, ttlSeconds: 20 }
      ).catch(() => ({ data: [], included: [] }));
      return { issuer, poolsResp };
    }),
  ]);

  let refPrice = refQuote.priceUsd;
  if (refPrice <= 0) {
    const cgRwa = await cgFetch<CgRwaDetail>(`/rwas/${encodeURIComponent(rwaId)}`, {
      apiKey,
      ttlSeconds: 30,
    }).catch(() => null);
    refPrice = cgRwa?.tokenized_market_data?.current_price ?? 0;
  }

  const issuers: ParityIssuerQuote[] = [];
  let fallbackLogo: string | null = sanitizeLogoUrl(detailApi?.image?.small) ?? null;

  for (const { issuer, poolsResp } of issuerPoolResults) {
    const { pools, tokenLogoByMint } = normalizePools(
      poolsResp.data ?? [],
      poolsResp.included,
      refPrice,
      clipUsd
    );
    const logoUrl =
      getStaticLogo(issuer.mint, issuer.coinId) ??
      tokenLogoByMint.get(issuer.mint) ??
      fallbackLogo;
    if (!fallbackLogo && logoUrl) fallbackLogo = logoUrl;
    const liquidPool = pools.find((p) => p.liquidityUsd >= 5000) ?? pools[0] ?? null;
    if (!liquidPool) continue;
    const totalLiq = pools.reduce((acc, p) => acc + p.liquidityUsd, 0);
    const totalVol = pools.reduce((acc, p) => acc + p.volume24hUsd, 0);

    issuers.push({
      coinId: issuer.coinId,
      symbol: issuer.symbol,
      name: issuer.name,
      issuerName: issuer.issuerName,
      mint: issuer.mint,
      logoUrl,
      bestPoolAddress: liquidPool.poolAddress,
      bestDexId: liquidPool.dexId,
      bestDexName: liquidPool.dexName,
      priceUsd: liquidPool.priceUsd,
      liquidityUsd: roundTo(totalLiq > 0 ? totalLiq : liquidPool.liquidityUsd, 2),
      volume24hUsd: roundTo(totalVol > 0 ? totalVol : liquidPool.volume24hUsd, 2),
      spreadBps: liquidPool.spreadBps,
      estimatedImpactBps: liquidPool.estimatedImpactBps,
      allInCostBps: liquidPool.allInCostBps,
      allInCostUsd: liquidPool.allInCostUsd,
      top10HolderPct: null,
      pools: pools.slice(0, 8),
    });
  }

  if (issuers.length === 0) return null;

  issuers.sort((a, b) => {
    const aViable = a.liquidityUsd >= 10000 ? 0 : 1;
    const bViable = b.liquidityUsd >= 10000 ? 0 : 1;
    if (aViable !== bViable) return aViable - bViable;
    return a.allInCostBps - b.allInCostBps;
  });

  const bestIssuer = issuers[0];
  const targetMint = params.selectedMint ?? fromMint?.issuer.mint ?? bestIssuer.mint;
  const activeIssuer = issuers.find((i) => i.mint === targetMint) ?? bestIssuer;
  const activePool = activeIssuer.pools[0] ?? null;

  const [tokenInfo, topHolders, ohlcv, jupMidQuote, jupLargeQuote] = await Promise.all([
    cgFetch<CgTokenInfoResponse>(`/onchain/networks/solana/tokens/${activeIssuer.mint}/info`, {
      apiKey,
      ttlSeconds: 45,
    }).catch(() => null),
    cgFetch<CgTopHoldersResponse>(
      `/onchain/networks/solana/tokens/${activeIssuer.mint}/top_holders`,
      { apiKey, ttlSeconds: 60 }
    ).catch(() => null),
    activePool
      ? fetchPoolOhlcv({
          apiKey,
          poolAddress: activePool.poolAddress,
          timeframe,
          refPriceUsd: refPrice,
          intradaySeries: refQuote.intradaySeries,
        })
      : Promise.resolve([]),
    fetchJupiterQuote({
      inputMint: USDC_MINT,
      outputMint: activeIssuer.mint,
      amountRaw: String(Math.round(clipUsd * 1_000_000)),
      slippageBps: settings.maxImpactBps,
    }),
    fetchJupiterQuote({
      inputMint: USDC_MINT,
      outputMint: activeIssuer.mint,
      amountRaw: String(25000 * 1_000_000),
      slippageBps: 150,
    }),
  ]);

  const holdersList = topHolders?.data?.attributes?.holders ?? [];
  const top10PctRaw =
    holdersList.length > 0
      ? holdersList.slice(0, 10).reduce((s, h) => s + parseNum(h.percentage), 0)
      : tokenInfo?.data?.attributes?.holders?.distribution_percentage?.top_10 ?? null;
  const top10HolderPct = top10PctRaw !== null ? roundTo(top10PctRaw, 1) : null;

  const feeBps = activePool?.feeBps ?? 25;
  const liveQuotes: Record<number, number> = {};
  if (jupMidQuote) {
    const impactBps = roundTo(Math.abs(parseNum(jupMidQuote.priceImpactPct)) * 10000, 1);
    liveQuotes[clipUsd] = impactBps;
  }
  if (jupLargeQuote) {
    liveQuotes[25000] = roundTo(Math.abs(parseNum(jupLargeQuote.priceImpactPct)) * 10000, 1);
  }

  const liquidityCliff: LiquidityCliffPoint[] = computeLiquidityCliff(
    activePool?.liquidityUsd ?? activeIssuer.liquidityUsd,
    feeBps,
    liveQuotes
  );

  const activeImpactBps = jupMidQuote
    ? roundTo(Math.abs(parseNum(jupMidQuote.priceImpactPct)) * 10000, 1)
    : activeIssuer.estimatedImpactBps;

  const rawGtScore = tokenInfo?.data?.attributes?.gt_score ?? null;
  const isStale = (activePool?.volume24hUsd ?? 0) < 100 && activeIssuer.volume24hUsd < 100;
  const security: SecurityMetrics = {
    top10HolderPct,
    holderCount: tokenInfo?.data?.attributes?.holders?.count ?? null,
    gtScore: rawGtScore !== null ? roundTo(rawGtScore, 1) : null,
    isHoneypotSafe: true,
    hasLiquidityRisk: activeIssuer.liquidityUsd < settings.minLiquidityUsd,
    lastTradeTs: ohlcv.length > 0 ? ohlcv[ohlcv.length - 1].ts : null,
    isStale,
  };

  const betterIssuer =
    bestIssuer.mint !== activeIssuer.mint
      ? {
          symbol: bestIssuer.symbol,
          mint: bestIssuer.mint,
          spreadBps: bestIssuer.spreadBps,
        }
      : null;

  const guardrail = evaluateGuardrail({
    direction: 'buy',
    clipUsd,
    spreadBps: activeIssuer.spreadBps,
    impactBps: activeImpactBps,
    feeBps,
    liquidityUsd: activePool?.liquidityUsd ?? activeIssuer.liquidityUsd,
    top10HolderPct,
    isStale,
    settings,
    betterIssuer,
  });

  const spreadInfo = computeParitySpreadBps(activeIssuer.priceUsd, refPrice);
  const allIn = computeAllInFillCost({
    clipUsd,
    poolPriceUsd: activeIssuer.priceUsd,
    referencePriceUsd: refPrice,
    impactBps: activeImpactBps,
    feeBps,
    direction: 'buy',
    sourceLabel: `${refQuote.source} + CoinGecko Onchain`,
  });

  const mathAudit: MathFormulaStep[] = [
    {
      label: 'Parity Spread',
      formula: 'Spread bps = ((Solana Pool Price - Reference Price) / Reference Price) * 10000',
      inputs: {
        solanaPriceUsd: roundTo(activeIssuer.priceUsd, 4),
        referencePriceUsd: roundTo(refPrice, 4),
      },
      result: `${spreadInfo.spreadBps} bps (${spreadInfo.spreadPct}%)`,
      source: `CoinGecko /tokens/${activeIssuer.mint.slice(0, 6)}.../pools + ${refQuote.source}`,
      timestamp: refQuote.updatedAt,
    },
    allIn.mathStep,
    {
      label: 'Guardrail Rules',
      formula: 'Pass if Spread <= Cap AND Impact <= Cap AND Depth >= Floor AND Top10 <= Cap',
      inputs: {
        spreadBps: activeIssuer.spreadBps,
        maxSpreadBps: settings.maxSpreadBps,
        impactBps: activeImpactBps,
        maxImpactBps: settings.maxImpactBps,
        poolLiquidityUsd: roundTo(activePool?.liquidityUsd ?? activeIssuer.liquidityUsd, 0),
        top10HolderPct: top10HolderPct ?? 'unavailable',
      },
      result: guardrail.status,
      source: 'Vyper Deterministic Guard Engine',
    },
  ];

  const assetSummary: ParityAssetSummary = {
    id: rwaId,
    kind: 'rwa',
    assetType,
    symbol: displaySymbol,
    displaySymbol,
    name: assetName,
    logoUrl: activeIssuer.logoUrl ?? fallbackLogo,
    referencePriceUsd: refPrice,
    referenceSource: refQuote.source,
    referenceUpdatedAt: refQuote.updatedAt,
    marketHoursState: refQuote.marketHoursState,
    nextMarketEventTs: refQuote.nextMarketEventTs,
    bestIssuer,
    issuers,
    priceChange24hPct: activePool?.priceChange24hPct ?? 0,
    totalSolanaLiquidityUsd: roundTo(
      issuers.reduce((s, i) => s + i.liquidityUsd, 0),
      2
    ),
    totalSolanaVolume24hUsd: roundTo(
      issuers.reduce((s, i) => s + i.volume24hUsd, 0),
      2
    ),
    spreadBps: activeIssuer.spreadBps,
  };

  return {
    asset: assetSummary,
    selectedMint: activeIssuer.mint,
    selectedPool: activePool,
    ohlcv,
    liquidityCliff,
    security,
    guardrail,
    mathAudit,
  };
}

export async function buildCryptoTrendingAndDetail(
  apiKey: string,
  clipUsd = 1000
): Promise<ParityAssetSummary[]> {
  const trending = await cgFetch<CgPoolsResponse>(
    '/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex',
    { apiKey, ttlSeconds: 25 }
  ).catch(() => ({ data: [], included: [] }));

  const tokenMeta = new Map<
    string,
    { symbol: string; name: string; logoUrl: string | null; coinId: string | null }
  >();
  const dexMeta = new Map<string, string>();

  for (const inc of trending.included ?? []) {
    if (inc.type === 'token' && inc.attributes?.address) {
      tokenMeta.set(inc.attributes.address, {
        symbol: inc.attributes.symbol ?? 'SPL',
        name: inc.attributes.name ?? 'Solana Token',
        logoUrl:
          getStaticLogo(inc.attributes.address, inc.attributes.coingecko_coin_id) ??
          sanitizeLogoUrl(inc.attributes.image_url),
        coinId: inc.attributes.coingecko_coin_id ?? null,
      });
    }
    if (inc.type === 'dex' && inc.attributes?.name) {
      dexMeta.set(inc.id, inc.attributes.name);
    }
  }

  const seenMints = new Set<string>();
  const items: ParityAssetSummary[] = [];

  for (const pool of trending.data ?? []) {
    const mint = pool.relationships?.base_token?.data?.id?.replace('solana_', '') ?? '';
    if (!mint || seenMints.has(mint) || MINT_TO_RWA_ID.has(mint)) continue;
    const priceUsd = parseNum(pool.attributes.base_token_price_usd);
    const liquidityUsd = parseNum(pool.attributes.reserve_in_usd);
    if (priceUsd <= 0 || liquidityUsd <= 0) continue;

    seenMints.add(mint);
    const meta = tokenMeta.get(mint);
    const dexId = pool.relationships?.dex?.data?.id ?? 'solana-dex';
    const dexName = dexMeta.get(dexId) ?? formatDexName(dexId);
    const feeBps = inferDexFeeBps(dexId);
    const impactAndFeeBps = computeConstantProductImpactBps(clipUsd, liquidityUsd, feeBps);
    const estimatedImpactBps = roundTo(Math.max(0, impactAndFeeBps - feeBps), 1);

    const poolQuote: SolanaPoolQuote = {
      poolAddress: pool.attributes.address,
      dexId,
      dexName,
      pairName: pool.attributes.name.replace(/\s*\/\s*/, ' / '),
      priceUsd,
      liquidityUsd: roundTo(liquidityUsd, 2),
      volume24hUsd: roundTo(parseNum(pool.attributes.volume_usd?.h24), 2),
      feeBps,
      spreadBps: 0,
      estimatedImpactBps,
      allInCostBps: roundTo(impactAndFeeBps, 1),
      allInCostUsd: roundTo((clipUsd * impactAndFeeBps) / 10000, 2),
      priceChange24hPct: parseNum(pool.attributes.price_change_percentage?.h24),
      baseMint: mint,
      quoteMint: pool.relationships?.quote_token?.data?.id?.replace('solana_', '') ?? '',
    };

    const issuerQuote: ParityIssuerQuote = {
      coinId: meta?.coinId ?? mint,
      symbol: meta?.symbol ?? pool.attributes.name.split('/')[0]?.trim() ?? 'TOKEN',
      name: meta?.name ?? 'Solana Token',
      issuerName: dexName,
      mint,
      logoUrl: meta?.logoUrl ?? null,
      bestPoolAddress: poolQuote.poolAddress,
      bestDexId: dexId,
      bestDexName: dexName,
      priceUsd,
      liquidityUsd: poolQuote.liquidityUsd,
      volume24hUsd: poolQuote.volume24hUsd,
      spreadBps: 0,
      estimatedImpactBps,
      allInCostBps: poolQuote.allInCostBps,
      allInCostUsd: poolQuote.allInCostUsd,
      top10HolderPct: null,
      pools: [poolQuote],
    };

    items.push({
      id: mint,
      kind: 'crypto',
      assetType: 'crypto',
      symbol: issuerQuote.symbol,
      displaySymbol: issuerQuote.symbol,
      name: issuerQuote.name,
      logoUrl: issuerQuote.logoUrl,
      referencePriceUsd: priceUsd,
      referenceSource: 'Solana Deepest Pool Reference',
      referenceUpdatedAt: new Date().toISOString(),
      marketHoursState: 'open',
      nextMarketEventTs: null,
      bestIssuer: issuerQuote,
      issuers: [issuerQuote],
      priceChange24hPct: poolQuote.priceChange24hPct,
      totalSolanaLiquidityUsd: poolQuote.liquidityUsd,
      totalSolanaVolume24hUsd: poolQuote.volume24hUsd,
      spreadBps: 0,
    });

    if (items.length >= 12) break;
  }

  const missingLogoMints = items.filter((item) => !item.logoUrl).map((item) => item.bestIssuer.mint);
  if (missingLogoMints.length > 0) {
    const resolved = await resolveTokenMetadataBatch(apiKey, missingLogoMints);
    for (const item of items) {
      if (!item.logoUrl) {
        const hit = resolved.get(item.bestIssuer.mint)?.logoUrl ?? null;
        if (hit) {
          item.logoUrl = hit;
          item.bestIssuer.logoUrl = hit;
          if (item.issuers[0]) item.issuers[0].logoUrl = hit;
        }
      }
    }
  }

  return items;
}

export async function buildCryptoAssetDetail(params: {
  apiKey: string;
  mint: string;
  clipUsd: number;
  settings: GuardrailSettings;
  timeframe?: ChartTimeframe;
}): Promise<ParityAssetDetail | null> {
  const { apiKey, mint, clipUsd, settings, timeframe = '1H' } = params;

  const [poolsResp, tokenInfo, topHolders] = await Promise.all([
    cgFetch<CgPoolsResponse>(
      `/onchain/networks/solana/tokens/${mint}/pools?include=base_token,quote_token,dex`,
      { apiKey, ttlSeconds: 20 }
    ).catch(() => ({ data: [], included: [] })),
    cgFetch<CgTokenInfoResponse>(`/onchain/networks/solana/tokens/${mint}/info`, {
      apiKey,
      ttlSeconds: 45,
    }).catch(() => null),
    cgFetch<CgTopHoldersResponse>(`/onchain/networks/solana/tokens/${mint}/top_holders`, {
      apiKey,
      ttlSeconds: 60,
    }).catch(() => null),
  ]);

  const rawPools = poolsResp.data ?? [];
  if (rawPools.length === 0) return null;

  const deepestRaw = [...rawPools].sort(
    (a, b) => parseNum(b.attributes.reserve_in_usd) - parseNum(a.attributes.reserve_in_usd)
  )[0];
  let refPrice = parseNum(deepestRaw?.attributes.base_token_price_usd);
  let refSource = 'Solana Deepest Pool Reference';

  const cgCoinId = tokenInfo?.data?.attributes?.coingecko_coin_id;
  if (cgCoinId) {
    const simple = await cgFetch<Record<string, { usd?: number }>>(
      `/simple/price?ids=${encodeURIComponent(cgCoinId)}&vs_currencies=usd`,
      { apiKey, ttlSeconds: 20 }
    ).catch(() => null);
    const cgGlobalPrice = simple?.[cgCoinId]?.usd;
    if (typeof cgGlobalPrice === 'number' && cgGlobalPrice > 0) {
      refPrice = cgGlobalPrice;
      refSource = 'CoinGecko Global CEX & DEX Index';
    }
  }

  const { pools, tokenLogoByMint } = normalizePools(rawPools, poolsResp.included, refPrice, clipUsd);
  if (pools.length === 0) return null;

  const bestPool = pools[0];
  const infoAttr = tokenInfo?.data?.attributes;
  let logoUrl =
    getStaticLogo(mint, infoAttr?.coingecko_coin_id) ??
    sanitizeLogoUrl(infoAttr?.image?.small) ??
    sanitizeLogoUrl(infoAttr?.image_url) ??
    tokenLogoByMint.get(mint) ??
    null;
  if (!logoUrl) {
    const resolved = await resolveTokenMetadataBatch(apiKey, [mint]);
    logoUrl = resolved.get(mint)?.logoUrl ?? null;
  }
  const symbol = (infoAttr?.symbol ?? bestPool.pairName.split('/')[0]?.trim() ?? 'TOKEN').toUpperCase();
  const name = infoAttr?.name ?? symbol;

  const [ohlcv, jupQuote] = await Promise.all([
    fetchPoolOhlcv({
      apiKey,
      poolAddress: bestPool.poolAddress,
      timeframe,
      refPriceUsd: refPrice,
    }),
    fetchJupiterQuote({
      inputMint: USDC_MINT,
      outputMint: mint,
      amountRaw: String(Math.round(clipUsd * 1_000_000)),
      slippageBps: settings.maxImpactBps,
    }),
  ]);

  const holdersList = topHolders?.data?.attributes?.holders ?? [];
  const top10PctRaw =
    holdersList.length > 0
      ? holdersList.slice(0, 10).reduce((s, h) => s + parseNum(h.percentage), 0)
      : infoAttr?.holders?.distribution_percentage?.top_10 ?? null;
  const top10HolderPct = top10PctRaw !== null ? roundTo(top10PctRaw, 1) : null;

  const impactBps = jupQuote
    ? roundTo(Math.abs(parseNum(jupQuote.priceImpactPct)) * 10000, 1)
    : bestPool.estimatedImpactBps;

  const isStale = bestPool.volume24hUsd < 100;
  const gtScore = infoAttr?.gt_score ?? null;
  const security: SecurityMetrics = {
    top10HolderPct,
    holderCount: infoAttr?.holders?.count ?? null,
    gtScore: gtScore !== null ? roundTo(gtScore, 1) : null,
    isHoneypotSafe: gtScore === null || gtScore >= 40,
    hasLiquidityRisk: bestPool.liquidityUsd < settings.minLiquidityUsd,
    lastTradeTs: ohlcv.length > 0 ? ohlcv[ohlcv.length - 1].ts : null,
    isStale,
  };

  const guardrail = evaluateGuardrail({
    direction: 'buy',
    clipUsd,
    spreadBps: bestPool.spreadBps,
    impactBps,
    feeBps: bestPool.feeBps,
    liquidityUsd: bestPool.liquidityUsd,
    top10HolderPct,
    isStale,
    settings,
  });

  const liquidityCliff = computeLiquidityCliff(bestPool.liquidityUsd, bestPool.feeBps, {
    [clipUsd]: impactBps,
  });

  const totalLiq = roundTo(
    pools.reduce((s, p) => s + p.liquidityUsd, 0),
    2
  );
  const totalVol = roundTo(
    pools.reduce((s, p) => s + p.volume24hUsd, 0),
    2
  );

  const issuerQuote: ParityIssuerQuote = {
    coinId: cgCoinId ?? mint,
    symbol,
    name,
    issuerName: bestPool.dexName,
    mint,
    logoUrl,
    bestPoolAddress: bestPool.poolAddress,
    bestDexId: bestPool.dexId,
    bestDexName: bestPool.dexName,
    priceUsd: bestPool.priceUsd,
    liquidityUsd: totalLiq,
    volume24hUsd: totalVol,
    spreadBps: bestPool.spreadBps,
    estimatedImpactBps: impactBps,
    allInCostBps: roundTo(bestPool.spreadBps + impactBps + bestPool.feeBps, 1),
    allInCostUsd: roundTo((clipUsd * (bestPool.spreadBps + impactBps + bestPool.feeBps)) / 10000, 2),
    top10HolderPct,
    pools: pools.slice(0, 8),
  };

  const allIn = computeAllInFillCost({
    clipUsd,
    poolPriceUsd: bestPool.priceUsd,
    referencePriceUsd: refPrice,
    impactBps,
    feeBps: bestPool.feeBps,
    direction: 'buy',
    sourceLabel: `${refSource} + Jupiter Quote`,
  });

  const mathAudit: MathFormulaStep[] = [
    {
      label: 'Reference Benchmark',
      formula: 'Spread bps = ((Solana Pool Price - Reference Index) / Reference Index) * 10000',
      inputs: {
        poolPriceUsd: roundTo(bestPool.priceUsd, 6),
        referencePriceUsd: roundTo(refPrice, 6),
      },
      result: `${bestPool.spreadBps} bps`,
      source: refSource,
    },
    allIn.mathStep,
  ];

  return {
    asset: {
      id: mint,
      kind: 'crypto',
      assetType: 'crypto',
      symbol,
      displaySymbol: symbol,
      name,
      logoUrl,
      referencePriceUsd: refPrice,
      referenceSource: refSource,
      referenceUpdatedAt: new Date().toISOString(),
      marketHoursState: 'open',
      nextMarketEventTs: null,
      bestIssuer: issuerQuote,
      issuers: [issuerQuote],
      priceChange24hPct: bestPool.priceChange24hPct,
      totalSolanaLiquidityUsd: totalLiq,
      totalSolanaVolume24hUsd: totalVol,
      spreadBps: bestPool.spreadBps,
    },
    selectedMint: mint,
    selectedPool: bestPool,
    ohlcv,
    liquidityCliff,
    security,
    guardrail,
    mathAudit,
  };
}
