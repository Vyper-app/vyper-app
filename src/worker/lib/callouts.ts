import bs58 from 'bs58';
import type { LiveTickerEvent, SocialCallout } from '@shared/types';
import { DEFAULT_GUARDRAIL_SETTINGS } from '@shared/types';
import { evaluateGuardrail, roundTo } from '@shared/math';
import {
  cgFetch,
  type CgTradeResource,
  type CgWalletBalancesResponse,
  type CgWalletPnlResponse,
} from './coingecko';
import {
  buildCryptoTrendingAndDetail,
  buildParityMarkets,
  CURATED_SOLANA_RWAS,
  parseNum,
} from './rwaCatalog';
import { getStaticLogo } from './tokenLogos';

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

export async function saveSignedCallout(payload: SignedCalloutPayload): Promise<void> {
  const cacheStorage =
    typeof caches !== 'undefined' && 'default' in caches
      ? (caches as unknown as { default: Cache }).default
      : null;

  if (!cacheStorage) return;

  try {
    const existing = await readStoredSignedCallouts();
    const merged = [payload, ...existing.filter((x) => x.signature !== payload.signature)].slice(
      0,
      25
    );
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

async function readStoredSignedCallouts(): Promise<SignedCalloutPayload[]> {
  const cacheStorage =
    typeof caches !== 'undefined' && 'default' in caches
      ? (caches as unknown as { default: Cache }).default
      : null;

  if (!cacheStorage) return [];

  try {
    const hit = await cacheStorage.match(CALLOUTS_CACHE_KEY);
    if (!hit) return [];
    const list = (await hit.json()) as SignedCalloutPayload[];
    return Array.isArray(list) ? list.slice(0, 25) : [];
  } catch {
    return [];
  }
}

function shortAddr(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 4)}..${addr.slice(-4)}`;
}

export async function buildCalloutsAndTicker(
  apiKey: string,
  originUrl = ''
): Promise<{ callouts: SocialCallout[]; ticker: LiveTickerEvent[] }> {
  const [rwaMarkets, cryptoMarkets, storedSigned] = await Promise.all([
    buildParityMarkets(apiKey, 2500),
    buildCryptoTrendingAndDetail(apiKey, 1000),
    readStoredSignedCallouts(),
  ]);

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

  for (const rwa of rwaMarkets.slice(0, 5)) {
    for (const issuer of rwa.issuers.slice(0, 2)) {
      if (!issuer.bestPoolAddress) continue;
      const better = rwa.bestIssuer.mint !== issuer.mint ? rwa.bestIssuer : null;
      poolCandidates.push({
        poolAddress: issuer.bestPoolAddress,
        kind: 'rwa',
        assetId: rwa.id,
        mint: issuer.mint,
        symbol: issuer.symbol,
        name: rwa.name,
        logoUrl: issuer.logoUrl ?? rwa.logoUrl,
        issuerName: issuer.issuerName,
        livePriceUsd: issuer.priceUsd,
        referencePriceUsd: rwa.referencePriceUsd,
        spreadBps: issuer.spreadBps,
        liquidityUsd: issuer.liquidityUsd,
        betterIssuerSymbol: better ? better.symbol : null,
        betterIssuerMint: better ? better.mint : null,
        betterIssuerSpreadBps: better ? better.spreadBps : null,
      });
    }
  }

  for (const cr of cryptoMarkets.slice(0, 4)) {
    const poolAddr = cr.bestIssuer.bestPoolAddress;
    if (!poolAddr) continue;
    poolCandidates.push({
      poolAddress: poolAddr,
      kind: 'crypto',
      assetId: cr.id,
      mint: cr.bestIssuer.mint,
      symbol: cr.symbol,
      name: cr.name,
      logoUrl: cr.logoUrl,
      issuerName: cr.bestIssuer.bestDexName,
      livePriceUsd: cr.bestIssuer.priceUsd,
      referencePriceUsd: cr.referencePriceUsd,
      spreadBps: cr.spreadBps,
      liquidityUsd: cr.totalSolanaLiquidityUsd,
      betterIssuerSymbol: null,
      betterIssuerMint: null,
      betterIssuerSpreadBps: null,
    });
  }

  // Fetch recent live trades across top pools in parallel
  const tradeBatches = await Promise.all(
    poolCandidates.slice(0, 8).map(async (cand) => {
      const resp = await cgFetch<{ data: CgTradeResource[] }>(
        `/onchain/networks/solana/pools/${cand.poolAddress}/trades`,
        { apiKey, ttlSeconds: 15 }
      ).catch(() => ({ data: [] }));
      const significant = (resp.data ?? [])
        .filter((t) => parseNum(t.attributes.volume_in_usd) >= 150)
        .slice(0, 2);
      return { cand, trades: significant };
    })
  );

  // Pick top unique callers to enrich with real CoinGecko Wallet PnL
  const callerAddresses = Array.from(
    new Set([
      ...storedSigned.map((s) => s.callerAddress),
      ...tradeBatches.flatMap((b) => b.trades.map((t) => t.attributes.tx_from_address)),
    ])
  ).slice(0, 12);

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

  const callouts: SocialCallout[] = [];
  const baseOrigin = originUrl.replace(/\/$/, '');

  // 1. Add verified signed user callouts first
  for (const s of storedSigned) {
    const matchedRwa = rwaMarkets.find((r) => r.id === s.assetId || r.issuers.some((i) => i.mint === s.mint));
    const matchedCrypto = cryptoMarkets.find((c) => c.bestIssuer.mint === s.mint);
    const livePriceUsd =
      matchedRwa?.issuers.find((i) => i.mint === s.mint)?.priceUsd ??
      matchedRwa?.bestIssuer.priceUsd ??
      matchedCrypto?.bestIssuer.priceUsd ??
      0;
    const referencePriceUsd = matchedRwa?.referencePriceUsd ?? matchedCrypto?.referencePriceUsd ?? livePriceUsd;
    const spreadBps =
      matchedRwa?.issuers.find((i) => i.mint === s.mint)?.spreadBps ??
      matchedRwa?.spreadBps ??
      matchedCrypto?.spreadBps ??
      0;
    const liquidityUsd =
      matchedRwa?.issuers.find((i) => i.mint === s.mint)?.liquidityUsd ??
      matchedRwa?.totalSolanaLiquidityUsd ??
      matchedCrypto?.totalSolanaLiquidityUsd ??
      100000;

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
      logoUrl:
        matchedRwa?.logoUrl ??
        matchedCrypto?.logoUrl ??
        getStaticLogo(s.mint) ??
        null,
      issuerName: matchedRwa?.issuers.find((i) => i.mint === s.mint)?.issuerName ?? null,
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
      guardReasonLabel: verdict.status === 'PASS' ? 'Parity OK' : verdict.reasons[0]?.label ?? 'Guard Blocked',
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
          ? 'Parity OK'
          : verdict.suggestedIssuerSymbol
            ? `Use ${verdict.suggestedIssuerSymbol}`
            : verdict.reasons[0]?.label ?? 'Guard Blocked';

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
