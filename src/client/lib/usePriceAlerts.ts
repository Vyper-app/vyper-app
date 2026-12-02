import { useCallback, useEffect, useState } from 'react';
import type { ParityAssetDetail, ParityAssetSummary } from '@shared/types';

const ALERTS_KEY = 'vyper_price_alerts_v1';

export type PriceAlertMode = 'below_price' | 'above_price' | 'below_market';

export interface PriceAlert {
  id: string;
  assetId: string;
  mint: string;
  symbol: string;
  mode: PriceAlertMode;
  targetPriceUsd?: number;
  createdAt: number;
  triggeredAt?: number;
}

export interface TriggeredAlertToast {
  alertId: string;
  assetId: string;
  mint: string;
  symbol: string;
  message: string;
}

function readAlerts(): PriceAlert[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function usePriceAlerts(
  markets: ParityAssetSummary[],
  activeDetail: ParityAssetDetail | null,
) {
  const [alerts, setAlerts] = useState<PriceAlert[]>(readAlerts);
  const [triggeredToast, setTriggeredToast] = useState<TriggeredAlertToast | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(ALERTS_KEY, JSON.stringify(alerts));
    } catch {
      // Ignore storage quota errors
    }
  }, [alerts]);

  const addAlert = useCallback(
    (params: {
      assetId: string;
      mint: string;
      symbol: string;
      mode: PriceAlertMode;
      targetPriceUsd?: number;
    }) => {
      const created: PriceAlert = {
        id: `${params.assetId}_${params.mode}_${Date.now()}`,
        assetId: params.assetId,
        mint: params.mint,
        symbol: params.symbol,
        mode: params.mode,
        targetPriceUsd: params.targetPriceUsd,
        createdAt: Date.now(),
      };
      setAlerts((prev) => [created, ...prev].slice(0, 30));
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'default'
      ) {
        window.Notification.requestPermission().catch(() => {});
      }
      return created;
    },
    [],
  );

  const removeAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const getAlertsForAsset = useCallback(
    (assetId: string) => alerts.filter((a) => a.assetId === assetId && !a.triggeredAt),
    [alerts],
  );

  useEffect(() => {
    if (alerts.length === 0) return;
    const newlyTriggered: Array<{ alert: PriceAlert; message: string }> = [];

    for (const alert of alerts) {
      if (alert.triggeredAt) continue;

      let spotPrice = 0;
      let refPrice = 0;

      if (activeDetail && activeDetail.asset.id === alert.assetId) {
        spotPrice =
          activeDetail.selectedPool?.priceUsd ?? activeDetail.asset.bestIssuer.priceUsd;
        refPrice = activeDetail.asset.referencePriceUsd;
      } else {
        const m = markets.find((x) => x.id === alert.assetId || x.bestIssuer.mint === alert.mint);
        if (m) {
          spotPrice = m.bestIssuer.priceUsd;
          refPrice = m.referencePriceUsd;
        }
      }

      if (spotPrice <= 0) continue;

      if (alert.mode === 'below_price' && alert.targetPriceUsd && spotPrice <= alert.targetPriceUsd) {
        newlyTriggered.push({
          alert,
          message: `${alert.symbol} hit $${spotPrice.toFixed(2)} (below $${alert.targetPriceUsd.toFixed(2)})`,
        });
      } else if (
        alert.mode === 'above_price' &&
        alert.targetPriceUsd &&
        spotPrice >= alert.targetPriceUsd
      ) {
        newlyTriggered.push({
          alert,
          message: `${alert.symbol} hit $${spotPrice.toFixed(2)} (above $${alert.targetPriceUsd.toFixed(2)})`,
        });
      } else if (
        alert.mode === 'below_market' &&
        refPrice > 0 &&
        spotPrice < refPrice * 0.998
      ) {
        const pct = (((refPrice - spotPrice) / refPrice) * 100).toFixed(1);
        newlyTriggered.push({
          alert,
          message: `${alert.symbol} is trading ${pct}% below market price`,
        });
      }
    }

    if (newlyTriggered.length === 0) return;

    const triggeredIds = new Set(newlyTriggered.map((n) => n.alert.id));
    const now = Date.now();
    setAlerts((prev) =>
      prev.map((a) => (triggeredIds.has(a.id) ? { ...a, triggeredAt: now } : a)),
    );

    const first = newlyTriggered[0];
    setTriggeredToast({
      alertId: first.alert.id,
      assetId: first.alert.assetId,
      mint: first.alert.mint,
      symbol: first.alert.symbol,
      message: first.message,
    });

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      try {
        new window.Notification(`Vyper Price Alert: ${first.alert.symbol}`, {
          body: first.message,
        });
      } catch {
        // Ignore browser notification exceptions
      }
    }
  }, [alerts, markets, activeDetail]);

  return {
    alerts,
    addAlert,
    removeAlert,
    getAlertsForAsset,
    triggeredToast,
    dismissToast: () => setTriggeredToast(null),
  };
}
