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

export async function fetchJupiterQuote(params: {
  inputMint: string;
  outputMint: string;
  amountRaw: string;
  slippageBps: number;
}): Promise<JupiterQuoteResult | null> {
  const { inputMint, outputMint, amountRaw, slippageBps } = params;
  const qs = new URLSearchParams({
    inputMint,
    outputMint,
    amount: amountRaw,
    slippageBps: String(Math.max(10, Math.min(2500, Math.round(slippageBps)))),
  });

  try {
    const res = await fetch(`https://lite-api.jup.ag/swap/v1/quote?${qs.toString()}`);
    if (res.ok) {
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
    }
  } catch {
    // Fall through to Swap V2 order endpoint
  }

  try {
    const v2Qs = new URLSearchParams({
      inputMint,
      outputMint,
      amount: amountRaw,
    });
    const res = await fetch(`https://api.jup.ag/swap/v2/order?${v2Qs.toString()}`);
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
}): Promise<{ swapTransaction: string; lastValidBlockHeight?: number } | null> {
  try {
    const res = await fetch('https://lite-api.jup.ag/swap/v1/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quoteResponse: params.quoteResponse,
        userPublicKey: params.userPublicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: 'auto',
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      swapTransaction?: string;
      lastValidBlockHeight?: number;
    };
    if (!json.swapTransaction) return null;
    return {
      swapTransaction: json.swapTransaction,
      lastValidBlockHeight: json.lastValidBlockHeight,
    };
  } catch {
    return null;
  }
}
