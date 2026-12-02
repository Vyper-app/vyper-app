export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOL_MINT = 'So11111111111111111111111111111111111111112';

export interface JupiterQuoteResult {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  routeLabels: string[];
  raw: Record<string, unknown>;
}

function buildHeaders(apiKey?: string): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const cleanKey = apiKey?.trim();
  if (cleanKey) {
    headers['x-api-key'] = cleanKey;
  }
  return headers;
}

export async function fetchJupiterQuote(params: {
  inputMint: string;
  outputMint: string;
  amountRaw: string;
  slippageBps: number;
  apiKey?: string;
}): Promise<JupiterQuoteResult | null> {
  const { inputMint, outputMint, amountRaw, slippageBps, apiKey } = params;
  const qs = new URLSearchParams({
    inputMint,
    outputMint,
    amount: amountRaw,
    slippageBps: String(Math.max(10, Math.min(2500, Math.round(slippageBps)))),
  });
  const headers = buildHeaders(apiKey);

  const v1Urls = [
    `https://api.jup.ag/swap/v1/quote?${qs.toString()}`,
    `https://lite-api.jup.ag/swap/v1/quote?${qs.toString()}`,
  ];

  for (const url of v1Urls) {
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        inputMint: string;
        outputMint: string;
        inAmount: string;
        outAmount: string;
        priceImpactPct?: string;
        routePlan?: Array<{ swapInfo?: { label?: string } }>;
      };
      if (data?.outAmount) {
        const routeLabels = (data.routePlan ?? [])
          .map((r) => r.swapInfo?.label)
          .filter((x): x is string => Boolean(x));
        return {
          inputMint: data.inputMint,
          outputMint: data.outputMint,
          inAmount: data.inAmount,
          outAmount: data.outAmount,
          priceImpactPct: data.priceImpactPct ?? '0',
          routeLabels: routeLabels.length > 0 ? routeLabels : ['Jupiter Metis'],
          raw: data as unknown as Record<string, unknown>,
        };
      }
    } catch {
      // Try next Jupiter host
    }
  }

  try {
    const v2Qs = new URLSearchParams({
      inputMint,
      outputMint,
      amount: amountRaw,
    });
    const res = await fetch(`https://api.jup.ag/swap/v2/order?${v2Qs.toString()}`, { headers });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      inputMint: string;
      outputMint: string;
      inAmount: string;
      outAmount: string;
      priceImpactPct?: string;
      routePlan?: Array<{ swapInfo?: { label?: string } }>;
    };
    if (!data?.outAmount) return null;
    const routeLabels = (data.routePlan ?? [])
      .map((r) => r.swapInfo?.label)
      .filter((x): x is string => Boolean(x));
    return {
      inputMint: data.inputMint,
      outputMint: data.outputMint,
      inAmount: data.inAmount,
      outAmount: data.outAmount,
      priceImpactPct: data.priceImpactPct ?? '0',
      routeLabels: routeLabels.length > 0 ? routeLabels : ['Jupiter Ultra'],
      raw: data as unknown as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}

export async function buildJupiterSwapTransaction(params: {
  quoteResponse: Record<string, unknown>;
  userPublicKey: string;
  apiKey?: string;
}): Promise<{ swapTransaction: string; lastValidBlockHeight?: number } | null> {
  const embeddedTx = params.quoteResponse.transaction;
  if (typeof embeddedTx === 'string' && embeddedTx.length > 0) {
    return { swapTransaction: embeddedTx };
  }

  const cleanKey = params.apiKey?.trim();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(cleanKey ? { 'x-api-key': cleanKey } : {}),
  };
  const body = JSON.stringify({
    quoteResponse: params.quoteResponse,
    userPublicKey: params.userPublicKey,
    wrapAndUnwrapSol: true,
    dynamicComputeUnitLimit: true,
    prioritizationFeeLamports: 'auto',
  });

  const swapUrls = [
    'https://api.jup.ag/swap/v1/swap',
    'https://lite-api.jup.ag/swap/v1/swap',
  ];

  for (const url of swapUrls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body,
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        swapTransaction?: string;
        lastValidBlockHeight?: number;
      };
      if (json.swapTransaction) {
        return {
          swapTransaction: json.swapTransaction,
          lastValidBlockHeight: json.lastValidBlockHeight,
        };
      }
    } catch {
      // Try next host
    }
  }

  return null;
}
