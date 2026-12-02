import { useState } from 'react';
import {
  CaretDown,
  Check,
  MagnifyingGlass,
  PlugsConnected,
  Pulse,
  SignOut,
  Wallet,
} from '@phosphor-icons/react';
import { useWallet } from '@solana/wallet-adapter-react';
import type { LiveTickerEvent } from '@shared/types';
import { DEMO_WALLETS, type DemoWalletOption } from '../lib/api';
import { fmtBps, fmtCompactUsd, fmtUsd, isSpreadHealthy, shortAddr } from '../lib/format';
import { TokenAvatar, VyperLogo } from './BrandMarks';

interface HeaderProps {
  ticker: LiveTickerEvent[];
  activeAddress: string;
  activeLabel: string | null;
  portfolioUsd: number | null;
  onSelectAddress: (address: string, label: string | null) => void;
  onSelectTickerAsset: (event: LiveTickerEvent) => void;
  onOpenCommandPalette: () => void;
  onGoExplore: () => void;
}

export function Header({
  ticker,
  activeAddress,
  activeLabel,
  portfolioUsd,
  onSelectAddress,
  onSelectTickerAsset,
  onOpenCommandPalette,
  onGoExplore,
}: HeaderProps) {
  const { wallets, publicKey, connected, select, connect, disconnect } = useWallet();
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [connectMenuOpen, setConnectMenuOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [connectError, setConnectError] = useState<string | null>(null);

  const handleWalletSelect = async (walletName: string) => {
    setConnectError(null);
    try {
      const target = wallets.find((w) => w.adapter.name === walletName);
      if (!target) return;
      select(target.adapter.name);
      await target.adapter.connect();
      if (target.adapter.publicKey) {
        onSelectAddress(target.adapter.publicKey.toBase58(), target.adapter.name);
      }
      setConnectMenuOpen(false);
    } catch (err) {
      try {
        await connect();
        setConnectMenuOpen(false);
      } catch (e2) {
        setConnectError(
          e2 instanceof Error ? e2.message : err instanceof Error ? err.message : 'Wallet rejected',
        );
      }
    }
  };

  const applyCustomAddress = () => {
    const trimmed = customInput.trim();
    if (trimmed.length >= 32 && trimmed.length <= 48) {
      onSelectAddress(trimmed, 'Custom Wallet');
      setCustomInput('');
      setWalletMenuOpen(false);
    }
  };

  const tickerLoop = ticker.length > 0 ? [...ticker, ...ticker] : [];

  return (
    <header className="h-14 shrink-0 col-header px-3 sm:px-5 flex items-center gap-3 justify-between z-30 relative">
      {/* Mobile Brand Anchor (Desktop brand sits in LeftSidebar) */}
      <div className="flex md:hidden items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onGoExplore}
          className="flex items-center gap-2 cursor-pointer"
        >
          <VyperLogo size={25} />
          <span className="text-[15px] font-bold tracking-tight text-[#F4F6FA]">Vyper</span>
        </button>
      </div>

      {/* Desktop Search Trigger + Live Onchain Ticker Tape */}
      <div className="hidden md:flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="h-9 w-52 xl:w-64 shrink-0 rounded-xl shade-well px-3 flex items-center justify-between text-[12px] text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-[#11151E] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <MagnifyingGlass size={14} className="text-[#636E80] shrink-0" />
            <span className="truncate">Search tokens or wallets</span>
          </span>
          <span className="px-1.5 py-0.5 rounded-md bg-[#181E29] text-[10px] font-mono-num text-[#98A2B3] shrink-0">
            ⌘K
          </span>
        </button>

        <div className="hidden lg:flex flex-1 min-w-0 overflow-hidden ticker-wrap rounded-full shade-well px-2 py-1 fade-edges-x">
          {tickerLoop.length > 0 ? (
            <div className="ticker-track gap-2 items-center">
              {tickerLoop.map((ev, idx) => {
                const isPass =
                  ev.guardStatus === 'PASS' &&
                  (ev.kind !== 'rwa' || isSpreadHealthy(ev.spreadBps, 50, ev.direction));
                return (
                  <button
                    key={`${ev.id}_${idx}`}
                    type="button"
                    onClick={() => onSelectTickerAsset(ev)}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full shade-pill hover:bg-[#1E2532] transition-colors shrink-0 cursor-pointer"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isPass ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                      }`}
                    />
                    <TokenAvatar src={ev.logoUrl} symbol={ev.symbol} size={15} />
                    <span className="text-[11px] font-medium text-[#98A2B3] font-mono-num">
                      {ev.callerShort}
                    </span>
                    <span
                      className={`text-[11px] font-semibold uppercase ${
                        ev.direction === 'buy' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {ev.direction}
                    </span>
                    <span className="text-[11px] font-semibold text-[#F4F6FA] font-mono-num">
                      {fmtCompactUsd(ev.sizeUsd)} {ev.symbol}
                    </span>
                    <span
                      className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded-full ${
                        isPass ? 'status-pill-pass' : 'status-pill-danger'
                      }`}
                    >
                      {ev.kind === 'rwa' ? `Parity ${fmtBps(ev.spreadBps)}` : isPass ? 'Safe' : 'Risk'}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-0.5 text-[11px] text-[#636E80]">
              <Pulse size={12} />
              <span>Syncing Solana onchain tape</span>
            </div>
          )}
        </div>
      </div>

      {/* Right: Account Switcher + Solana Wallet Connect */}
      <div className="flex items-center gap-2 shrink-0 relative">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setWalletMenuOpen((v) => !v);
              setConnectMenuOpen(false);
            }}
            className="h-9 px-2.5 sm:px-3 rounded-xl shade-pill flex items-center gap-2 text-[12px] font-medium text-[#D0D7E2] hover:bg-[#1D2430] transition-colors cursor-pointer"
          >
            <Wallet size={14} weight="duotone" className="text-[#3B82F6] shrink-0" />
            <span className="hidden sm:inline truncate max-w-[110px]">
              {activeLabel ?? 'Wallet'}
            </span>
            <span className="font-mono-num text-[#98A2B3]">{shortAddr(activeAddress)}</span>
            {portfolioUsd != null && portfolioUsd > 0 && (
              <span className="hidden xl:inline font-mono-num text-[#F4F6FA] pl-1">
                {fmtUsd(portfolioUsd)}
              </span>
            )}
            <CaretDown size={12} className="text-[#636E80] shrink-0" />
          </button>

          {walletMenuOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-2xl shade-modal p-3 z-50 space-y-2.5">
              <div className="text-[11px] font-medium text-[#636E80] px-1">
                Inspect Solana Wallet
              </div>
              <div className="space-y-1">
                {DEMO_WALLETS.map((w: DemoWalletOption) => {
                  const selected = w.address === activeAddress;
                  return (
                    <button
                      key={w.address}
                      type="button"
                      onClick={() => {
                        onSelectAddress(w.address, w.label);
                        setWalletMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between text-left cursor-pointer ${
                        selected ? 'shade-row-active' : 'shade-row'
                      }`}
                    >
                      <div>
                        <div className="text-[12px] font-medium text-[#F4F6FA]">{w.label}</div>
                        <div className="text-[11px] font-mono-num text-[#636E80]">
                          {shortAddr(w.address)}
                        </div>
                      </div>
                      {selected && <Check size={14} className="text-[#3B82F6]" weight="bold" />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 flex items-center gap-1.5">
                <div className="flex-1 shade-well rounded-xl px-2.5 h-8 flex items-center gap-1.5">
                  <MagnifyingGlass size={13} className="text-[#636E80] shrink-0" />
                  <input
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && applyCustomAddress()}
                    placeholder="Paste Solana address"
                    className="w-full bg-transparent text-[11px] font-mono-num text-[#F4F6FA] placeholder:text-[#636E80] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={applyCustomAddress}
                  className="h-8 px-2.5 rounded-xl shade-pill text-[11px] font-medium text-[#F4F6FA] hover:bg-[#232B39] cursor-pointer"
                >
                  Load
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          {connected && publicKey ? (
            <button
              type="button"
              onClick={() => {
                setConnectMenuOpen((v) => !v);
                setWalletMenuOpen(false);
              }}
              className="h-9 px-3 rounded-xl status-pill-blue flex items-center gap-2 text-[12px] font-medium cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
              <span className="font-mono-num">{shortAddr(publicKey.toBase58())}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConnectMenuOpen((v) => !v);
                setWalletMenuOpen(false);
              }}
              className="h-9 px-3 sm:px-3.5 rounded-xl shade-btn-blue text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <PlugsConnected size={14} weight="bold" />
              <span>Connect</span>
            </button>
          )}

          {connectMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl shade-modal p-3 z-50 space-y-2">
              <div className="text-[11px] font-medium text-[#636E80] px-1">Solana Signer</div>
              {connected && publicKey ? (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl shade-well text-[11px] font-mono-num text-[#D0D7E2] break-all">
                    {publicKey.toBase58()}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectAddress(publicKey.toBase58(), 'Connected');
                      setConnectMenuOpen(false);
                    }}
                    className="w-full h-8 rounded-xl shade-pill text-[12px] font-medium text-[#F4F6FA] hover:bg-[#1E2533] cursor-pointer"
                  >
                    Inspect My Wallet
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      disconnect();
                      setConnectMenuOpen(false);
                    }}
                    className="w-full h-8 rounded-xl status-pill-danger text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <SignOut size={13} />
                    <span>Disconnect</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {wallets.map((w) => (
                    <button
                      key={w.adapter.name}
                      type="button"
                      onClick={() => handleWalletSelect(w.adapter.name)}
                      className="w-full px-3 py-2 rounded-xl shade-row flex items-center justify-between text-[12px] font-medium text-[#F4F6FA] cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        {w.adapter.icon && (
                          <img
                            src={w.adapter.icon}
                            alt={w.adapter.name}
                            className="w-4 h-4 rounded-sm"
                          />
                        )}
                        <span>{w.adapter.name}</span>
                      </div>
                      <span className="text-[10px] text-[#636E80]">
                        {w.readyState === 'Installed' ? 'Ready' : 'Detect'}
                      </span>
                    </button>
                  ))}
                  {connectError && (
                    <div className="text-[11px] text-[#F87171] px-1">{connectError}</div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
