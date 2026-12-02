import type {
  ChartTimeframe,
  GuardrailSettings,
  LiveTickerEvent,
  OhlcvPoint,
  ParityAssetDetail,
  ParityAssetSummary,
  PayCurrency,
  QuoteResponse,
  SocialCallout,
  WalletAuditResponse,
  WalletPortfolioResponse,
} from '@shared/types';

export interface DemoWalletOption {
  address: string;
  label: string;
}

export const DEMO_WALLETS: DemoWalletOption[] = [
  { address: 'Hasda78TSaT9bjiPxDBvP4GpohFpP3TDTaJEcCYK5kyN', label: 'RWA Whale' },
  { address: 'GSkHkY5Jx6L8vu1R2ZGqjnCeTEDEKp5XoWbDvjpisWsW', label: 'TSLAx Trader' },
  { address: 'AC8Nzj5NsStKNjLGoSEhpKK7ifhbpVBoCexAURYuxp6u', label: 'Active Alpha' },
];

async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new Error(err.error ?? err.message ?? `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function fetchParityMarkets(clipUsd = 1000): Promise<ParityAssetSummary[]> {
  const data = await apiGet<{ items: ParityAssetSummary[] }>(
    `/api/parity/markets?clipUsd=${clipUsd}`
  );
  return data.items;
}

export async function fetchTrendingCrypto(clipUsd = 1000): Promise<ParityAssetSummary[]> {
  const data = await apiGet<{ items: ParityAssetSummary[] }>(
    `/api/crypto/trending?clipUsd=${clipUsd}`
  );
  return data.items;
}

export async function searchAssets(query: string): Promise<ParityAssetSummary[]> {
  const data = await apiGet<{ items: ParityAssetSummary[] }>(
    `/api/search?q=${encodeURIComponent(query)}`
  );
  return data.items;
}

export async function fetchAssetDetail(params: {
  idOrMint: string;
  mint?: string;
  clipUsd: number;
  settings: GuardrailSettings;
  timeframe?: ChartTimeframe;
}): Promise<ParityAssetDetail> {
  const qs = new URLSearchParams({
    clipUsd: String(params.clipUsd),
    maxSpreadBps: String(params.settings.maxSpreadBps),
    maxImpactBps: String(params.settings.maxImpactBps),
    maxTop10Pct: String(params.settings.maxTop10Pct),
    minLiquidityUsd: String(params.settings.minLiquidityUsd),
    blockStale: String(params.settings.blockStale),
  });
  if (params.mint) qs.set('mint', params.mint);
  if (params.timeframe) qs.set('timeframe', params.timeframe);
  return apiGet<ParityAssetDetail>(
    `/api/parity/asset/${encodeURIComponent(params.idOrMint)}?${qs.toString()}`
  );
}

export async function fetchPoolChart(
  poolAddress: string,
  timeframe: ChartTimeframe,
  refPrice?: number
): Promise<OhlcvPoint[]> {
  const qs = new URLSearchParams({ timeframe });
  if (refPrice && refPrice > 0) qs.set('refPrice', String(refPrice));
  const data = await apiGet<{ ohlcv: OhlcvPoint[] }>(
    `/api/chart/${encodeURIComponent(poolAddress)}?${qs.toString()}`
  );
  return data.ohlcv;
}

export async function fetchSolPrice(): Promise<number> {
  const data = await apiGet<{ priceUsd: number }>('/api/sol-price');
  return data.priceUsd > 0 ? data.priceUsd : 150;
}

export async function fetchSwapQuote(params: {
  mint: string;
  assetId: string;
  direction: 'buy' | 'sell';
  amountUsd: number;
  settings: GuardrailSettings;
  payCurrency?: PayCurrency;
  payAmountUi?: number;
}): Promise<QuoteResponse> {
  const qs = new URLSearchParams({
    mint: params.mint,
    assetId: params.assetId,
    direction: params.direction,
    amountUsd: String(params.amountUsd),
    maxSpreadBps: String(params.settings.maxSpreadBps),
    maxImpactBps: String(params.settings.maxImpactBps),
    maxTop10Pct: String(params.settings.maxTop10Pct),
    minLiquidityUsd: String(params.settings.minLiquidityUsd),
    blockStale: String(params.settings.blockStale),
  });
  if (params.payCurrency) qs.set('payCurrency', params.payCurrency);
  if (params.payAmountUi && params.payAmountUi > 0) {
    qs.set('payAmountUi', String(params.payAmountUi));
  }
  return apiGet<QuoteResponse>(`/api/quote?${qs.toString()}`);
}

export async function buildSwapTx(params: {
  userPublicKey: string;
  quoteResponse: unknown;
  guardStatus: string;
  override?: boolean;
}): Promise<{ swapTransaction: string; lastValidBlockHeight?: number }> {
  const res = await fetch('/api/swap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? 'Failed to build transaction');
  }
  return (await res.json()) as { swapTransaction: string; lastValidBlockHeight?: number };
}

export async function fetchWalletPortfolio(address: string): Promise<WalletPortfolioResponse> {
  return apiGet<WalletPortfolioResponse>(
    `/api/wallet/${encodeURIComponent(address)}/portfolio`
  );
}

export async function fetchWalletAudit(address: string): Promise<WalletAuditResponse> {
  return apiGet<WalletAuditResponse>(
    `/api/wallet/${encodeURIComponent(address)}/audit`
  );
}

export async function fetchCalloutsAndTicker(): Promise<{
  callouts: SocialCallout[];
  ticker: LiveTickerEvent[];
}> {
  return apiGet<{ callouts: SocialCallout[]; ticker: LiveTickerEvent[] }>('/api/callouts');
}

export async function postSignedCallout(payload: {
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
}): Promise<{ callouts: SocialCallout[]; ticker: LiveTickerEvent[] }> {
  const res = await fetch('/api/callouts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? 'Failed to publish callout');
  }
  return (await res.json()) as { callouts: SocialCallout[]; ticker: LiveTickerEvent[] };
}
