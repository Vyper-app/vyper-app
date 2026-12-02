export type AssetKind = 'rwa' | 'crypto';
export type RwaCategory = 'stock' | 'etf' | 'commodity';
export type MarketHoursState = 'open' | 'after_hours' | 'closed' | 'unknown';
export type GuardrailStatus = 'PASS' | 'BLOCKED';
export type AuditGrade = 'A' | 'B' | 'C' | 'D' | 'F';
export type ChartTimeframe = '15m' | '1H' | '4H' | '1D';
export type PayCurrency = 'USDC' | 'SOL';

export interface ParitySpread {
  spreadBps: number;
  spreadPct: number;
  direction: 'premium' | 'discount' | 'parity';
  absBps: number;
}

export interface MathFormulaStep {
  label: string;
  formula: string;
  inputs: Record<string, string | number>;
  result: string;
  source: string;
  timestamp?: string;
}

export interface SolanaPoolQuote {
  poolAddress: string;
  dexId: string;
  dexName: string;
  pairName: string;
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  feeBps: number;
  spreadBps: number;
  estimatedImpactBps: number;
  allInCostBps: number;
  allInCostUsd: number;
  priceChange24hPct: number;
  baseMint: string;
  quoteMint: string;
}

export interface ParityIssuerQuote {
  coinId: string;
  symbol: string;
  name: string;
  issuerName: string;
  mint: string;
  logoUrl: string | null;
  bestPoolAddress: string | null;
  bestDexId: string | null;
  bestDexName: string | null;
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  spreadBps: number;
  estimatedImpactBps: number;
  allInCostBps: number;
  allInCostUsd: number;
  top10HolderPct: number | null;
  pools: SolanaPoolQuote[];
}

export interface ParityAssetSummary {
  id: string;
  kind: AssetKind;
  assetType: RwaCategory | 'crypto';
  symbol: string;
  displaySymbol: string;
  name: string;
  logoUrl: string | null;
  referencePriceUsd: number;
  referenceSource: string;
  referenceUpdatedAt: string;
  marketHoursState: MarketHoursState;
  nextMarketEventTs: number | null;
  bestIssuer: ParityIssuerQuote;
  issuers: ParityIssuerQuote[];
  priceChange24hPct: number;
  totalSolanaLiquidityUsd: number;
  totalSolanaVolume24hUsd: number;
  spreadBps: number;
}

export interface OhlcvPoint {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
  refPriceUsd?: number;
}

export interface LiquidityCliffPoint {
  clipUsd: number;
  impactBps: number;
  feeBps: number;
  totalSlippageBps: number;
  costUsd: number;
  source: 'jupiter' | 'pool_model';
}

export interface SecurityMetrics {
  top10HolderPct: number | null;
  holderCount: number | null;
  gtScore: number | null;
  isHoneypotSafe: boolean;
  hasLiquidityRisk: boolean;
  lastTradeTs: number | null;
  isStale: boolean;
}

export interface GuardrailSettings {
  maxSpreadBps: number;
  maxImpactBps: number;
  maxTop10Pct: number;
  minLiquidityUsd: number;
  blockStale: boolean;
}

export interface GuardrailReason {
  code: 'SPREAD_CAP' | 'IMPACT_CAP' | 'CONCENTRATION_CAP' | 'MIN_LIQUIDITY' | 'STALE_FEED';
  label: string;
  detail: string;
  severity: 'warn' | 'block';
}

export interface GuardrailVerdict {
  status: GuardrailStatus;
  reasons: GuardrailReason[];
  suggestedClipUsd: number | null;
  suggestedIssuerSymbol: string | null;
  suggestedMint: string | null;
}

export interface ParityAssetDetail {
  asset: ParityAssetSummary;
  selectedMint: string;
  selectedPool: SolanaPoolQuote | null;
  ohlcv: OhlcvPoint[];
  liquidityCliff: LiquidityCliffPoint[];
  security: SecurityMetrics;
  guardrail: GuardrailVerdict;
  mathAudit: MathFormulaStep[];
}

export interface WalletHolding {
  mint: string;
  symbol: string;
  name: string;
  logoUrl: string | null;
  balance: number;
  priceUsd: number;
  valueUsd: number;
  priceChange24hPct: number;
  liquidityUsd: number;
  kind: AssetKind;
  rwaId: string | null;
  issuerName: string | null;
  referencePriceUsd: number | null;
  spreadBps: number | null;
  liquidationCostBps: number;
}

export interface WalletPortfolioResponse {
  address: string;
  label: string | null;
  totalValueUsd: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  holdingsCount: number;
  holdings: WalletHolding[];
  updatedAt: string;
}

export interface AuditedSwap {
  id: string;
  txHash: string;
  blockTimestamp: string;
  kind: 'buy' | 'sell';
  poolAddress: string;
  dexId: string;
  dexName: string;
  tokenMint: string;
  tokenSymbol: string;
  tokenLogoUrl: string | null;
  counterSymbol: string;
  tokenAmount: number;
  volumeUsd: number;
  executedPriceUsd: number;
  benchmarkMidUsd: number;
  candleLowUsd: number;
  candleHighUsd: number;
  candleOpenUsd: number;
  candleCloseUsd: number;
  slippageBps: number;
  minSlippageBps: number;
  maxSlippageBps: number;
  hiddenCostUsd: number;
  isAnomalous: boolean;
  likelySandwiched: boolean;
  grade: AuditGrade;
  hasCandleMatch: boolean;
}

export interface DexBreakdownRow {
  dexName: string;
  count: number;
  volumeUsd: number;
  avgDragBps: number;
  hiddenCostUsd: number;
}

export interface WalletAuditResponse {
  address: string;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  totalVolumeUsd: number;
  totalHiddenSlippageUsd: number;
  avgDragBps: number;
  anomalousCount: number;
  swapsCount: number;
  gradeDistribution: Record<AuditGrade, number>;
  dexBreakdown: DexBreakdownRow[];
  swaps: AuditedSwap[];
  mathAudit: MathFormulaStep[];
}

export interface SocialCallout {
  id: string;
  source: 'onchain' | 'signed';
  callerAddress: string;
  callerShort: string;
  callerRealizedPnlUsd: number | null;
  callerWinRatePct: number | null;
  kind: AssetKind;
  assetId: string;
  mint: string;
  symbol: string;
  name: string;
  logoUrl: string | null;
  issuerName: string | null;
  direction: 'buy' | 'sell';
  tradeSizeUsd: number;
  maxSpreadBps: number;
  note: string;
  createdAt: string;
  txHash: string | null;
  livePriceUsd: number;
  referencePriceUsd: number;
  spreadBps: number;
  liquidityUsd: number;
  top10HolderPct: number | null;
  guardStatus: GuardrailStatus;
  guardReasonLabel: string;
  verifiedProof?: 'onchain_tx' | 'verified_holding' | 'verified_trade';
  verifiedPositionUsd?: number | null;
  betterIssuerSymbol: string | null;
  betterIssuerMint: string | null;
  betterIssuerSpreadBps: number | null;
  blinkUrl: string;
}

export interface LiveTickerEvent {
  id: string;
  kind: AssetKind;
  assetId: string;
  mint: string;
  symbol: string;
  logoUrl: string | null;
  direction: 'buy' | 'sell';
  sizeUsd: number;
  callerShort: string;
  spreadBps: number;
  guardStatus: GuardrailStatus;
  timestamp: string;
}

export interface QuoteResponse {
  inputMint: string;
  outputMint: string;
  payCurrency?: PayCurrency;
  solPriceUsd?: number;
  inAmountRaw: string;
  outAmountRaw: string;
  inAmountUi: number;
  outAmountUi: number;
  outUsd?: number;
  clipUsd: number;
  priceImpactBps: number;
  routeLabel: string;
  routeSource: 'jupiter' | 'pool_model';
  effectivePriceUsd: number;
  referencePriceUsd: number;
  spreadBps: number;
  feeBps: number;
  allInCostBps: number;
  allInCostUsd: number;
  guardrail: GuardrailVerdict;
  quoteResponseRaw: unknown;
  mathAudit: MathFormulaStep[];
}

export const DEFAULT_GUARDRAIL_SETTINGS: GuardrailSettings = {
  maxSpreadBps: 50,
  maxImpactBps: 50,
  maxTop10Pct: 75,
  minLiquidityUsd: 25000,
  blockStale: true,
};
