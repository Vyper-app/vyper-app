import { cgFetch } from './coingecko';
import { STATIC_LOGO_BY_COIN_ID, STATIC_LOGO_BY_MINT } from './staticLogos';

export interface ResolvedTokenMeta {
  logoUrl: string | null;
  symbol?: string;
  name?: string;
  coinId?: string | null;
}

interface CgMultiTokensResponse {
  data?: Array<{
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      image_url?: string | null;
      coingecko_coin_id?: string | null;
    };
  }>;
}

interface CgCoinMarketRow {
  id: string;
  image?: string | null;
}

interface JupTokenV2 {
  id?: string;
  symbol?: string;
  name?: string;
  icon?: string | null;
  logoURI?: string | null;
}

export function sanitizeLogoUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes('missing.png')) return null;
  if (
    trimmed.startsWith('/logos/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed;
  }
  return null;
}

export function getStaticLogo(mint: string, coinId?: string | null): string | null {
  return (
    STATIC_LOGO_BY_MINT[mint] ??
    (coinId ? STATIC_LOGO_BY_COIN_ID[coinId] : undefined) ??
    null
  );
}

async function fetchJupiterTokensV2Batch(mints: string[]): Promise<JupTokenV2[]> {
  if (mints.length === 0) return [];
  const query = mints.join(',');
  const url = `https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(query)}`;

  const cacheStorage =
    typeof caches !== 'undefined' && 'default' in caches
      ? (caches as unknown as { default: Cache }).default
      : null;
  const cacheKey = new Request(url, { method: 'GET' });

  if (cacheStorage) {
    const hit = await cacheStorage.match(cacheKey).catch(() => null);
    if (hit) {
      const parsed = (await hit.json().catch(() => null)) as JupTokenV2[] | null;
      if (Array.isArray(parsed)) return parsed;
    }
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return [];
    const items = (await res.json().catch(() => [])) as JupTokenV2[];
    if (!Array.isArray(items)) return [];

    if (cacheStorage) {
      try {
        await cacheStorage.put(
          cacheKey,
          new Response(JSON.stringify(items), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'public, max-age=86400',
            },
          }),
        );
      } catch {
        // Ignore edge cache put failures during local dev
      }
    }

    return items;
  } catch {
    return [];
  }
}

export async function resolveTokenMetadataBatch(
  apiKey: string,
  mints: string[],
  coinIdByMint?: Map<string, string>,
): Promise<Map<string, ResolvedTokenMeta>> {
  const result = new Map<string, ResolvedTokenMeta>();
  const uniqueMints = Array.from(new Set(mints.filter(Boolean))).slice(0, 60);
  const toResolve: string[] = [];

  // Tier 1: Local static icons bundled in Cloudflare Static Assets (0 ms)
  for (const mint of uniqueMints) {
    const knownCoinId = coinIdByMint?.get(mint) ?? null;
    const staticLogo = getStaticLogo(mint, knownCoinId);
    if (staticLogo) {
      result.set(mint, { logoUrl: staticLogo, coinId: knownCoinId });
    } else {
      toResolve.push(mint);
    }
  }

  if (toResolve.length === 0) return result;

  // Tier 2: Batched CoinGecko onchain multi-token lookup (up to 30 mints/req, 24h edge-cached)
  const chunks: string[][] = [];
  for (let i = 0; i < toResolve.length; i += 30) {
    chunks.push(toResolve.slice(i, i + 30));
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      const resp = await cgFetch<CgMultiTokensResponse>(
        `/onchain/networks/solana/tokens/multi/${chunk.join(',')}`,
        { apiKey, ttlSeconds: 86400 },
      ).catch(() => null);

      for (const item of resp?.data ?? []) {
        const attr = item.attributes;
        const addr = attr?.address;
        if (!addr) continue;
        const coinId = attr.coingecko_coin_id ?? coinIdByMint?.get(addr) ?? null;
        const logoUrl =
          getStaticLogo(addr, coinId) ?? sanitizeLogoUrl(attr.image_url);
        result.set(addr, {
          logoUrl,
          symbol: attr.symbol,
          name: attr.name,
          coinId,
        });
      }
    }),
  );

  // Fill placeholders for any mint omitted by /tokens/multi
  for (const mint of toResolve) {
    if (!result.has(mint)) {
      result.set(mint, {
        logoUrl: null,
        coinId: coinIdByMint?.get(mint) ?? null,
      });
    }
  }

  // Tier 3a: Single batched CoinGecko /coins/markets fallback for mints with a coinId but null image_url
  const missingWithCoinId = toResolve.filter((mint) => {
    const entry = result.get(mint);
    return !entry?.logoUrl && Boolean(entry?.coinId);
  });

  if (missingWithCoinId.length > 0) {
    const uniqueCoinIds = Array.from(
      new Set(missingWithCoinId.map((m) => result.get(m)!.coinId!)),
    ).slice(0, 30);
    const markets = await cgFetch<CgCoinMarketRow[]>(
      `/coins/markets?vs_currency=usd&ids=${encodeURIComponent(uniqueCoinIds.join(','))}`,
      { apiKey, ttlSeconds: 86400 },
    ).catch(() => []);

    const imgByCoinId = new Map<string, string>();
    for (const row of markets) {
      const clean = sanitizeLogoUrl(row.image);
      if (row.id && clean) imgByCoinId.set(row.id, clean);
    }

    for (const mint of missingWithCoinId) {
      const entry = result.get(mint)!;
      const img = entry.coinId ? imgByCoinId.get(entry.coinId) : undefined;
      if (img) {
        result.set(mint, { ...entry, logoUrl: img });
      }
    }
  }

  // Tier 3b: Strict 1200ms single batched Jupiter Tokens v2 fallback for brand-new unindexed mints
  const stillMissing = toResolve.filter((mint) => !result.get(mint)?.logoUrl).slice(0, 15);
  if (stillMissing.length > 0) {
    const jupItems = await fetchJupiterTokensV2Batch(stillMissing);
    const jupByMint = new Map<string, JupTokenV2>();
    for (const item of jupItems) {
      if (item.id) jupByMint.set(item.id, item);
    }

    for (const mint of stillMissing) {
      const hit = jupByMint.get(mint);
      if (!hit) continue;
      const prev = result.get(mint) ?? { logoUrl: null };
      const clean = sanitizeLogoUrl(hit.icon ?? hit.logoURI);
      if (clean || hit.symbol || hit.name) {
        result.set(mint, {
          ...prev,
          logoUrl: clean ?? prev.logoUrl,
          symbol: prev.symbol ?? hit.symbol,
          name: prev.name ?? hit.name,
        });
      }
    }
  }

  return result;
}
