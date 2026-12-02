import { useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { VersionedTransaction } from '@solana/web3.js';
import { Check, Copy, Lightning, PlugsConnected, ShieldCheck, X } from '@phosphor-icons/react';
import { useWalletUi } from './WalletProviderShell';

interface BlinkActionMetadata {
  title: string;
  description: string;
  icon: string;
  label: string;
  disabled?: boolean;
  error?: { message: string };
  links?: {
    actions?: Array<{
      label: string;
      href: string;
    }>;
  };
}

interface BlinkModalProps {
  open: boolean;
  actionPath: string;
  onClose: () => void;
}

export function BlinkModal({ open, actionPath, onClose }: BlinkModalProps) {
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();
  const { openConnectModal } = useWalletUi();

  const [meta, setMeta] = useState<BlinkActionMetadata | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [txState, setTxState] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    sig?: string;
  } | null>(null);

  const relativePath = actionPath.startsWith('/')
    ? actionPath
    : `/${actionPath.replace(/^https?:\/\/[^/]+/, '')}`;

  const fullActionUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${relativePath}` : actionPath;

  const dialUrl = `https://dial.to/?action=${encodeURIComponent(`solana-action:${fullActionUrl}`)}`;

  useEffect(() => {
    if (!open || !actionPath) return;
    setLoading(true);
    setTxState(null);
    fetch(fullActionUrl)
      .then((r) => r.json())
      .then((data) => setMeta(data as BlinkActionMetadata))
      .catch(() => setMeta(null))
      .finally(() => setLoading(false));
  }, [open, fullActionUrl, actionPath]);

  if (!open) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fullActionUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExecuteAction = async (act: { label: string; href: string }) => {
    if (!connected || !publicKey) {
      openConnectModal();
      return;
    }
    const postPath = act.href.startsWith('/')
      ? act.href
      : `/${act.href.replace(/^https?:\/\/[^/]+/, '')}`;
    const postUrl = `${window.location.origin}${postPath}`;

    setBusyLabel(act.label);
    setTxState(null);
    try {
      const res = await fetch(postUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account: publicKey.toBase58() }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        transaction?: string;
        message?: string;
      };
      if (!res.ok || !json.transaction) {
        throw new Error(json.message ?? 'Failed to build Blink swap transaction');
      }

      const raw = Uint8Array.from(atob(json.transaction), (c) => c.charCodeAt(0));
      const tx = VersionedTransaction.deserialize(raw);
      const sig = await sendTransaction(tx, connection);
      setTxState({
        type: 'success',
        text: json.message ?? 'Blink transaction submitted on Solana',
        sig,
      });
    } catch (err) {
      setTxState({
        type: 'error',
        text: err instanceof Error ? err.message : 'Action signing failed',
      });
    } finally {
      setBusyLabel(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl shade-modal p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lightning size={18} weight="duotone" className="text-[#3B82F6]" />
            <h3 className="text-[15px] font-semibold text-[#F4F6FA]">Guarded Solana Blink</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full shade-pill flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Blink Card Preview & Live Execution */}
        <div className="rounded-2xl shade-elevated p-4 space-y-3">
          {loading ? (
            <div className="py-8 text-center text-[12px] text-[#636E80]">
              Verifying live action endpoint
            </div>
          ) : meta ? (
            <>
              <div className="flex items-center gap-3">
                <img
                  src={meta.icon}
                  alt={meta.title}
                  className="w-11 h-11 rounded-2xl object-cover bg-[#0C0F14]"
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F4F6FA] truncate">
                    {meta.title}
                  </div>
                  <div className="text-[11px] text-[#98A2B3] line-clamp-2">
                    {meta.description}
                  </div>
                </div>
              </div>

              {meta.disabled && meta.error ? (
                <div className="px-3 py-2 rounded-xl status-pill-danger text-[11px] font-medium">
                  {meta.error.message}
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl status-pill-pass text-[11px] font-medium flex items-center gap-1.5">
                  <ShieldCheck size={14} weight="duotone" />
                  <span>Verified at signing time before transaction build</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1">
                {(meta.links?.actions ?? []).slice(0, 3).map((act) => {
                  const isBusy = busyLabel === act.label;
                  return (
                    <button
                      key={act.label}
                      type="button"
                      disabled={Boolean(meta.disabled) || busyLabel !== null}
                      onClick={() => void handleExecuteAction(act)}
                      className={`h-9 rounded-xl flex items-center justify-center gap-1 text-[12px] font-semibold transition-opacity ${
                        meta.disabled
                          ? 'bg-[#1A202B] text-[#636E80] cursor-not-allowed'
                          : 'shade-btn-blue text-white cursor-pointer disabled:opacity-60'
                      }`}
                    >
                      {!connected && <PlugsConnected size={12} weight="bold" />}
                      <span>{isBusy ? 'Signing...' : act.label}</span>
                    </button>
                  );
                })}
              </div>

              {txState && (
                <div
                  className={`px-3 py-2 rounded-xl text-[11px] flex items-center justify-between gap-2 ${
                    txState.type === 'success'
                      ? 'status-pill-pass'
                      : txState.type === 'error'
                        ? 'status-pill-danger'
                        : 'status-pill-blue'
                  }`}
                >
                  <span className="truncate">{txState.text}</span>
                  {txState.sig && (
                    <a
                      href={`https://solscan.io/tx/${txState.sig}`}
                      target="_blank"
                      rel="noreferrer"
                      className="underline font-mono-num shrink-0"
                    >
                      Solscan
                    </a>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="text-[12px] text-[#98A2B3]">Unable to load action preview</div>
          )}
        </div>

        {/* Share Controls */}
        <div className="space-y-2">
          <div className="rounded-xl shade-well px-3 py-2 text-[11px] font-mono-num text-[#98A2B3] truncate">
            {fullActionUrl}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="h-10 rounded-xl shade-pill text-[12px] font-semibold text-[#F4F6FA] flex items-center justify-center gap-1.5 hover:bg-[#1E2532] cursor-pointer"
            >
              {copied ? <Check size={14} className="text-[#22C55E]" /> : <Copy size={14} />}
              <span>{copied ? 'Copied URL' : 'Copy Blink'}</span>
            </button>
            <a
              href={dialUrl}
              target="_blank"
              rel="noreferrer"
              className="h-10 rounded-xl shade-btn-blue text-[12px] font-semibold text-white flex items-center justify-center gap-1.5"
            >
              <span>Open in Dial</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
