import { Hono } from 'hono';
import { DEFAULT_GUARDRAIL_SETTINGS } from '@shared/types';
import { buildJupiterSwapTransaction, fetchJupiterQuote, USDC_MINT } from '../lib/jupiter';
import { buildCryptoAssetDetail, buildRwaDetail } from '../lib/rwaCatalog';

export const actionsRouter = new Hono<{ Bindings: Env }>();

const ACTION_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Content-Encoding, Accept-Encoding',
  'X-Action-Version': '2.1.3',
  'X-Blockchain-Ids': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
};

actionsRouter.use('*', async (c, next) => {
  await next();
  for (const [k, v] of Object.entries(ACTION_HEADERS)) {
    c.header(k, v);
  }
});

actionsRouter.options('*', (c) => c.body(null, 204));

actionsRouter.get('/actions.json', (c) => {
  return c.json({
    rules: [
      {
        pathPattern: '/api/actions/**',
        apiPath: '/api/actions/**',
      },
    ],
  });
});

actionsRouter.get('/api/actions/guarded-swap', async (c) => {
  const asset = c.req.query('asset') ?? 'nvidia';
  const mintParam = c.req.query('mint');
  const maxSpreadBps = Number(c.req.query('maxSpreadBps') ?? DEFAULT_GUARDRAIL_SETTINGS.maxSpreadBps);
  const clipUsd = Number(c.req.query('amount') ?? 500);

  const detail =
    (await buildRwaDetail({
      apiKey: c.env.COINGECKO_API_KEY,
      idOrMint: asset,
      selectedMint: mintParam,
      clipUsd,
      settings: { ...DEFAULT_GUARDRAIL_SETTINGS, maxSpreadBps },
    })) ??
    (await buildCryptoAssetDetail({
      apiKey: c.env.COINGECKO_API_KEY,
      mint: mintParam ?? asset,
      clipUsd,
      settings: { ...DEFAULT_GUARDRAIL_SETTINGS, maxSpreadBps },
    }));

  if (!detail) {
    return c.json({ message: 'Asset not found' }, 404);
  }

  const issuer = detail.asset.issuers.find((i) => i.mint === detail.selectedMint) ?? detail.asset.bestIssuer;
  const spreadSign = issuer.spreadBps > 0 ? `+${issuer.spreadBps}` : `${issuer.spreadBps}`;
  const isCaution = detail.guardrail.status === 'BLOCKED';
  const statusLabel = isCaution
    ? `Guard Caution (${spreadSign} bps)`
    : `Parity OK (${spreadSign} bps)`;
  const bestAltNote =
    isCaution && detail.guardrail.suggestedIssuerSymbol
      ? ` Best route: ${detail.guardrail.suggestedIssuerSymbol}.`
      : isCaution
        ? ` Best available route selected.`
        : '';
  const cautionReason = isCaution
    ? ` Caution: ${detail.guardrail.reasons[0]?.detail ?? 'Parity guardrail triggered'}.${bestAltNote}`
    : '';

  const origin = new URL(c.req.url).origin;
  const baseHref = `${origin}/api/actions/guarded-swap?asset=${encodeURIComponent(asset)}&mint=${encodeURIComponent(issuer.mint)}&maxSpreadBps=${maxSpreadBps}${isCaution ? '&override=true' : ''}`;
  const suffix = isCaution ? ' (Caution)' : '';

  return c.json({
    type: 'action',
    icon:
      detail.asset.logoUrl ??
      'https://coin-images.coingecko.com/coins/images/6319/large/usdc.png?1696506694',
    title: `Vyper Guarded Swap: ${issuer.symbol}`,
    description: `${statusLabel} | Ref $${detail.asset.referencePriceUsd.toFixed(2)} | Cap ${maxSpreadBps} bps.${cautionReason}`,
    label: `Buy ${issuer.symbol}${suffix}`,
    links: {
      actions: [
        {
          type: 'transaction',
          label: `Buy $100${suffix}`,
          href: `${baseHref}&amount=100`,
        },
        {
          type: 'transaction',
          label: `Buy $500${suffix}`,
          href: `${baseHref}&amount=500`,
        },
        {
          type: 'transaction',
          label: `Buy $1,000${suffix}`,
          href: `${baseHref}&amount=1000`,
        },
        {
          type: 'transaction',
          label: `Buy Custom${suffix}`,
          href: `${baseHref}&amount={amount}`,
          parameters: [
            {
              name: 'amount',
              label: 'USDC Amount',
              required: true,
            },
          ],
        },
      ],
    },
  });
});

actionsRouter.post('/api/actions/guarded-swap', async (c) => {
  const asset = c.req.query('asset') ?? 'nvidia';
  const mintParam = c.req.query('mint');
  const maxSpreadBps = Number(c.req.query('maxSpreadBps') ?? DEFAULT_GUARDRAIL_SETTINGS.maxSpreadBps);
  const amountUsd = Math.max(1, Number(c.req.query('amount') ?? 100));

  const body = (await c.req.json().catch(() => ({}))) as { account?: string };
  if (!body.account) {
    return c.json({ message: 'Missing Solana account public key' }, 400);
  }

  const rwaDetail = await buildRwaDetail({
    apiKey: c.env.COINGECKO_API_KEY,
    idOrMint: asset,
    selectedMint: mintParam,
    clipUsd: amountUsd,
    settings: { ...DEFAULT_GUARDRAIL_SETTINGS, maxSpreadBps },
  });

  const detail =
    rwaDetail ??
    (await buildCryptoAssetDetail({
      apiKey: c.env.COINGECKO_API_KEY,
      mint: mintParam ?? asset,
      clipUsd: amountUsd,
      settings: { ...DEFAULT_GUARDRAIL_SETTINGS, maxSpreadBps },
    }));

  if (!detail) {
    return c.json({ message: 'Unable to verify asset parity' }, 404);
  }

  const override = c.req.query('override') === 'true';
  if (detail.guardrail.status === 'BLOCKED' && !override) {
    const primaryReason = detail.guardrail.reasons[0]?.detail ?? 'Parity guardrail breached';
    const altNote = detail.guardrail.suggestedIssuerSymbol
      ? ` Try ${detail.guardrail.suggestedIssuerSymbol} instead.`
      : '';
    return c.json(
      {
        message: `Blocked by Vyper Guard: ${primaryReason}.${altNote}`,
      },
      400
    );
  }

  const jupApiKey = (c.env as Env & { JUPITER_API_KEY?: string }).JUPITER_API_KEY;
  const quote = await fetchJupiterQuote({
    inputMint: USDC_MINT,
    outputMint: detail.selectedMint,
    amountRaw: String(Math.round(amountUsd * 1_000_000)),
    slippageBps: DEFAULT_GUARDRAIL_SETTINGS.maxImpactBps,
    apiKey: jupApiKey,
  });

  if (!quote) {
    return c.json({ message: 'No Jupiter route available for this asset right now' }, 400);
  }

  const txResult = await buildJupiterSwapTransaction({
    quoteResponse: quote.raw,
    userPublicKey: body.account,
    apiKey: jupApiKey,
  });

  if (!txResult) {
    return c.json({ message: 'Failed to build guarded swap transaction' }, 502);
  }

  const spreadSign = detail.asset.spreadBps > 0 ? `+${detail.asset.spreadBps}` : `${detail.asset.spreadBps}`;
  return c.json({
    type: 'transaction',
    transaction: txResult.swapTransaction,
    message: `Vyper Parity Verified (${spreadSign} bps vs reference). Sign to swap $${amountUsd} USDC.`,
  });
});
