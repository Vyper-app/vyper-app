import { Hono } from 'hono';
import {
  DEFAULT_GUARDRAIL_SETTINGS,
  type GuardrailSettings,
  type ParityAssetSummary,
  type PayCurrency,
  type QuoteResponse,
} from '@shared/types';
import {
  computeAllInFillCost,
  computeConstantProductImpactBps,
  evaluateGuardrail,
  inferDexFeeBps,
  roundTo,
} from '@shared/math';
import {
  cgFetch,
  type CgPoolsResponse,
  type CgTokenInfoResponse,
} from './lib/coingecko';
import {
  buildJupiterSwapTransaction,
  fetchJupiterQuote,
  SOL_MINT,
  USDC_MINT,
} from './lib/jupiter';
import {
  buildCalloutsAndTicker,
  saveSignedCallout,
  type SignedCalloutPayload,
  verifyCalloutOnchainProof,
  verifyCalloutSignature,
} from './lib/callouts';
import {
  buildCryptoAssetDetail,
  buildCryptoTrendingAndDetail,
  buildParityMarkets,
  buildRwaDetail,
  CURATED_SOLANA_RWAS,
  fetchPoolOhlcv,
  MINT_TO_RWA_ID,
  normalizeChartTimeframe,
  parseNum,
} from './lib/rwaCatalog';
import { fetchWalletAudit, fetchWalletPortfolio } from './lib/walletAudit';
import {
  getStaticLogo,
  resolveTokenMetadataBatch,
  sanitizeLogoUrl,
} from './lib/tokenLogos';
import { actionsRouter } from './routes/actions';

const DEMO_WALLETS = [
  {
    address: 'Hasda78TSaT9bjiPxDBvP4GpohFpP3TDTaJEcCYK5kyN',
    label: 'RWA Whale',
  },
  {
    address: 'GSkHkY5Jx6L8vu1R2ZGqjnCeTEDEKp5XoWbDvjpisWsW',
    label: 'TSLAx Trader',
  },
  {
    address: 'AC8Nzj5NsStKNjLGoSEhpKK7ifhbpVBoCexAURYuxp6u',
    label: 'Active Alpha',
  },
];

function parseGuardrailSettings(c: { req: { query: (k: string) => string | undefined } }): GuardrailSettings {
  const maxSpreadBps = Number(c.req.query('maxSpreadBps') ?? DEFAULT_GUARDRAIL_SETTINGS.maxSpreadBps);
  const maxImpactBps = Number(c.req.query('maxImpactBps') ?? DEFAULT_GUARDRAIL_SETTINGS.maxImpactBps);
  const maxTop10Pct = Number(c.req.query('maxTop10Pct') ?? DEFAULT_GUARDRAIL_SETTINGS.maxTop10Pct);
  const minLiquidityUsd = Number(c.req.query('minLiquidityUsd') ?? DEFAULT_GUARDRAIL_SETTINGS.minLiquidityUsd);
  const blockStale = c.req.query('blockStale') !== 'false';

  return {
    maxSpreadBps: Number.isFinite(maxSpreadBps) ? maxSpreadBps : DEFAULT_GUARDRAIL_SETTINGS.maxSpreadBps,
    maxImpactBps: Number.isFinite(maxImpactBps) ? maxImpactBps : DEFAULT_GUARDRAIL_SETTINGS.maxImpactBps,
    maxTop10Pct: Number.isFinite(maxTop10Pct) ? maxTop10Pct : DEFAULT_GUARDRAIL_SETTINGS.maxTop10Pct,
    minLiquidityUsd: Number.isFinite(minLiquidityUsd) ? minLiquidityUsd : DEFAULT_GUARDRAIL_SETTINGS.minLiquidityUsd,
    blockStale,
  };
}

type WorkerBindings = Env & {
  JUPITER_API_KEY?: string;
  VYPER_CALLOUTS?: KVNamespace;
};

async function fetchSolPriceUsd(apiKey: string): Promise<number> {
  const res = await cgFetch<{ solana?: { usd?: number } }>(
    '/simple/price?ids=solana&vs_currencies=usd',
    { apiKey, ttlSeconds: 30 }
  ).catch(() => null);
  const price = res?.solana?.usd;
  return typeof price === 'number' && Number.isFinite(price) && price > 0 ? price : 150;
}

const app = new Hono<{ Bindings: WorkerBindings }>();

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      message: 'worker unhandled error',
      path: c.req.path,
      error: err instanceof Error ? err.message : String(err),
    })
  );
  return c.json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
});

app.get('/api/health', (c) => {
  return c.json({
    ok: true,
    service: 'vyper',
    hasCoinGeckoKey: Boolean(c.env.COINGECKO_API_KEY?.trim()),
    hasPersistentStorage: Boolean(c.env.VYPER_CALLOUTS),
    timestamp: new Date().toISOString(),
    demoWallets: DEMO_WALLETS,
  });
});

app.get('/api/sol-price', async (c) => {
  const priceUsd = await fetchSolPriceUsd(c.env.COINGECKO_API_KEY);
  return c.json({
    priceUsd: roundTo(priceUsd, 4),
    updatedAt: new Date().toISOString(),
  });
});

app.get('/api/chart/:poolAddress', async (c) => {
  const poolAddress = c.req.param('poolAddress');
  const timeframe = normalizeChartTimeframe(c.req.query('timeframe'));
  const refPrice = parseNum(c.req.query('refPrice'));
  const ohlcv = await fetchPoolOhlcv({
    apiKey: c.env.COINGECKO_API_KEY,
    poolAddress,
    timeframe,
    refPriceUsd: refPrice > 0 ? refPrice : undefined,
  });
  return c.json({ poolAddress, timeframe, ohlcv });
});

app.get('/api/parity/markets', async (c) => {
  const clipUsd = Math.max(50, Number(c.req.query('clipUsd') ?? 1000));
  const items = await buildParityMarkets(c.env.COINGECKO_API_KEY, clipUsd);
  return c.json({ items, updatedAt: new Date().toISOString() });
});

app.get('/api/crypto/trending', async (c) => {
  const clipUsd = Math.max(50, Number(c.req.query('clipUsd') ?? 1000));
  const items = await buildCryptoTrendingAndDetail(c.env.COINGECKO_API_KEY, clipUsd);
  return c.json({ items, updatedAt: new Date().toISOString() });
});

app.get('/api/parity/asset/:idOrMint', async (c) => {
  const idOrMint = c.req.param('idOrMint');
  const mint = c.req.query('mint');
  const clipUsd = Math.max(50, Number(c.req.query('clipUsd') ?? 1000));
  const timeframe = normalizeChartTimeframe(c.req.query('timeframe'));
  const settings = parseGuardrailSettings(c);

  const isKnownRwaId = CURATED_SOLANA_RWAS.some((r) => r.id === idOrMint);
  const isKnownRwaMint = MINT_TO_RWA_ID.has(idOrMint);

  const detail =
    isKnownRwaId || isKnownRwaMint
      ? await buildRwaDetail({
          apiKey: c.env.COINGECKO_API_KEY,
          idOrMint,
          selectedMint: mint ?? (isKnownRwaMint ? idOrMint : undefined),
          clipUsd,
          settings,
          timeframe,
        })
      : await buildCryptoAssetDetail({
          apiKey: c.env.COINGECKO_API_KEY,
          mint: mint ?? idOrMint,
          clipUsd,
          settings,
          timeframe,
        });

  if (!detail) {
    // Try RWA fallback by ID in case it's a dynamic CoinGecko RWA slug
    const dynamicRwa = await buildRwaDetail({
      apiKey: c.env.COINGECKO_API_KEY,
      idOrMint,
      selectedMint: mint,
      clipUsd,
      settings,
      timeframe,
    });
    if (!dynamicRwa) {
      return c.json({ error: 'Asset not found on Solana' }, 404);
    }
    return c.json(dynamicRwa);
  }

  return c.json(detail);
});

app.get('/api/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim();
  if (!q) return c.json({ items: [] as ParityAssetSummary[] });

  const qLower = q.toLowerCase();
  const rwaMarkets = await buildParityMarkets(c.env.COINGECKO_API_KEY, 1000);
  const rwaMatches = rwaMarkets.filter(
    (m) =>
      m.symbol.toLowerCase().includes(qLower) ||
      m.name.toLowerCase().includes(qLower) ||
      m.issuers.some(
        (i) => i.symbol.toLowerCase().includes(qLower) || i.mint.toLowerCase() === qLower
      )
  );

  const poolsResp = await cgFetch<CgPoolsResponse>(
    `/onchain/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token,quote_token,dex`,
    { apiKey: c.env.COINGECKO_API_KEY, ttlSeconds: 20 }
  ).catch(() => ({ data: [], included: [] }));

  const tokenMeta = new Map<string, { symbol: string; name: string; logoUrl: string | null }>();
  const dexMeta = new Map<string, string>();
  for (const inc of poolsResp.included ?? []) {
    if (inc.type === 'token' && inc.attributes?.address) {
      tokenMeta.set(inc.attributes.address, {
        symbol: inc.attributes.symbol ?? 'SPL',
        name: inc.attributes.name ?? 'Solana Token',
        logoUrl:
          getStaticLogo(inc.attributes.address, inc.attributes.coingecko_coin_id) ??
          sanitizeLogoUrl(inc.attributes.image_url),
      });
    }
    if (inc.type === 'dex' && inc.attributes?.name) {
      dexMeta.set(inc.id, inc.attributes.name);
    }
  }

  const seen = new Set<string>(rwaMatches.flatMap((r) => r.issuers.map((i) => i.mint)));
  const cryptoMatches: ParityAssetSummary[] = [];

  for (const p of poolsResp.data ?? []) {
    const mint = p.relationships?.base_token?.data?.id?.replace('solana_', '') ?? '';
    if (!mint || seen.has(mint)) continue;
    const priceUsd = parseNum(p.attributes.base_token_price_usd);
    const liq = parseNum(p.attributes.reserve_in_usd);
    if (priceUsd <= 0 || liq <= 0) continue;
    seen.add(mint);
    const meta = tokenMeta.get(mint);
    const dexId = p.relationships?.dex?.data?.id ?? 'solana-dex';
    const feeBps = inferDexFeeBps(dexId);
    const impactBps = computeConstantProductImpactBps(1000, liq, feeBps);

    const issuer = {
      coinId: mint,
      symbol: meta?.symbol ?? p.attributes.name.split('/')[0]?.trim() ?? 'TOKEN',
      name: meta?.name ?? 'Solana Token',
      issuerName: dexMeta.get(dexId) ?? dexId,
      mint,
      logoUrl: meta?.logoUrl ?? null,
      bestPoolAddress: p.attributes.address,
      bestDexId: dexId,
      bestDexName: dexMeta.get(dexId) ?? dexId,
      priceUsd,
      liquidityUsd: roundTo(liq, 2),
      volume24hUsd: roundTo(parseNum(p.attributes.volume_usd?.h24), 2),
      spreadBps: 0,
      estimatedImpactBps: roundTo(Math.max(0, impactBps - feeBps), 1),
      allInCostBps: impactBps,
      allInCostUsd: roundTo((1000 * impactBps) / 10000, 2),
      top10HolderPct: null,
      pools: [],
    };

    cryptoMatches.push({
      id: mint,
      kind: 'crypto',
      assetType: 'crypto',
      symbol: issuer.symbol,
      displaySymbol: issuer.symbol,
      name: issuer.name,
      logoUrl: issuer.logoUrl,
      referencePriceUsd: priceUsd,
      referenceSource: 'Solana Pool Reference',
      referenceUpdatedAt: new Date().toISOString(),
      marketHoursState: 'open',
      nextMarketEventTs: null,
      bestIssuer: issuer,
      issuers: [issuer],
      priceChange24hPct: parseNum(p.attributes.price_change_percentage?.h24),
      totalSolanaLiquidityUsd: issuer.liquidityUsd,
      totalSolanaVolume24hUsd: issuer.volume24hUsd,
      spreadBps: 0,
    });
    if (cryptoMatches.length >= 10) break;
  }

  const missingSearchMints = cryptoMatches
    .filter((item) => !item.logoUrl)
    .map((item) => item.bestIssuer.mint);
  if (missingSearchMints.length > 0) {
    const resolved = await resolveTokenMetadataBatch(c.env.COINGECKO_API_KEY, missingSearchMints);
    for (const item of cryptoMatches) {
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

  return c.json({ items: [...rwaMatches, ...cryptoMatches] });
});

app.get('/api/quote', async (c) => {
  const mint = c.req.query('mint');
  if (!mint) return c.json({ error: 'Missing mint parameter' }, 400);

  const assetId = c.req.query('assetId') ?? mint;
  const direction = (c.req.query('direction') === 'sell' ? 'sell' : 'buy') as 'buy' | 'sell';
  const requestedPayCurrency: PayCurrency =
    c.req.query('payCurrency') === 'SOL' ? 'SOL' : 'USDC';
  const resolvedPayCurrency: PayCurrency =
    mint === SOL_MINT ? 'USDC' : requestedPayCurrency;

  const rawPayAmountUi = Number(c.req.query('payAmountUi'));
  const hasPayAmountUi = Number.isFinite(rawPayAmountUi) && rawPayAmountUi > 0;
  const rawAmountUsd = Number(c.req.query('amountUsd') ?? 1000);
  const requestedUsd = Number.isFinite(rawAmountUsd) && rawAmountUsd > 0 ? rawAmountUsd : 1000;
  const settings = parseGuardrailSettings(c);

  const isRwa = MINT_TO_RWA_ID.has(mint) || CURATED_SOLANA_RWAS.some((r) => r.id === assetId);
  const [detail, solPriceUsd] = await Promise.all([
    isRwa
      ? buildRwaDetail({
          apiKey: c.env.COINGECKO_API_KEY,
          idOrMint: MINT_TO_RWA_ID.get(mint)?.rwaId ?? assetId,
          selectedMint: mint,
          clipUsd: Math.max(10, requestedUsd),
          settings,
        })
      : buildCryptoAssetDetail({
          apiKey: c.env.COINGECKO_API_KEY,
          mint,
          clipUsd: Math.max(10, requestedUsd),
          settings,
        }),
    resolvedPayCurrency === 'SOL'
      ? fetchSolPriceUsd(c.env.COINGECKO_API_KEY)
      : Promise.resolve(0),
  ]);

  if (!detail) return c.json({ error: 'Unable to load asset pools' }, 404);

  const tokenInfo = await cgFetch<CgTokenInfoResponse>(
    `/onchain/networks/solana/tokens/${mint}/info`,
    { apiKey: c.env.COINGECKO_API_KEY, ttlSeconds: 300 }
  ).catch(() => null);

  const tokenDecimals = tokenInfo?.data?.attributes?.decimals ?? 6;
  const activeIssuer = detail.asset.issuers.find((i) => i.mint === mint) ?? detail.asset.bestIssuer;
  const poolPriceUsd = activeIssuer.priceUsd > 0 ? activeIssuer.priceUsd : 1;

  const settlementMint = resolvedPayCurrency === 'SOL' ? SOL_MINT : USDC_MINT;
  const settlementDecimals = resolvedPayCurrency === 'SOL' ? 9 : 6;
  const effectiveSolPriceUsd = resolvedPayCurrency === 'SOL' ? solPriceUsd : undefined;

  let amountUsd = requestedUsd;
  let inAmountUi: number;
  if (direction === 'buy') {
    if (hasPayAmountUi) {
      inAmountUi = rawPayAmountUi;
      amountUsd =
        resolvedPayCurrency === 'SOL'
          ? rawPayAmountUi * solPriceUsd
          : rawPayAmountUi;
    } else {
      amountUsd = Math.max(1, requestedUsd);
      inAmountUi =
        resolvedPayCurrency === 'SOL'
          ? amountUsd / Math.max(1, solPriceUsd)
          : amountUsd;
    }
  } else {
    if (hasPayAmountUi) {
      inAmountUi = rawPayAmountUi;
      amountUsd = rawPayAmountUi * poolPriceUsd;
    } else {
      amountUsd = Math.max(1, requestedUsd);
      inAmountUi = amountUsd / poolPriceUsd;
    }
  }
  amountUsd = Math.max(0.5, amountUsd);

  const inputMint = direction === 'buy' ? settlementMint : mint;
  const outputMint = direction === 'buy' ? mint : settlementMint;
  const inDecimals = direction === 'buy' ? settlementDecimals : tokenDecimals;
  const outDecimals = direction === 'buy' ? tokenDecimals : settlementDecimals;
  const inAmountRaw = String(Math.max(1, Math.round(inAmountUi * 10 ** inDecimals)));

  const jupApiKey = c.env.JUPITER_API_KEY;
  const jup = await fetchJupiterQuote({
    inputMint,
    outputMint,
    amountRaw: inAmountRaw,
    slippageBps: settings.maxImpactBps,
    apiKey: jupApiKey,
  });

  const outAmountUi = jup
    ? Number(jup.outAmount) / 10 ** outDecimals
    : direction === 'buy'
      ? amountUsd / poolPriceUsd
      : resolvedPayCurrency === 'SOL'
        ? amountUsd / Math.max(1, solPriceUsd)
        : amountUsd;

  const impactBps = jup
    ? roundTo(Math.abs(parseNum(jup.priceImpactPct)) * 10000, 1)
    : activeIssuer.estimatedImpactBps;
  const feeBps = detail.selectedPool?.feeBps ?? 25;

  const outUsd =
    direction === 'buy'
      ? outAmountUi * poolPriceUsd
      : resolvedPayCurrency === 'SOL'
        ? outAmountUi * solPriceUsd
        : outAmountUi;

  const effectivePriceUsd =
    direction === 'buy'
      ? outAmountUi > 0
        ? amountUsd / outAmountUi
        : poolPriceUsd
      : inAmountUi > 0
        ? outUsd / inAmountUi
        : poolPriceUsd;

  const refPrice =
    detail.asset.referencePriceUsd > 0 ? detail.asset.referencePriceUsd : poolPriceUsd;

  const allIn = computeAllInFillCost({
    clipUsd: amountUsd,
    poolPriceUsd: effectivePriceUsd,
    referencePriceUsd: refPrice,
    impactBps,
    feeBps,
    direction,
    sourceLabel: jup ? 'Jupiter Quote + Reference Feed' : 'CoinGecko Pool Model',
  });

  const better =
    detail.asset.bestIssuer.mint !== mint
      ? {
          symbol: detail.asset.bestIssuer.symbol,
          mint: detail.asset.bestIssuer.mint,
          spreadBps: detail.asset.bestIssuer.spreadBps,
        }
      : null;

  const guardrail = evaluateGuardrail({
    direction,
    clipUsd: amountUsd,
    spreadBps: allIn.spreadBps,
    impactBps,
    feeBps,
    liquidityUsd: detail.selectedPool?.liquidityUsd ?? activeIssuer.liquidityUsd,
    top10HolderPct: detail.security.top10HolderPct,
    isStale: detail.security.isStale,
    settings,
    betterIssuer: better,
  });

  const payload: QuoteResponse = {
    inputMint,
    outputMint,
    payCurrency: resolvedPayCurrency,
    solPriceUsd: effectiveSolPriceUsd ? roundTo(effectiveSolPriceUsd, 4) : undefined,
    inAmountRaw,
    outAmountRaw: jup ? jup.outAmount : String(Math.round(outAmountUi * 10 ** outDecimals)),
    inAmountUi: roundTo(inAmountUi, 6),
    outAmountUi: roundTo(outAmountUi, 6),
    outUsd: roundTo(outUsd, 2),
    clipUsd: roundTo(amountUsd, 2),
    priceImpactBps: impactBps,
    routeLabel: jup ? jup.routeLabels.join(' + ') : activeIssuer.bestDexName ?? 'Pool Model',
    routeSource: jup ? 'jupiter' : 'pool_model',
    effectivePriceUsd: roundTo(effectivePriceUsd, 6),
    referencePriceUsd: roundTo(refPrice, 6),
    spreadBps: allIn.spreadBps,
    feeBps,
    allInCostBps: allIn.allInCostBps,
    allInCostUsd: allIn.allInCostUsd,
    guardrail,
    quoteResponseRaw: jup?.raw ?? null,
    mathAudit: [allIn.mathStep, ...detail.mathAudit.slice(0, 2)],
  };

  return c.json(payload);
});

app.post('/api/swap', async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    userPublicKey?: string;
    quoteResponse?: Record<string, unknown>;
    guardStatus?: string;
    override?: boolean;
  } | null;

  if (!body?.userPublicKey || !body?.quoteResponse) {
    return c.json({ error: 'Missing userPublicKey or quoteResponse' }, 400);
  }

  if (body.guardStatus === 'BLOCKED' && !body.override) {
    return c.json(
      { error: 'Execution blocked by Vyper Guardrail. Adjust clip size or override.' },
      400
    );
  }

  const jupApiKey = (c.env as Env & { JUPITER_API_KEY?: string }).JUPITER_API_KEY;
  const tx = await buildJupiterSwapTransaction({
    quoteResponse: body.quoteResponse,
    userPublicKey: body.userPublicKey,
    apiKey: jupApiKey,
  });

  if (!tx) {
    return c.json({ error: 'Failed to build Jupiter transaction' }, 502);
  }

  return c.json(tx);
});

const ALLOWED_RPC_METHODS = new Set([
  'getLatestBlockhash',
  'getBalance',
  'getAccountInfo',
  'getMultipleAccounts',
  'getTokenAccountBalance',
  'getTokenAccountsByOwner',
  'getSignatureStatuses',
  'getTransaction',
  'getFeeForMessage',
  'getMinimumBalanceForRentExemption',
  'getSlot',
  'getBlockHeight',
  'getEpochInfo',
  'simulateTransaction',
  'sendTransaction',
  'isBlockhashValid',
  'getRecentPrioritizationFees',
]);

app.post('/api/rpc', async (c) => {
  const payload = (await c.req.json().catch(() => null)) as
    | { method?: unknown }
    | Array<{ method?: unknown }>
    | null;
  if (!payload || (Array.isArray(payload) && (payload.length === 0 || payload.length > 10))) {
    return c.json({ error: 'Invalid JSON-RPC payload' }, 400);
  }

  const items = Array.isArray(payload) ? payload : [payload];
  for (const item of items) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.method !== 'string' ||
      !ALLOWED_RPC_METHODS.has(item.method)
    ) {
      return c.json({ error: 'RPC method not allowed' }, 403);
    }
  }

  const configuredRpc = c.env.SOLANA_RPC_URL?.trim();
  const isDefaultPublicMainnet =
    !configuredRpc || configuredRpc === 'https://api.mainnet-beta.solana.com';
  const rpcCandidates = Array.from(
    new Set(
      isDefaultPublicMainnet
        ? [
            'https://solana-rpc.publicnode.com',
            'https://solana.drpc.org',
            'https://api.mainnet-beta.solana.com',
          ]
        : [
            configuredRpc,
            'https://solana-rpc.publicnode.com',
            'https://solana.drpc.org',
            'https://api.mainnet-beta.solana.com',
          ]
    )
  );

  let lastStatus = 502;
  let lastText = JSON.stringify({ error: 'Solana RPC upstream unreachable' });
  let lastType = 'application/json';

  for (const rpcUrl of rpcCandidates) {
    try {
      const upstream = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const text = await upstream.text();
      if (upstream.ok) {
        return new Response(text, {
          status: upstream.status,
          headers: {
            'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json',
          },
        });
      }
      lastStatus = upstream.status;
      lastText = text;
      lastType = upstream.headers.get('Content-Type') ?? 'application/json';
      if (upstream.status !== 403 && upstream.status !== 429 && upstream.status < 500) {
        break;
      }
    } catch (err) {
      lastStatus = 502;
      lastText = JSON.stringify({
        error: err instanceof Error ? err.message : 'Solana RPC upstream unreachable',
      });
    }
  }

  return new Response(lastText, {
    status: lastStatus,
    headers: { 'Content-Type': lastType },
  });
});

app.get('/api/wallet/:address/portfolio', async (c) => {
  const address = c.req.param('address');
  const demo = DEMO_WALLETS.find((w) => w.address === address);
  const portfolio = await fetchWalletPortfolio(
    c.env.COINGECKO_API_KEY,
    address,
    demo?.label ?? null
  );
  return c.json(portfolio);
});

app.get('/api/wallet/:address/audit', async (c) => {
  const address = c.req.param('address');
  const audit = await fetchWalletAudit(c.env.COINGECKO_API_KEY, address);
  return c.json(audit);
});

app.get('/api/callouts', async (c) => {
  const origin = new URL(c.req.url).origin;
  const data = await buildCalloutsAndTicker(
    c.env.COINGECKO_API_KEY,
    origin,
    c.env.VYPER_CALLOUTS
  );
  return c.json({ ...data, updatedAt: new Date().toISOString() });
});

app.post('/api/callouts', async (c) => {
  const body = (await c.req.json().catch(() => null)) as SignedCalloutPayload | null;
  if (!body || !body.callerAddress || !body.mint || !body.signature) {
    return c.json({ error: 'Missing required signed callout fields' }, 400);
  }

  const valid = await verifyCalloutSignature(body);
  if (!valid) {
    return c.json({ error: 'Invalid Ed25519 wallet signature' }, 401);
  }

  if (!Number.isFinite(body.timestamp) || Math.abs(Date.now() - body.timestamp) > 10 * 60 * 1000) {
    return c.json({ error: 'Callout signature expired. Sign again.' }, 400);
  }

  const proof = await verifyCalloutOnchainProof(c.env.COINGECKO_API_KEY, body);
  if (!proof.ok) {
    return c.json({ error: proof.reason }, 403);
  }

  await saveSignedCallout(
    {
      ...body,
      tradeSizeUsd: proof.verifiedUsd,
      verifiedProof: proof.proof,
      verifiedPositionUsd: proof.verifiedUsd,
      txHash: proof.txHash,
      note: body.note.slice(0, 100).trim(),
    },
    c.env.VYPER_CALLOUTS
  );

  const origin = new URL(c.req.url).origin;
  const data = await buildCalloutsAndTicker(
    c.env.COINGECKO_API_KEY,
    origin,
    c.env.VYPER_CALLOUTS
  );
  return c.json({ ok: true, ...data });
});

app.get('/api/ticker', async (c) => {
  const origin = new URL(c.req.url).origin;
  const data = await buildCalloutsAndTicker(
    c.env.COINGECKO_API_KEY,
    origin,
    c.env.VYPER_CALLOUTS
  );
  return c.json({ ticker: data.ticker, updatedAt: new Date().toISOString() });
});

app.route('/', actionsRouter);

export default app;
