import { useCallback, useEffect, useState } from 'react';

const FOLLOWED_KEY = 'vyper_followed_traders_v1';

function readStoredFollowed(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FOLLOWED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function useFollowedTraders() {
  const [followed, setFollowed] = useState<string[]>(readStoredFollowed);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(FOLLOWED_KEY, JSON.stringify(followed));
    } catch {
      // Ignore storage quota errors
    }
  }, [followed]);

  const isFollowing = useCallback(
    (address: string) => followed.includes(address),
    [followed],
  );

  const toggleFollow = useCallback((address: string) => {
    setFollowed((prev) =>
      prev.includes(address) ? prev.filter((a) => a !== address) : [address, ...prev],
    );
  }, []);

  return { followed, isFollowing, toggleFollow };
}
