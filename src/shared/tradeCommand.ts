import type { ParityAssetSummary, PayCurrency } from './types';

const SOL_MINT = 'So11111111111111111111111111111111111111112';

const ASSET_ALIASES: Record<string, string> = {
  nvda: 'nvidia',
  nvidia: 'nvidia',
  tsla: 'tesla',
  tesla: 'tesla',
  aapl: 'apple',
  apple: 'apple',
  spy: 'spdr-s-p-500-etf-trust',
  sp500: 'spdr-s-p-500-etf-trust',
  's&p': 'spdr-s-p-500-etf-trust',
  's&p500': 'spdr-s-p-500-etf-trust',
  qqq: 'invesco-qqq-etf',
  nasdaq: 'invesco-qqq-etf',
  gold: 'gold',
  xau: 'gold',
  xaut0: 'gold',
  paxg: 'gold',
  goog: 'alphabet-class-a',
  googl: 'alphabet-class-a',
  google: 'alphabet-class-a',
  alphabet: 'alphabet-class-a',
  mstr: 'microstrategy',
  strategy: 'microstrategy',
  microstrategy: 'microstrategy',
  crcl: 'circle-internet-group',
  circle: 'circle-internet-group',
  amzn: 'amazon',
  amazon: 'amazon',
  coin: 'coinbase',
  coinbase: 'coinbase',
};

export type ParsedTradeCommand =
  | { type: 'deals' }
  | {
      type: 'trade';
      direction: 'buy' | 'sell';
      asset: ParityAssetSummary;
      payCurrency: PayCurrency;
      clipUsd: number;
      inputAmount: number;
      inputUnitLabel: string;
    };

function findBestAssetMatch(
  rawQuery: string,
  markets: ParityAssetSummary[]
): ParityAssetSummary | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q || markets.length === 0) return null;

  const aliasId = ASSET_ALIASES[q];
  if (aliasId) {
    const byAlias = markets.find((m) => m.id === aliasId);
    if (byAlias) return byAlias;
  }

  const exact = markets.find(
    (m) =>
      m.displaySymbol.toLowerCase() === q ||
      m.symbol.toLowerCase() === q ||
      m.id.toLowerCase() === q ||
      m.name.toLowerCase() === q ||
      m.issuers.some((iss) => iss.symbol.toLowerCase() === q)
  );
  if (exact) return exact;

  const prefix = markets.find(
    (m) =>
      m.displaySymbol.toLowerCase().startsWith(q) ||
      m.name.toLowerCase().startsWith(q) ||
      m.issuers.some((iss) => iss.symbol.toLowerCase().startsWith(q))
  );
  if (prefix) return prefix;

  const substring = markets.find(
    (m) =>
      m.displaySymbol.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q)
  );
  return substring ?? null;
}

export function parseTradeCommand(
  input: string,
  markets: ParityAssetSummary[],
  solPriceUsd: number
): ParsedTradeCommand | null {
  const clean = input.trim().replace(/\s+/g, ' ');
  if (!clean) return null;

  if (/^(deals?|discounts?|cheap)$/i.test(clean)) {
    return { type: 'deals' };
  }

  const actionMatch = clean.match(/^(buy|sell)\s+(.+)$/i);
  if (!actionMatch) return null;

  const direction = actionMatch[1].toLowerCase() as 'buy' | 'sell';
  let remainder = actionMatch[2].trim();
  let explicitCurrency: PayCurrency | null = null;

  const suffixMatch = remainder.match(/\s+(?:for|to|in)\s+(sol|usdc|usd)$/i);
  if (suffixMatch) {
    const u = suffixMatch[1].toLowerCase();
    explicitCurrency = u === 'sol' ? 'SOL' : 'USDC';
    remainder = remainder.slice(0, remainder.length - suffixMatch[0].length).trim();
  }

  const hasDollarPrefix = remainder.startsWith('$');
  const amtMatch = remainder.match(
    /^\$?\s*(\d+(?:\.\d+)?)\s*(sol|usdc|usd)?(?:\s+of)?\s+(.+)$/i
  );
  if (!amtMatch) return null;

  const amount = Number(amtMatch[1]);
  const unit = (amtMatch[2] ?? '').toLowerCase();
  const assetQuery = amtMatch[3].trim();

  if (!Number.isFinite(amount) || amount <= 0 || !assetQuery) return null;

  const asset = findBestAssetMatch(assetQuery, markets);
  if (!asset) return null;

  const safeSolPrice = solPriceUsd > 0 ? solPriceUsd : 150;
  const spotPriceUsd = asset.bestIssuer.priceUsd > 0 ? asset.bestIssuer.priceUsd : asset.referencePriceUsd;
  const isTargetSol = asset.bestIssuer.mint === SOL_MINT;

  let payCurrency: PayCurrency = isTargetSol
    ? 'USDC'
    : explicitCurrency ?? (unit === 'sol' ? 'SOL' : 'USDC');
  let clipUsd = amount;
  let inputAmount = amount;
  let inputUnitLabel = 'USDC';

  if (direction === 'buy') {
    if (unit === 'sol' && !isTargetSol) {
      payCurrency = 'SOL';
      clipUsd = amount * safeSolPrice;
      inputAmount = amount;
      inputUnitLabel = 'SOL';
    } else {
      payCurrency = isTargetSol ? 'USDC' : explicitCurrency ?? 'USDC';
      clipUsd = amount;
      inputAmount = payCurrency === 'SOL' ? clipUsd / safeSolPrice : amount;
      inputUnitLabel = 'USDC';
    }
  } else {
    payCurrency = isTargetSol ? 'USDC' : explicitCurrency ?? (unit === 'sol' ? 'SOL' : 'USDC');
    if (hasDollarPrefix || unit === 'usdc' || unit === 'usd') {
      clipUsd = amount;
      inputAmount = amount;
      inputUnitLabel = 'USD';
    } else if (unit === 'sol' && !isTargetSol) {
      clipUsd = amount * safeSolPrice;
      inputAmount = amount;
      inputUnitLabel = 'SOL';
    } else if (spotPriceUsd > 0) {
      clipUsd = amount * spotPriceUsd;
      inputAmount = amount;
      inputUnitLabel = asset.displaySymbol;
    } else {
      clipUsd = amount;
      inputAmount = amount;
      inputUnitLabel = asset.displaySymbol;
    }
  }

  return {
    type: 'trade',
    direction,
    asset,
    payCurrency,
    clipUsd: Math.max(1, Math.round(clipUsd * 100) / 100),
    inputAmount,
    inputUnitLabel,
  };
}
