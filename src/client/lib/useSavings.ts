import { useCallback, useEffect, useState } from 'react';

const SAVINGS_KEY = 'vyper_savings_v1';

export interface SavingsEntry {
  txSig: string;
  symbol: string;
  savedUsd: number;
  timestamp: number;
}

function readSavings(): SavingsEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useSavings() {
  const [entries, setEntries] = useState<SavingsEntry[]>(readSavings);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(SAVINGS_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota errors
    }
  }, [entries]);

  const recordSaving = useCallback(
    (entry: { txSig: string; symbol: string; savedUsd: number }) => {
      if (!Number.isFinite(entry.savedUsd) || entry.savedUsd < 0.5) return;
      setEntries((prev) => {
        if (prev.some((x) => x.txSig === entry.txSig)) return prev;
        return [{ ...entry, timestamp: Date.now() }, ...prev].slice(0, 100);
      });
    },
    [],
  );

  const totalSavedUsd = entries.reduce((sum, e) => sum + e.savedUsd, 0);

  return { entries, totalSavedUsd, recordSaving };
}
