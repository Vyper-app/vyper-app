import bs58 from 'bs58';
import type { LiveTickerEvent, SocialCallout } from '@shared/types';
import { DEFAULT_GUARDRAIL_SETTINGS } from '@shared/types';
import { evaluateGuardrail, roundTo } from '@shared/math';
import {
  cgFetch,
  type CgPoolsResponse,
  type CgRwaMarket,
  type CgTradeResource,
  type CgWalletBalancesResponse,
  type CgWalletPnlResponse,
} from './coingecko';
import { fetchReferenceQuote } from './reference';
import {
  CURATED_SOLANA_RWAS,
  formatDexName,
  MINT_TO_RWA_ID,
  normalizePools,
  parseNum,
} from './rwaCatalog';
import { getStaticLogo, sanitizeLogoUrl } from './tokenLogos';

export interface SignedCalloutPayload {
  callerAddress: string;
  mint: string;
  symbol: string;
  name: string;
  assetId: string;
  kind: 'rwa' | 'crypto';
  direction: 'buy' | 'sell';
  tradeSizeUsd: number;
  maxSpreadBps: number;
  note: string;
  timestamp: number;
  signature: string;
  verifiedProof?: 'verified_holding' | 'verified_trade';
  verifiedPositionUsd?: number;
  txHash?: string | null;
}

export async function verifyCalloutOnchainProof(
  apiKey: string,
  payload: SignedCalloutPayload
): Promise<
  | { ok: true; proof: 'verified_holding' | 'verified_trade'; verifiedUsd: number; txHash: string | null }
  | { ok: false; reason: string }
> {
  const acceptedMints = new Set<string>([payload.mint]);
  const rwaEntry = CURATED_SOLANA_RWAS.find((r) => r.id === payload.assetId);
  if (rwaEntry) {
    for (const iss of rwaEntry.issuers) acceptedMints.add(iss.mint);
  }

  const [balResp, tradesResp] = await Promise.all([
    cgFetch<CgWalletBalancesResponse>(
      `/onchain/wallets/${encodeURIComponent(payload.callerAddress)}/balances?networks=solana`,
      { apiKey, ttlSeconds: 15 }
    ).catch(() => null),
    cgFetch<{ data: CgTradeResource[] }>(
      `/onchain/networks/solana/wallets/${encodeURIComponent(payload.callerAddress)}/trades`,
      { apiKey, ttlSeconds: 15 }
    ).catch(() => ({ data: [] })),
  ]);

  let bestTradeUsd = 0;
  let bestTradeTx: string | null = null;
  for (const tr of tradesResp.data ?? []) {
    const attr = tr.attributes;
    if (
      acceptedMints.has(attr.from_token_address) ||
      acceptedMints.has(attr.to_token_address)
    ) {
      const vol = parseNum(attr.volume_in_usd);
      if (vol > bestTradeUsd) {
        bestTradeUsd = vol;
        bestTradeTx = attr.tx_hash ?? null;
      }
    }
  }

  if (bestTradeUsd >= 10) {
    return {
      ok: true,
      proof: 'verified_trade',
      verifiedUsd: roundTo(bestTradeUsd, 0),
      txHash: bestTradeTx,
    };
  }

  let bestHoldingUsd = 0;
  for (const b of balResp?.data?.attributes?.balances ?? []) {
    if (acceptedMints.has(b.address)) {
      const val = parseNum(b.value_usd);
      if (val > bestHoldingUsd) bestHoldingUsd = val;
    }
  }

  if (bestHoldingUsd >= 10) {
    return {
      ok: true,
      proof: 'verified_holding',
      verifiedUsd: roundTo(bestHoldingUsd, 0),
      txHash: null,
    };
  }

  return {
    ok: false,
    reason: `Onchain proof required: wallet holds under $10 and has no recent Solana swap for ${payload.symbol}.`,
  };
}

const CALLOUTS_CACHE_KEY = 'https://vyper.internal/signed-callouts';
const CALLOUTS_KV_KEY = 'signed-callouts:v1';

export function buildCanonicalCalloutMessage(p: Omit<SignedCalloutPayload, 'signature'>): string {
  return [
    'Vyper Callout',
    `Wallet:${p.callerAddress}`,
    `Mint:${p.mint}`,
    `Side:${p.direction}`,
    `SizeUsd:${p.tradeSizeUsd}`,
    `MaxSpreadBps:${p.maxSpreadBps}`,
    `Note:${p.note}`,
    `Ts:${p.timestamp}`,
  ].join('|');
}

export async function verifyCalloutSignature(payload: SignedCalloutPayload): Promise<boolean> {
  try {
    const pubkeyBytes = bs58.decode(payload.callerAddress);
    const sigBytes = bs58.decode(payload.signature);
    if (pubkeyBytes.length !== 32 || sigBytes.length !== 64) return false;
    const message = buildCanonicalCalloutMessage(payload);
    const msgBytes = new TextEncoder().encode(message);
    const key = await crypto.subtle.importKey(
      'raw',
      Uint8Array.from(pubkeyBytes),
      'Ed25519',
      false,
      ['verify']
    );
    return await crypto.subtle.verify(
      'Ed25519',
      key,
      Uint8Array.from(sigBytes),
      msgBytes
    );
  } catch {
    return false;
  }
}

let memorySignedCallouts: SignedCalloutPayload[] = [];

export async function saveSignedCallout(
  payload: SignedCalloutPayload,
  kv?: KVNamespace
): Promise<void> {
  const existing = await readStoredSignedCallouts(kv);
  const merged = [payload, ...existing.filter((x) => x.signature !== payload.signature)].slice(
    0,
    50
  );
  memorySignedCallouts = merged;

  if (kv) {
    try {
      await kv.put(CALLOUTS_KV_KEY, JSON.stringify(merged));
    } catch {
      // Fall back cleanly if KV write fails
    }
  }

  const cacheStorage =
    typeof caches !== 'undefined' && 'default' in caches
      ? (caches as unknown as { default: Cache }).default
      : null;

  if (!cacheStorage) return;

  try {
    await cacheStorage.put(
      new Request(CALLOUTS_CACHE_KEY),
      new Response(JSON.stringify(merged), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' },
      })
    );
  } catch {
    // Ignore cache write errors
  }
}

async function readStoredSignedCallouts(kv?: KVNamespace): Promise<SignedCalloutPayload[]> {
  let kvList: SignedCalloutPayload[] = [];
  if (kv) {
    try {
      const parsed = (await kv.get(CALLOUTS_KV_KEY, 'json')) as SignedCalloutPayload[] | null;
      if (Array.isArray(parsed)) kvList = parsed;
    } catch {
      // Fall back to cache / isolate memory
    }
  }

  const cacheStorage =
    typeof caches !== 'undefined' && 'default' in caches
      ? (caches as unknown as { default: Cache }).default
      : null;

  let cachedList: SignedCalloutPayload[] = [];
  if (cacheStorage) {
    try {
      const hit = await cacheStorage.match(CALLOUTS_CACHE_KEY);
      if (hit) {
        const parsed = (await hit.json()) as SignedCalloutPayload[];
        if (Array.isArray(parsed)) cachedList = parsed;
      }
    } catch {
      // Fall back to isolate memory store
    }
  }

  const bySig = new Map<string, SignedCalloutPayload>();
  for (const item of [...kvList, ...memorySignedCallouts, ...cachedList]) {
    if (item?.signature && !bySig.has(item.signature)) {
      bySig.set(item.signature, item);
    }
  }

  return Array.from(bySig.values())
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
    .slice(0, 50);
}

function shortAddr(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 4)}..${addr.slice(-4)}`;
}

const CALLOUT_RWA_IDS = ['nvidia', 'tesla', 'spdr-s-p-500-etf-trust', 'gold'] as const;

export async function buildCalloutsAndTicker(
  apiKey: string,
  originUrl = '',
  kv?: KVNamespace
): Promise<{ callouts: SocialCallout[]; ticker: LiveTickerEvent[] }> {
  const [rwaMarketsList, trendingResp, storedSigned] = await Promise.all([
    cgFetch<CgRwaMarket[]>('/rwas/markets?per_page=25&page=1', {
      apiKey,
      ttlSeconds: 30,
    }).catch((err) => {
      console.error(
        JSON.stringify({
          message: 'callout rwa markets fetch failed',
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return [] as CgRwaMarket[];
    }),
    cgFetch<CgPoolsResponse>(
      '/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex',
      { apiKey, ttlSeconds: 25 }
    ).catch((err) => {
      console.error(
        JSON.stringify({
          message: 'callout trending pools fetch failed',
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return { data: [], included: [] } as CgPoolsResponse;
    }),
    readStoredSignedCallouts(kv),
  ]);

  const marketById = new Map(rwaMarketsList.map((m) => [m.id, m]));
  const calloutRwaEntries = CALLOUT_RWA_IDS.map((id) =>
    CURATED_SOLANA_RWAS.find((r) => r.id === id)
  ).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry) && entry.issuers.length > 0);

  // Query only flagship primary issuers (4 pools + 4 ref quotes <= 11 subrequests) to stay well below Workers 50-subrequest limit
  const rwaPoolResults = await Promise.all(
    calloutRwaEntries.map(async (entry) => {
      const primary = entry.issuers[0];
      const marketRow = marketById.get(entry.id);
      const fallbackPrice = marketRow?.tokenized_market_data?.current_price ?? 0;

      const [refQuote, poolsResp] = await Promise.all([
        fetchReferenceQuote(entry.id, fallbackPrice),
        cgFetch<CgPoolsResponse>(
          `/onchain/networks/solana/tokens/${primary.mint}/pools?include=base_token,quote_token,dex`,
          { apiKey, ttlSeconds: 20 }
        ).catch((err) => {
          console.error(
            JSON.stringify({
              message: 'callout rwa pool fetch failed',
              mint: primary.mint,
              error: err instanceof Error ? err.message : String(err),
            })
          );
          return { data: [], included: [] } as CgPoolsResponse;
        }),
      ]);

      return { entry, primary, marketRow, refQuote, poolsResp };
    })
  );

  const poolCandidates: Array<{
    poolAddress: string;
    kind: 'rwa' | 'crypto';
    assetId: string;
    mint: string;
    symbol: string;
    name: string;
    logoUrl: string | null;
    issuerName: string | null;
    livePriceUsd: number;
    referencePriceUsd: number;
    spreadBps: number;
    liquidityUsd: number;
    betterIssuerSymbol: string | null;
    betterIssuerMint: string | null;
    betterIssuerSpreadBps: number | null;
  }> = [];

  for (const { entry, primary, marketRow, refQuote, poolsResp } of rwaPoolResults) {
    const refPrice = refQuote.priceUsd > 0 ? refQuote.priceUsd : marketRow?.tokenized_market_data?.current_price ?? 0;
    const { pools, tokenLogoByMint } = normalizePools(
      poolsResp.data ?? [],
      poolsResp.included,
      refPrice,
      2500
    );
    const liquidPool = pools.find((p) => p.liquidityUsd >= 5000) ?? pools[0] ?? null;
    if (!liquidPool) continue;

    const totalLiq = roundTo(
      pools.reduce((acc, p) => acc + p.liquidityUsd, 0),
      2
    );
    const logoUrl =
      getStaticLogo(primary.mint, primary.coinId) ??
      tokenLogoByMint.get(primary.mint) ??
      sanitizeLogoUrl(marketRow?.image) ??
      null;

    poolCandidates.push({
      poolAddress: liquidPool.poolAddress,
      kind: 'rwa',
      assetId: entry.id,
      mint: primary.mint,
      symbol: primary.symbol,
      name: entry.name,
      logoUrl,
      issuerName: primary.issuerName,
      livePriceUsd: liquidPool.priceUsd,
      referencePriceUsd: refPrice,
      spreadBps: liquidPool.spreadBps,
      liquidityUsd: totalLiq > 0 ? totalLiq : liquidPool.liquidityUsd,
      betterIssuerSymbol: null,
      betterIssuerMint: null,
      betterIssuerSpreadBps: null,
    });
  }

  // Extract up to 3 top non-RWA trending Solana pools without extra token lookup fanout
  const tokenMeta = new Map<
    string,
    { symbol: string; name: string; logoUrl: string | null; coinId: string | null }
  >();
  const dexMeta = new Map<string, string>();
  for (const inc of trendingResp.included ?? []) {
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

  const seenCryptoMints = new Set<string>();
  let cryptoCount = 0;
  for (const pool of trendingResp.data ?? []) {
    const mint = pool.relationships?.base_token?.data?.id?.replace('solana_', '') ?? '';
    if (!mint || seenCryptoMints.has(mint) || MINT_TO_RWA_ID.has(mint)) continue;
    const priceUsd = parseNum(pool.attributes.base_token_price_usd);
    const liquidityUsd = parseNum(pool.attributes.reserve_in_usd);
    if (priceUsd <= 0 || liquidityUsd <= 0) continue;

    seenCryptoMints.add(mint);
    const meta = tokenMeta.get(mint);
    const dexId = pool.relationships?.dex?.data?.id ?? 'solana-dex';
    const dexName = dexMeta.get(dexId) ?? formatDexName(dexId);

    poolCandidates.push({
      poolAddress: pool.attributes.address,
      kind: 'crypto',
      assetId: mint,
      mint,
      symbol: meta?.symbol ?? pool.attributes.name.split('/')[0]?.trim() ?? 'TOKEN',
      name: meta?.name ?? 'Solana Token',
      logoUrl: getStaticLogo(mint, meta?.coinId) ?? meta?.logoUrl ?? null,
      issuerName: dexName,
      livePriceUsd: priceUsd,
      referencePriceUsd: priceUsd,
      spreadBps: 0,
      liquidityUsd: roundTo(liquidityUsd, 2),
      betterIssuerSymbol: null,
      betterIssuerMint: null,
      betterIssuerSpreadBps: null,
    });
    cryptoCount += 1;
    if (cryptoCount >= 3) break;
  }

  // Fetch recent live trades across selected candidates (<= 7 fetches)
  const tradeBatches = await Promise.all(
    poolCandidates.map(async (cand) => {
      const resp = await cgFetch<{ data: CgTradeResource[] }>(
        `/onchain/networks/solana/pools/${cand.poolAddress}/trades`,
        { apiKey, ttlSeconds: 15 }
      ).catch((err) => {
        console.error(
          JSON.stringify({
            message: 'callout pool trades fetch failed',
            pool: cand.poolAddress,
            error: err instanceof Error ? err.message : String(err),
          })
        );
        return { data: [] };
      });
      const allValid = (resp.data ?? []).filter((t) => parseNum(t.attributes.volume_in_usd) > 0);
      const bigTrades = allValid.filter((t) => parseNum(t.attributes.volume_in_usd) >= 150);
      const selectedTrades =
        bigTrades.length >= 2
          ? bigTrades
          : allValid.filter((t) => parseNum(t.attributes.volume_in_usd) >= 25);
      const finalPoolTrades = selectedTrades.length > 0 ? selectedTrades : allValid;
      const limit = cand.kind === 'rwa' ? 3 : 2;
      return { cand, trades: finalPoolTrades.slice(0, limit) };
    })
  );

  // Pick top 6 unique callers (signed callers first, then highest trade volume) to stay well under Workers 50-subrequest limit
  const sortedTradeAddresses = tradeBatches
    .flatMap((b) => b.trades)
    .sort((a, b) => parseNum(b.attributes.volume_in_usd) - parseNum(a.attributes.volume_in_usd))
    .map((t) => t.attributes.tx_from_address);

  const callerAddresses = Array.from(
    new Set([...storedSigned.map((s) => s.callerAddress), ...sortedTradeAddresses])
  ).slice(0, 6);

  const pnlByCaller = new Map<string, number>();
  await Promise.all(
    callerAddresses.map(async (addr) => {
      const pnl = await cgFetch<CgWalletPnlResponse>(
        `/onchain/wallets/${encodeURIComponent(addr)}/pnl?networks=solana`,
        { apiKey, ttlSeconds: 60 }
      ).catch(() => null);
      const val = pnl?.data?.attributes?.total_realized_pnl_usd;
      if (val !== undefined && val !== null) {
        pnlByCaller.set(addr, roundTo(parseNum(val), 0));
      }
    })
  );

  const candidateByMint = new Map(poolCandidates.map((c) => [c.mint, c]));
  const candidateByAssetId = new Map(poolCandidates.map((c) => [c.assetId, c]));
  const callouts: SocialCallout[] = [];
  const baseOrigin = originUrl.replace(/\/$/, '');

  // 1. Add verified signed user callouts first
  for (const s of storedSigned) {
    const matchedCand = candidateByMint.get(s.mint) ?? candidateByAssetId.get(s.assetId) ?? null;
    const livePriceUsd = matchedCand?.livePriceUsd ?? 0;
    const referencePriceUsd = matchedCand?.referencePriceUsd ?? livePriceUsd;
    const spreadBps = matchedCand?.spreadBps ?? 0;
    const liquidityUsd = matchedCand?.liquidityUsd ?? 100000;

    const verdict = evaluateGuardrail({
      direction: s.direction,
      clipUsd: s.tradeSizeUsd,
      spreadBps,
      impactBps: 15,
      liquidityUsd,
      top10HolderPct: null,
      isStale: false,
      settings: {
        ...DEFAULT_GUARDRAIL_SETTINGS,
        maxSpreadBps: s.maxSpreadBps,
      },
    });

    const blinkParams = new URLSearchParams({
      asset: s.assetId,
      mint: s.mint,
      maxSpreadBps: String(s.maxSpreadBps),
    });

    callouts.push({
      id: `signed_${s.signature.slice(0, 12)}`,
      source: 'signed',
      callerAddress: s.callerAddress,
      callerShort: shortAddr(s.callerAddress),
      callerRealizedPnlUsd: pnlByCaller.get(s.callerAddress) ?? null,
      callerWinRatePct: null,
      kind: s.kind,
      assetId: s.assetId,
      mint: s.mint,
      symbol: s.symbol,
      name: s.name,
      logoUrl: matchedCand?.logoUrl ?? getStaticLogo(s.mint) ?? null,
      issuerName: matchedCand?.issuerName ?? null,
      direction: s.direction,
      tradeSizeUsd: s.verifiedPositionUsd ?? s.tradeSizeUsd,
      maxSpreadBps: s.maxSpreadBps,
      note: s.note,
      createdAt: new Date(s.timestamp).toISOString(),
      txHash: s.txHash ?? null,
      livePriceUsd,
      referencePriceUsd,
      spreadBps,
      liquidityUsd,
      top10HolderPct: null,
      guardStatus: verdict.status,
      guardReasonLabel: verdict.status === 'PASS' ? 'Fair Price' : verdict.reasons[0]?.label ?? 'Price Warning',
      verifiedProof: s.verifiedProof ?? 'verified_holding',
      verifiedPositionUsd: s.verifiedPositionUsd ?? s.tradeSizeUsd,
      betterIssuerSymbol: null,
      betterIssuerMint: null,
      betterIssuerSpreadBps: null,
      blinkUrl: `${baseOrigin}/api/actions/guarded-swap?${blinkParams.toString()}`,
    });
  }

  // 2. Add live onchain whale trades from CoinGecko pool feeds
  for (const { cand, trades } of tradeBatches) {
    for (const tr of trades) {
      const attr = tr.attributes;
      const sizeUsd = roundTo(parseNum(attr.volume_in_usd), 0);
      const direction = attr.kind;
      const verdict = evaluateGuardrail({
        direction,
        clipUsd: Math.min(sizeUsd, 5000),
        spreadBps: cand.spreadBps,
        impactBps: 18,
        liquidityUsd: cand.liquidityUsd,
        top10HolderPct: null,
        isStale: false,
        settings: DEFAULT_GUARDRAIL_SETTINGS,
        betterIssuer:
          cand.betterIssuerSymbol && cand.betterIssuerMint && cand.betterIssuerSpreadBps !== null
            ? {
                symbol: cand.betterIssuerSymbol,
                mint: cand.betterIssuerMint,
                spreadBps: cand.betterIssuerSpreadBps,
              }
            : null,
      });

      const blinkParams = new URLSearchParams({
        asset: cand.assetId,
        mint: cand.mint,
        maxSpreadBps: String(DEFAULT_GUARDRAIL_SETTINGS.maxSpreadBps),
      });

      const reasonLabel =
        verdict.status === 'PASS'
          ? 'Fair Price'
          : verdict.suggestedIssuerSymbol
            ? `Use ${verdict.suggestedIssuerSymbol}`
            : verdict.reasons[0]?.label ?? 'Price Warning';

      callouts.push({
        id: tr.id,
        source: 'onchain',
        callerAddress: attr.tx_from_address,
        callerShort: shortAddr(attr.tx_from_address),
        callerRealizedPnlUsd: pnlByCaller.get(attr.tx_from_address) ?? null,
        callerWinRatePct: null,
        kind: cand.kind,
        assetId: cand.assetId,
        mint: cand.mint,
        symbol: cand.symbol,
        name: cand.name,
        logoUrl: cand.logoUrl,
        issuerName: cand.issuerName,
        direction,
        tradeSizeUsd: sizeUsd,
        maxSpreadBps: DEFAULT_GUARDRAIL_SETTINGS.maxSpreadBps,
        note: `${direction === 'buy' ? 'Accumulated' : 'Reduced'} on ${formatPoolDex(attr.pool_dex)}`,
        createdAt: attr.block_timestamp,
        txHash: attr.tx_hash,
        livePriceUsd: cand.livePriceUsd,
        referencePriceUsd: cand.referencePriceUsd,
        spreadBps: cand.spreadBps,
        liquidityUsd: cand.liquidityUsd,
        top10HolderPct: null,
        guardStatus: verdict.status,
        guardReasonLabel: reasonLabel,
        verifiedProof: 'onchain_tx',
        verifiedPositionUsd: sizeUsd,
        betterIssuerSymbol: verdict.suggestedIssuerSymbol,
        betterIssuerMint: verdict.suggestedMint,
        betterIssuerSpreadBps: cand.betterIssuerSpreadBps,
        blinkUrl: `${baseOrigin}/api/actions/guarded-swap?${blinkParams.toString()}`,
      });
    }
  }

  // Sort signed callouts first, then by timestamp descending
  callouts.sort((a, b) => {
    if (a.source !== b.source) return a.source === 'signed' ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const ticker: LiveTickerEvent[] = callouts.slice(0, 14).map((c) => ({
    id: c.id,
    kind: c.kind,
    assetId: c.assetId,
    mint: c.mint,
    symbol: c.symbol,
    logoUrl: c.logoUrl,
    direction: c.direction,
    sizeUsd: c.tradeSizeUsd,
    callerShort: c.callerShort,
    spreadBps: c.spreadBps,
    guardStatus: c.guardStatus,
    timestamp: c.createdAt,
  }));

  return { callouts, ticker };
}

function formatPoolDex(dex?: string): string {
  if (!dex) return 'Solana DEX';
  if (dex.includes('raydium')) return 'Raydium CLMM';
  if (dex.includes('meteora')) return 'Meteora DLMM';
  if (dex.includes('orca')) return 'Orca';
  if (dex.includes('pumpswap')) return 'PumpSwap';
  return dex;
}
