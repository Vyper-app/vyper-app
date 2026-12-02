import { useEffect, useRef, useState } from 'react';
import { WalletReadyState } from '@solana/wallet-adapter-base';
import { useConnection, useWallet, type Wallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import {
  ArrowsClockwise,
  ArrowSquareOut,
  Check,
  Copy,
  PlugsConnected,
  SignOut,
  Wallet as WalletIcon,
  X,
} from '@phosphor-icons/react';
import { useWalletUi } from './WalletProviderShell';

interface WalletConnectModalProps {
  onInspectConnected: (address: string, label: string) => void;
}

export function WalletConnectModal({ onInspectConnected }: WalletConnectModalProps) {
  const { connection } = useConnection();
  const { wallets, wallet, publicKey, connected, connecting, select, connect, disconnect } =
    useWallet();
  const { connectModalOpen, closeConnectModal, walletError, clearWalletError } = useWalletUi();

  const [pendingName, setPendingName] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const prevConnectedRef = useRef(connected);

  useEffect(() => {
    if (connectModalOpen) {
      setLocalError(null);
    } else {
      setPendingName(null);
    }
  }, [connectModalOpen]);

  useEffect(() => {
    const justConnected = !prevConnectedRef.current && connected && Boolean(publicKey);
    prevConnectedRef.current = connected;
    if (justConnected && connectModalOpen) {
      setPendingName(null);
      closeConnectModal();
    }
  }, [connected, publicKey, connectModalOpen, closeConnectModal]);

  useEffect(() => {
    if (!connectModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConnectModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [connectModalOpen, closeConnectModal]);

  const loadSolBalance = async () => {
    if (!publicKey) return;
    setBalanceLoading(true);
    try {
      const lamports = await connection.getBalance(publicKey, 'confirmed');
      setSolBalance(lamports / LAMPORTS_PER_SOL);
    } catch {
      setSolBalance(null);
    } finally {
      setBalanceLoading(false);
    }
  };

  useEffect(() => {
    if (connectModalOpen && connected && publicKey) {
      void loadSolBalance();
    } else {
      setSolBalance(null);
    }
  }, [connectModalOpen, connected, publicKey]);

  if (!connectModalOpen) return null;

  const readyWallets = wallets.filter(
    (w) =>
      w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable
  );
  const moreWallets = wallets.filter(
    (w) =>
      w.readyState !== WalletReadyState.Installed && w.readyState !== WalletReadyState.Loadable
  );

  const handlePickWallet = async (target: Wallet) => {
    setLocalError(null);
    clearWalletError();
    setPendingName(target.adapter.name);

    try {
      if (wallet?.adapter.name === target.adapter.name) {
        await connect();
      } else {
        // Defer connection to WalletProvider autoConnect effect after adapter listeners bind
        select(target.adapter.name);
      }
    } catch (err) {
      setPendingName(null);
      setLocalError(err instanceof Error ? err.message : 'Unable to connect wallet');
    }
  };

  const activeError = localError ?? walletError;
  const fullAddress = publicKey?.toBase58() ?? '';

  const handleCopy = async () => {
    if (!fullAddress) return;
    await navigator.clipboard?.writeText(fullAddress).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={closeConnectModal}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connect Solana Wallet"
        className="w-full max-w-sm rounded-3xl shade-modal p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PlugsConnected size={18} weight="duotone" className="text-[#3B82F6]" />
            <h3 className="text-[15px] font-semibold text-[#F4F6FA]">
              {connected && publicKey ? 'Connected Solana Wallet' : 'Connect Solana Wallet'}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close wallet dialog"
            onClick={closeConnectModal}
            className="w-8 h-8 rounded-full shade-pill flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {connected && publicKey ? (
          <div className="space-y-3">
            <div className="rounded-2xl shade-well p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {wallet?.adapter.icon ? (
                    <img
                      src={wallet.adapter.icon}
                      alt={wallet.adapter.name}
                      className="w-5 h-5 rounded-md shrink-0"
                    />
                  ) : (
                    <WalletIcon size={16} className="text-[#3B82F6] shrink-0" />
                  )}
                  <span className="text-[13px] font-semibold text-[#F4F6FA] truncate">
                    {wallet?.adapter.name ?? 'Solana Wallet'}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold status-pill-pass shrink-0">
                  Connected
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-mono-num text-[#D0D7E2] break-all">
                  {fullAddress}
                </span>
                <button
                  type="button"
                  aria-label="Copy wallet address"
                  onClick={handleCopy}
                  className="w-7 h-7 rounded-lg shade-pill flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <Check size={13} className="text-[#22C55E]" weight="bold" />
                  ) : (
                    <Copy size={13} />
                  )}
                </button>
              </div>

              <div className="pt-2 hairline-t flex items-center justify-between text-[11px]">
                <span className="text-[#636E80]">Mainnet SOL Balance</span>
                <div className="flex items-center gap-1.5 font-mono-num font-semibold text-[#F4F6FA]">
                  <span>
                    {balanceLoading
                      ? 'Loading...'
                      : solBalance !== null
                        ? `${solBalance.toFixed(4)} SOL`
                        : 'RPC standby'}
                  </span>
                  <button
                    type="button"
                    aria-label="Refresh SOL balance"
                    onClick={() => void loadSolBalance()}
                    className="text-[#636E80] hover:text-[#F4F6FA] cursor-pointer"
                  >
                    <ArrowsClockwise size={12} />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onInspectConnected(fullAddress, wallet?.adapter.name ?? 'Connected Wallet');
                  closeConnectModal();
                }}
                className="w-full h-10 rounded-xl shade-btn-blue text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <WalletIcon size={15} weight="bold" />
                <span>Inspect My Wallet & Portfolio</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void disconnect();
                  }}
                  className="h-9 rounded-xl shade-pill text-[12px] font-medium text-[#D0D7E2] hover:text-[#F4F6FA] cursor-pointer"
                >
                  Switch Wallet
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void disconnect();
                    closeConnectModal();
                  }}
                  className="h-9 rounded-xl status-pill-danger text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <SignOut size={13} />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {readyWallets.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#636E80] px-0.5">
                  Detected in Browser
                </div>
                {readyWallets.map((w) => {
                  const isTrying = (connecting || pendingName === w.adapter.name) && pendingName === w.adapter.name;
                  return (
                    <button
                      key={w.adapter.name}
                      type="button"
                      onClick={() => void handlePickWallet(w)}
                      className="w-full px-3 py-2.5 rounded-2xl shade-row flex items-center justify-between text-[13px] font-semibold text-[#F4F6FA] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {w.adapter.icon ? (
                          <img
                            src={w.adapter.icon}
                            alt={w.adapter.name}
                            className="w-6 h-6 rounded-lg shrink-0"
                          />
                        ) : (
                          <WalletIcon size={18} className="text-[#3B82F6] shrink-0" />
                        )}
                        <span className="truncate">{w.adapter.name}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                          isTrying ? 'status-pill-blue' : 'status-pill-pass'
                        }`}
                      >
                        {isTrying ? 'Connecting...' : 'Ready'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl shade-well p-3 text-[12px] text-[#98A2B3] leading-relaxed">
                No Solana wallet extension detected yet. Install a supported wallet below and refresh to connect.
              </div>
            )}

            {moreWallets.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-medium text-[#636E80] px-0.5">
                  Install Wallet
                </div>
                {moreWallets.map((w) => (
                  <a
                    key={w.adapter.name}
                    href={w.adapter.url}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full px-3 py-2 rounded-2xl shade-row flex items-center justify-between text-[12px] font-medium text-[#98A2B3] hover:text-[#F4F6FA]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {w.adapter.icon && (
                        <img
                          src={w.adapter.icon}
                          alt={w.adapter.name}
                          className="w-5 h-5 rounded-md opacity-75 shrink-0"
                        />
                      )}
                      <span>{w.adapter.name}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#3B82F6]">
                      <span>Install</span>
                      <ArrowSquareOut size={12} />
                    </span>
                  </a>
                ))}
              </div>
            )}

            {activeError && (
              <div className="px-3 py-2 rounded-xl status-pill-danger text-[11px]">
                {activeError}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
