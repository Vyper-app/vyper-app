export function fmtUsd(value: number, showSign = false): string {
  if (!Number.isFinite(value)) return '$0.00';
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: abs >= 1000 ? 0 : 2,
    maximumFractionDigits: abs >= 1000 ? 0 : 2,
  });
  if (value < 0) return `-$${formatted}`;
  if (showSign && value > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function fmtPrice(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0.00';
  if (value >= 1000) {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (value >= 1) {
    return `$${value.toFixed(2)}`;
  }
  if (value >= 0.01) {
    return `$${value.toFixed(4)}`;
  }
  return `$${value.toFixed(6)}`;
}

export function fmtCompactUsd(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '$0';
  const abs = Math.abs(value);
  const prefix = value < 0 ? '-$' : '$';
  if (abs >= 1_000_000) return `${prefix}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${prefix}${(abs / 1_000).toFixed(1)}K`;
  return `${prefix}${abs.toFixed(0)}`;
}

export function fmtBps(value: number, showPlus = true): string {
  if (!Number.isFinite(value)) return '0 bps';
  const rounded = Math.round(value * 10) / 10;
  if (rounded > 0 && showPlus) return `+${rounded} bps`;
  return `${rounded} bps`;
}

export function fmtPct(value: number, showPlus = true): string {
  if (!Number.isFinite(value)) return '0.00%';
  const prefix = showPlus && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(2)}%`;
}

export function shortAddr(address: string): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 4)}..${address.slice(-4)}`;
}

export function fmtTimeAgo(isoOrUnixSec: string | number): string {
  const ms =
    typeof isoOrUnixSec === 'number'
      ? isoOrUnixSec * 1000
      : new Date(isoOrUnixSec).getTime();
  if (!Number.isFinite(ms)) return 'now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function fmtTokenAmount(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) return '0';
  if (amount >= 100_000) {
    return `${(amount / 1_000).toFixed(1)}K`;
  }
  if (amount >= 1000) {
    return amount.toLocaleString('en-US', { maximumFractionDigits: 1 });
  }
  if (amount >= 1) return amount.toFixed(2);
  return amount.toFixed(4);
}

/**
 * Directional Parity health:
 * - On buys, buying at a discount (negative spread) is favorable; only paying a premium above maxSpreadBps is adverse.
 * - On sells, selling at a premium is favorable; only selling at a deep discount below -maxSpreadBps is adverse.
 */
export function isSpreadHealthy(
  spreadBps: number,
  maxSpreadBps: number,
  direction: 'buy' | 'sell' = 'buy'
): boolean {
  if (!Number.isFinite(spreadBps)) return true;
  const adverse = direction === 'buy' ? spreadBps : -spreadBps;
  return adverse <= maxSpreadBps;
}
