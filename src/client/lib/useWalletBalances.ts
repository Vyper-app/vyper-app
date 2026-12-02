import { useCallback, useEffect, useRef, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import type { WalletPortfolioResponse } from '@shared/types';

export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

export interface WalletBalancesState {
  solBalance: number | null;
  usdcBalance: number | null;
  tokenBalance: number | null;
  loading: boolean;
  refresh: () => void;
}

async function fetchSplBalance(
  connection: ReturnType<typeof useConnection>['connection'],
  owner: PublicKey,
  mint: string,
): Promise<number> {
  const resp = await connection.getParsedTokenAccountsByOwner(owner, {
    mint: new PublicKey(mint),
  });
  let total = 0;
  for (const acc of resp.value) {
    const info = acc.account.data.parsed?.info as
      | { tokenAmount?: { uiAmount?: number | null; uiAmountString?: string } }
      | undefined;
    const uiAmt = info?.tokenAmount?.uiAmount;
    if (typeof uiAmt === 'number' && Number.isFinite(uiAmt)) {
      total += uiAmt;
    } else if (info?.tokenAmount?.uiAmountString) {
      const parsed = Number(info.tokenAmount.uiAmountString);
      if (Number.isFinite(parsed)) total += parsed;
    }
  }
  return total;
}

export function useWalletBalances(
  selectedMint: string,
  connectedPortfolio?: WalletPortfolioResponse | null,
): WalletBalancesState {
  const { connection } = useConnection();
  const { connected, publicKey } = useWallet();

  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<number | null>(null);
  const [tokenBalance, setTokenBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [nonce, setNonce] = useState(0);
  const portfolioRef = useRef<WalletPortfolioResponse | null | undefined>(connectedPortfolio);
  portfolioRef.current = connectedPortfolio;

  const refresh = useCallback(() => {
    setNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!connected || !publicKey) {
      setSolBalance(null);
      setUsdcBalance(null);
      setTokenBalance(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const addr = publicKey.toBase58();
    const portfolioMatch =
      portfolioRef.current && portfolioRef.current.address === addr ? portfolioRef.current : null;

    const solPromise = connection
      .getBalance(publicKey)
      .then((lamports) => lamports / LAMPORTS_PER_SOL)
      .catch(() => {
        const hit = portfolioMatch?.holdings.find((h) => h.mint === SOL_MINT);
        return hit ? hit.balance : null;
      })
      .then((sol) => {
        if (cancelled) return;
        setSolBalance(sol);
        if (selectedMint === SOL_MINT) setTokenBalance(sol);
      });

    const usdcPromise = fetchSplBalance(connection, publicKey, USDC_MINT)
      .catch(() => {
        const hit = portfolioMatch?.holdings.find((h) => h.mint === USDC_MINT);
        return hit ? hit.balance : null;
      })
      .then((usdc) => {
        if (cancelled) return;
        setUsdcBalance(usdc);
        if (selectedMint === USDC_MINT) setTokenBalance(usdc);
      });

    const tokPromise =
      !selectedMint || selectedMint === SOL_MINT || selectedMint === USDC_MINT
        ? Promise.resolve()
        : fetchSplBalance(connection, publicKey, selectedMint)
            .catch(() => {
              const hit = portfolioMatch?.holdings.find((h) => h.mint === selectedMint);
              return hit ? hit.balance : null;
            })
            .then((tok) => {
              if (!cancelled) setTokenBalance(tok);
            });

    Promise.allSettled([solPromise, usdcPromise, tokPromise]).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [connected, publicKey, connection, selectedMint, nonce]);

  return { solBalance, usdcBalance, tokenBalance, loading, refresh };
}
