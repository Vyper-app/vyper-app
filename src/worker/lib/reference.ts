import type { MarketHoursState } from '@shared/types';

export interface ReferenceQuote {
  priceUsd: number;
  prevCloseUsd: number | null;
  source: string;
  updatedAt: string;
  marketHoursState: MarketHoursState;
  nextMarketEventTs: number | null;
  intradaySeries: Array<{ ts: number; price: number }>;
}

const RWA_TO_YAHOO_SYMBOL: Record<string, { yahoo: string; pythQuery?: string; kind: 'equity' | 'metal' }> = {
  nvidia: { yahoo: 'NVDA', pythQuery: 'NVDA', kind: 'equity' },
  'spdr-s-p-500-etf-trust': { yahoo: 'SPY', pythQuery: 'SPY', kind: 'equity' },
  'invesco-qqq-etf': { yahoo: 'QQQ', pythQuery: 'QQQ', kind: 'equity' },
  'alphabet-class-a': { yahoo: 'GOOGL', pythQuery: 'GOOGL', kind: 'equity' },
  microstrategy: { yahoo: 'MSTR', pythQuery: 'MSTR', kind: 'equity' },
  'circle-internet-group': { yahoo: 'CRCL', pythQuery: 'CRCL', kind: 'equity' },
  apple: { yahoo: 'AAPL', pythQuery: 'AAPL', kind: 'equity' },
  tesla: { yahoo: 'TSLA', pythQuery: 'TSLA', kind: 'equity' },
  amazon: { yahoo: 'AMZN', pythQuery: 'AMZN', kind: 'equity' },
  'meta-platforms': { yahoo: 'META', pythQuery: 'META', kind: 'equity' },
  microsoft: { yahoo: 'MSFT', pythQuery: 'MSFT', kind: 'equity' },
  gold: { yahoo: 'GC=F', kind: 'metal' },
  silver: { yahoo: 'SI=F', kind: 'metal' },
};

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        regularMarketTime?: number;
        fullExchangeName?: string;
        marketState?: string;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
  };
}

interface PythFeedMeta {
  id: string;
  market_hours?: {
    is_open?: boolean;
    next_open?: number;
    next_close?: number;
  };
  attributes?: {
    symbol?: string;
  };
}

export function deriveUsEquityMarketHours(nowMs = Date.now()): MarketHoursState {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date(nowMs));
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const mins = hour * 60 + minute;

  if (weekday === 'Sat' || weekday === 'Sun') return 'closed';
  if (mins >= 570 && mins < 960) return 'open';
  if ((mins >= 240 && mins < 570) || (mins >= 960 && mins < 1200)) return 'after_hours';
  return 'closed';
}

const REF_MEM_CACHE = new Map<string, { expiresAt: number; data: ReferenceQuote }>();
const MAX_REF_MEM_ENTRIES = 40;
const REF_TTL_MS = 30_000;

function writeRefMemCache(key: string, quote: ReferenceQuote): void {
  if (REF_MEM_CACHE.size >= MAX_REF_MEM_ENTRIES && !REF_MEM_CACHE.has(key)) {
    const oldestKey = REF_MEM_CACHE.keys().next().value;
    if (oldestKey !== undefined) REF_MEM_CACHE.delete(oldestKey);
  }
  REF_MEM_CACHE.set(key, {
    expiresAt: Date.now() + REF_TTL_MS,
    data: quote,
  });
}

export async function fetchReferenceQuote(
  rwaId: string,
  fallbackPriceUsd: number,
  fallbackSource = 'CoinGecko RWA Index'
): Promise<ReferenceQuote> {
  const mapping = RWA_TO_YAHOO_SYMBOL[rwaId];
  const fallbackState: MarketHoursState =
    mapping?.kind === 'metal' ? 'open' : mapping ? deriveUsEquityMarketHours() : 'unknown';

  if (!mapping) {
    return {
      priceUsd: fallbackPriceUsd,
      prevCloseUsd: null,
      source: fallbackSource,
      updatedAt: new Date().toISOString(),
      marketHoursState: fallbackState,
      nextMarketEventTs: null,
      intradaySeries: [],
    };
  }

  const memHit = REF_MEM_CACHE.get(rwaId);
  if (memHit) {
    if (Date.now() < memHit.expiresAt) {
      return memHit.data;
    }
    REF_MEM_CACHE.delete(rwaId);
  }

  const cacheStorage =
    typeof caches !== 'undefined' && 'default' in caches
      ? (caches as unknown as { default: Cache }).default
      : null;

  const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(mapping.yahoo)}?interval=15m&range=5d`;
  const pythUrl = mapping.pythQuery
    ? `https://hermes.pyth.network/v2/price_feeds?query=${encodeURIComponent(mapping.pythQuery)}&asset_type=equity`
    : null;

  const [yahooRes, pythRes] = await Promise.all([
    (async () => {
      try {
        if (cacheStorage) {
          const hit = await cacheStorage.match(yahooUrl);
          if (hit) return (await hit.json()) as YahooChartResponse;
        }
        const r = await fetch(yahooUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!r.ok) return null;
        const json = (await r.json()) as YahooChartResponse;
        if (cacheStorage) {
          await cacheStorage
            .put(
              yahooUrl,
              new Response(JSON.stringify(json), {
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=30' },
              })
            )
            .catch(() => {});
        }
        return json;
      } catch {
        return null;
      }
    })(),
    (async () => {
      if (!pythUrl) return null;
      try {
        if (cacheStorage) {
          const hit = await cacheStorage.match(pythUrl);
          if (hit) return (await hit.json()) as PythFeedMeta[];
        }
        const r = await fetch(pythUrl);
        if (!r.ok) return null;
        const json = (await r.json()) as PythFeedMeta[];
        if (cacheStorage) {
          await cacheStorage
            .put(
              pythUrl,
              new Response(JSON.stringify(json), {
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
              })
            )
            .catch(() => {});
        }
        return json;
      } catch {
        return null;
      }
    })(),
  ]);

  const result = yahooRes?.chart?.result?.[0];
  const meta = result?.meta;
  const timestamps = result?.timestamp ?? [];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];

  const intradaySeries: Array<{ ts: number; price: number }> = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const px = closes[i];
    if (typeof px === 'number' && Number.isFinite(px) && px > 0) {
      intradaySeries.push({ ts: timestamps[i], price: px });
    }
  }

  const pythEquity = pythRes?.find((f) => f.attributes?.symbol?.startsWith('Equity.US.')) ?? pythRes?.[0];
  let marketHoursState: MarketHoursState = fallbackState;
  let nextMarketEventTs: number | null = null;

  if (pythEquity?.market_hours) {
    if (pythEquity.market_hours.is_open) {
      marketHoursState = 'open';
      nextMarketEventTs = pythEquity.market_hours.next_close ?? null;
    } else {
      marketHoursState = deriveUsEquityMarketHours();
      nextMarketEventTs = pythEquity.market_hours.next_open ?? null;
    }
  } else if (mapping.kind === 'metal') {
    marketHoursState = 'open';
  }

  const regularPrice = meta?.regularMarketPrice;
  if (typeof regularPrice === 'number' && Number.isFinite(regularPrice) && regularPrice > 0) {
    const updatedSec = meta?.regularMarketTime;
    const resolved: ReferenceQuote = {
      priceUsd: regularPrice,
      prevCloseUsd: meta?.chartPreviousClose ?? null,
      source: mapping.kind === 'metal' ? 'COMEX Futures Reference' : `${meta?.fullExchangeName ?? 'US Equity'} Reference`,
      updatedAt: updatedSec ? new Date(updatedSec * 1000).toISOString() : new Date().toISOString(),
      marketHoursState,
      nextMarketEventTs,
      intradaySeries,
    };
    writeRefMemCache(rwaId, resolved);
    return resolved;
  }

  return {
    priceUsd: fallbackPriceUsd,
    prevCloseUsd: null,
    source: fallbackSource,
    updatedAt: new Date().toISOString(),
    marketHoursState,
    nextMarketEventTs,
    intradaySeries,
  };
}
