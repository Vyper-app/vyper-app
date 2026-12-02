const COINGECKO_BASE = 'https://pro-api.coingecko.com/api/v3';
const CG_MEM_CACHE = new Map<string, { expiresAt: number; data: unknown }>();
const MAX_CG_MEM_ENTRIES = 200;

function readCgMemCache<T>(key: string): T | null {
  const hit = CG_MEM_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    CG_MEM_CACHE.delete(key);
    return null;
  }
  return hit.data as T;
}

function writeCgMemCache(key: string, data: unknown, ttlSeconds: number): void {
  if (ttlSeconds <= 0) return;
  if (CG_MEM_CACHE.size >= MAX_CG_MEM_ENTRIES && !CG_MEM_CACHE.has(key)) {
    const oldestKey = CG_MEM_CACHE.keys().next().value;
    if (oldestKey !== undefined) CG_MEM_CACHE.delete(oldestKey);
  }
  CG_MEM_CACHE.set(key, {
    expiresAt: Date.now() + ttlSeconds * 1000,
    data,
  });
}

export interface CgFetchOptions {
  ttlSeconds?: number;
  apiKey: string;
}

export class CoinGeckoError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'CoinGeckoError';
    this.status = status;
  }
}

export async function cgFetch<T>(
  path: string,
  { apiKey, ttlSeconds = 20 }: CgFetchOptions
): Promise<T> {
  const cleanKey = apiKey?.trim();
  if (!cleanKey) {
    throw new CoinGeckoError('Missing COINGECKO_API_KEY secret', 500);
  }

  const url = `${COINGECKO_BASE}${path}`;
  if (ttlSeconds > 0) {
    const memHit = readCgMemCache<T>(url);
    if (memHit !== null) {
      return memHit;
    }
  }

  const cacheStorage =
    typeof caches !== 'undefined' && 'default' in caches
      ? (caches as unknown as { default: Cache }).default
      : null;

  const cacheKey = new Request(url, { method: 'GET' });
  if (cacheStorage && ttlSeconds > 0) {
    const cached = await cacheStorage.match(cacheKey);
    if (cached) {
      const data = (await cached.json()) as T;
      writeCgMemCache(url, data, ttlSeconds);
      return data;
    }
  }

  const startedAt = Date.now();
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'x-cg-pro-api-key': cleanKey,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    console.error(
      JSON.stringify({
        message: 'coingecko request failed',
        path,
        status: response.status,
        durationMs: Date.now() - startedAt,
        detail: bodyText.slice(0, 200),
      })
    );
    throw new CoinGeckoError(`CoinGecko HTTP ${response.status}`, response.status);
  }

  const payload = (await response.json()) as T;
  writeCgMemCache(url, payload, ttlSeconds);

  if (cacheStorage && ttlSeconds > 0) {
    try {
      const toCache = new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${ttlSeconds}`,
        },
      });
      await cacheStorage.put(cacheKey, toCache);
    } catch {
      // Ignore cache write errors during local dev or oversized responses
    }
  }

  return payload;
}

export interface CgRwaMarket {
  id: string;
  symbol: string;
  name: string;
  asset_type: 'stock' | 'etf' | 'commodity';
  image?: string;
  tokenized_market_data?: {
    current_price?: number;
    market_cap?: number;
    total_volume?: number;
    price_change_percentage_24h?: number;
  };
}

export interface CgRwaDetail {
  id: string;
  symbol: string;
  name: string;
  asset_type: 'stock' | 'etf' | 'commodity';
  image?: {
    thumb?: string;
    small?: string;
    large?: string;
  };
  tokenized_market_data?: {
    current_price?: number;
    market_cap?: number;
    total_volume?: number;
    price_change_percentage_24h?: number;
  };
  tokens?: Array<{
    id: string;
    symbol: string;
    name: string;
    platforms?: Record<string, string>;
    issuer_details?: {
      id?: string;
      name?: string;
    };
  }>;
}

export interface CgPoolResource {
  id: string;
  type: 'pool';
  attributes: {
    address: string;
    name: string;
    base_token_price_usd?: string | null;
    quote_token_price_usd?: string | null;
    reserve_in_usd?: string | null;
    pool_created_at?: string | null;
    fdv_usd?: string | null;
    market_cap_usd?: string | null;
    price_change_percentage?: {
      h24?: string | null;
      h1?: string | null;
    };
    volume_usd?: {
      h24?: string | null;
      h1?: string | null;
    };
    transactions?: {
      h24?: { buys?: number; sells?: number };
    };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

export interface CgIncludedEntity {
  id: string;
  type: 'token' | 'dex';
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    decimals?: number;
    image_url?: string | null;
    coingecko_coin_id?: string | null;
  };
}

export interface CgPoolsResponse {
  data: CgPoolResource[];
  included?: CgIncludedEntity[];
}

export interface CgTokenInfoResponse {
  data?: {
    id: string;
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      decimals?: number;
      image_url?: string | null;
      image?: { small?: string; large?: string; thumb?: string };
      gt_score?: number | null;
      coingecko_coin_id?: string | null;
      price_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string | null };
      holders?: { count?: number | null; distribution_percentage?: Record<string, number> };
    };
  };
}

export interface CgTopHoldersResponse {
  data?: {
    id: string;
    attributes?: {
      last_updated_at?: string;
      holders?: Array<{
        rank: number;
        address: string;
        label?: string | null;
        amount?: string;
        percentage?: string;
        value?: string;
      }>;
    };
  };
}

export interface CgOhlcvResponse {
  data?: {
    attributes?: {
      ohlcv_list?: Array<[number, number, number, number, number, number]>;
    };
  };
}

export interface CgTradeResource {
  id: string;
  attributes: {
    pool_address: string;
    pool_dex?: string;
    block_number: number;
    block_timestamp: string;
    tx_hash: string;
    tx_from_address: string;
    kind: 'buy' | 'sell';
    from_token_address: string;
    to_token_address: string;
    from_token_amount: string;
    to_token_amount: string;
    price_from_in_usd?: string | null;
    price_to_in_usd?: string | null;
    volume_in_usd?: string | null;
    is_anomalous?: boolean;
  };
}

export interface CgWalletBalancesResponse {
  data?: {
    attributes?: {
      wallet_address: string;
      total_value_usd?: string;
      total_holdings?: number;
      balances?: Array<{
        network: string;
        address: string;
        token_type?: string;
        name: string;
        symbol: string;
        decimals: number;
        coingecko_coin_id?: string | null;
        balance: string;
        price_usd?: string | null;
        value_usd?: string | null;
        h24_price_change_percentage?: string | null;
        total_reserve_in_usd?: string | null;
        logo_url?: string | null;
      }>;
    };
  };
}

export interface CgWalletPnlResponse {
  data?: {
    attributes?: {
      wallet_address: string;
      total_realized_pnl_usd?: string | null;
      total_unrealized_pnl_usd?: string | null;
      total_tokens?: number;
      token_stats?: Array<{
        address: string;
        symbol?: string;
        name?: string;
        realized_pnl_usd?: string | null;
        unrealized_pnl_usd?: string | null;
        total_buy_count?: number;
        total_sell_count?: number;
      }>;
    };
  };
}
