import { useCallback, useEffect, useState } from 'react';

const WATCHLIST_KEY = 'vyper_watchlist_v1';

function readStoredWatchlist(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function useWatchlist() {
  const [watchedIds, setWatchedIds] = useState<string[]>(readStoredWatchlist);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [watchedIds]);

  const isWatched = useCallback(
    (assetId: string) => watchedIds.includes(assetId),
    [watchedIds],
  );

  const toggleWatch = useCallback((assetId: string) => {
    setWatchedIds((prev) =>
      prev.includes(assetId) ? prev.filter((id) => id !== assetId) : [assetId, ...prev],
    );
  }, []);

  return { watchedIds, isWatched, toggleWatch };
}
