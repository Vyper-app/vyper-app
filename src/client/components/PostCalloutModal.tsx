import { useEffect, useState } from 'react';
import { Broadcast, ShieldCheck, Signature, WarningCircle, X } from '@phosphor-icons/react';
import { useWallet } from '@solana/wallet-adapter-react';
import bs58 from 'bs58';
import type { ParityAssetSummary, WalletPortfolioResponse } from '@shared/types';
import { fetchWalletPortfolio, postSignedCallout } from '../lib/api';
import { fmtUsd } from '../lib/format';
import { TokenAvatar } from './BrandMarks';
import { useWalletUi } from './WalletProviderShell';

interface PostCalloutModalProps {
  open: boolean;
  assets: ParityAssetSummary[];
  defaultMint: string;
  onClose: () => void;
  onPublished: () => void;
}

export function PostCalloutModal({
  open,
  assets,
  defaultMint,
  onClose,
  onPublished,
}: PostCalloutModalProps) {
  const { publicKey, signMessage, connected } = useWallet();
  const { openConnectModal } = useWalletUi();
  const [selectedMint, setSelectedMint] = useState(defaultMint);
  const [direction, setDirection] = useState<'buy' | 'sell'>('buy');
  const [maxSpreadBps, setMaxSpreadBps] = useState('50');
  const [note, setNote] = useState('');
  const [walletPortfolio, setWalletPortfolio] = useState<WalletPortfolioResponse | null>(null);
  const [checkingProof, setCheckingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedMint(defaultMint);
  }, [defaultMint]);

  useEffect(() => {
    if (!open || !connected || !publicKey) {
      setWalletPortfolio(null);
      return;
    }
    let cancelled = false;
    setCheckingProof(true);
    fetchWalletPortfolio(publicKey.toBase58())
      .then((res) => {
        if (!cancelled) setWalletPortfolio(res);
      })
      .catch(() => {
        if (!cancelled) setWalletPortfolio(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingProof(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, connected, publicKey]);

  if (!open) return null;

  const flatChoices = assets.flatMap((a) =>
    a.issuers.map((iss) => ({
      assetId: a.id,
      kind: a.kind,
      mint: iss.mint,
      symbol: iss.symbol,
      name: iss.name,
      logoUrl: iss.logoUrl ?? a.logoUrl,
    }))
  );

  const chosen = flatChoices.find((c) => c.mint === selectedMint) ?? flatChoices[0];
  const matchingHolding =
    chosen && walletPortfolio
      ? walletPortfolio.holdings.find(
          (h) =>
            h.mint === chosen.mint ||
            (chosen.assetId && h.rwaId === chosen.assetId)
        ) ?? null
      : null;
  const hasVerifiedHolding = Boolean(matchingHolding && matchingHolding.valueUsd >= 10);

  const handleSubmit = async () => {
    if (!connected || !publicKey || !signMessage) {
      setError('Connect Phantom or Solflare to sign a callout');
      return;
    }
    if (!chosen) return;
    setError(null);
    setSubmitting(true);
    try {
      const timestamp = Date.now();
      const cleanNote = note.trim() || `${direction.toUpperCase()} ${chosen.symbol} trade setup`;
      const verifiedSizeNum = hasVerifiedHolding ? Math.round(matchingHolding!.valueUsd) : 0;
      const maxSpreadNum = Math.max(5, Number(maxSpreadBps) || 50);

      const canonical = [
        'Vyper Callout',
        `Wallet:${publicKey.toBase58()}`,
        `Mint:${chosen.mint}`,
        `Side:${direction}`,
        `SizeUsd:${verifiedSizeNum}`,
        `MaxSpreadBps:${maxSpreadNum}`,
        `Note:${cleanNote.slice(0, 100)}`,
        `Ts:${timestamp}`,
      ].join('|');

      const sigBytes = await signMessage(new TextEncoder().encode(canonical));
      const signature = bs58.encode(sigBytes);

      await postSignedCallout({
        callerAddress: publicKey.toBase58(),
        mint: chosen.mint,
        symbol: chosen.symbol,
        name: chosen.name,
        assetId: chosen.assetId,
        kind: chosen.kind,
        direction,
        tradeSizeUsd: verifiedSizeNum,
        maxSpreadBps: maxSpreadNum,
        note: cleanNote.slice(0, 100),
        timestamp,
        signature,
      });

      onPublished();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Callout verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl shade-modal p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Broadcast size={18} weight="duotone" className="text-[#3B82F6]" />
            <h3 className="text-[15px] font-semibold text-[#F4F6FA]">Post Verified Callout</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full shade-pill flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="space-y-3">
          {/* Asset Dropdown */}
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#98A2B3]">Token</label>
            <div className="flex items-center gap-2 shade-well rounded-2xl px-3 h-11">
              {chosen && <TokenAvatar src={chosen.logoUrl} symbol={chosen.symbol} size={22} />}
              <select
                value={chosen?.mint ?? ''}
                onChange={(e) => setSelectedMint(e.target.value)}
                className="w-full bg-transparent text-[13px] font-medium text-[#F4F6FA] focus:outline-none cursor-pointer"
              >
                {flatChoices.map((c) => (
                  <option key={c.mint} value={c.mint} className="bg-[#101318] text-[#F4F6FA]">
                    {c.symbol} ({c.name})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Onchain Proof Guard Banner */}
          <div
            className={`rounded-2xl p-3 text-[11px] flex items-start gap-2 ${
              hasVerifiedHolding ? 'status-pill-pass' : 'shade-well text-[#98A2B3]'
            }`}
          >
            {hasVerifiedHolding ? (
              <ShieldCheck size={15} weight="fill" className="shrink-0 mt-0.5 text-[#22C55E]" />
            ) : (
              <WarningCircle size={15} weight="duotone" className="shrink-0 mt-0.5 text-[#3B82F6]" />
            )}
            <div className="space-y-0.5">
              {checkingProof ? (
                <span className="text-[#D0D7E2]">Checking your Solana wallet balance</span>
              ) : hasVerifiedHolding ? (
                <>
                  <div className="font-semibold text-[#F4F6FA]">
                    Position Verified ({fmtUsd(matchingHolding!.valueUsd)})
                  </div>
                  <div className="opacity-90">
                    Your real holding size is verified automatically from your wallet
                  </div>
                </>
              ) : (
                <>
                  <div className="font-semibold text-[#D0D7E2]">Verified Position Check</div>
                  <div>
                    To prevent fake callouts, your wallet needs at least $10 in balance or a recent swap for this token.
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Direction & Price Gap Limit */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#98A2B3]">Side</label>
              <div className="grid grid-cols-2 gap-1 shade-well p-1 rounded-xl">
                {(['buy', 'sell'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setDirection(side)}
                    className={`h-8 rounded-lg text-[12px] font-semibold capitalize cursor-pointer ${
                      direction === side
                        ? side === 'buy'
                          ? 'status-pill-pass'
                          : 'status-pill-danger'
                        : 'text-[#636E80]'
                    }`}
                  >
                    {side}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#98A2B3]">Max Price Gap</label>
              <div className="grid grid-cols-3 gap-1 shade-well p-1 rounded-xl">
                {[
                  { bps: '50', label: '0.5%' },
                  { bps: '100', label: '1%' },
                  { bps: '200', label: '2%' },
                ].map((opt) => (
                  <button
                    key={opt.bps}
                    type="button"
                    onClick={() => setMaxSpreadBps(opt.bps)}
                    className={`h-8 rounded-lg text-[11px] font-mono-num font-semibold cursor-pointer ${
                      maxSpreadBps === opt.bps ? 'status-pill-blue' : 'text-[#98A2B3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#98A2B3]">Note</label>
            <input
              maxLength={100}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Discounted vs market close"
              className="w-full h-10 rounded-xl shade-well px-3 text-[12px] text-[#F4F6FA] placeholder:text-[#636E80] focus:outline-none"
            />
          </div>

          {error && <div className="px-3 py-2 rounded-xl status-pill-danger text-[11px]">{error}</div>}

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              if (!connected || !publicKey) {
                openConnectModal();
                return;
              }
              void handleSubmit();
            }}
            className="w-full h-11 rounded-2xl shade-btn-blue text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Signature size={16} weight="bold" />
            <span>
              {!connected || !publicKey
                ? 'Connect Wallet to Publish'
                : submitting
                  ? 'Verifying Onchain'
                  : 'Verify Onchain and Publish'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
