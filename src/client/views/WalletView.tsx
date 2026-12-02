import { useState } from 'react';
import {
  ChartLineUp,
  Check,
  Copy,
  PlugsConnected,
  ShieldCheck,
  Wallet,
} from '@phosphor-icons/react';
import { useWallet } from '@solana/wallet-adapter-react';
import type { WalletHolding, WalletPortfolioResponse } from '@shared/types';
import { fmtUsd, shortAddr } from '../lib/format';
import { TokensTab } from '../components/TokensTab';
import { useWalletUi } from '../components/WalletProviderShell';

interface WalletViewProps {
  activeAddress: string;
  activeLabel: string | null;
  portfolio: WalletPortfolioResponse | null;
  loading: boolean;
  selectedMint: string;
  onSelectHolding: (holding: WalletHolding) => void;
  onQuickSwap: (holding: WalletHolding) => void;
  onOpenTerminal: () => void;
  onOpenAudit: () => void;
}

export function WalletView({
  activeAddress,
  activeLabel,
  portfolio,
  loading,
  selectedMint,
  onSelectHolding,
  onQuickSwap,
  onOpenTerminal,
  onOpenAudit,
}: WalletViewProps) {
  const [copied, setCopied] = useState(false);
  const { connected, publicKey, wallet } = useWallet();
  const { openConnectModal } = useWalletUi();
  const isViewingConnected = Boolean(connected && publicKey && publicKey.toBase58() === activeAddress);

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex flex-col">
      {/* Band 1: Flush Account Header */}
      <div className="px-4 sm:px-6 py-4 hairline-b bg-[#0B0E14] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl status-pill-blue flex items-center justify-center shrink-0">
            <Wallet size={18} weight="duotone" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[17px] font-bold text-[#F4F6FA] truncate">
                {activeLabel ?? 'Solana Wallet'}
              </h1>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#141923] hover:bg-[#1B2230] text-[11px] font-mono-num text-[#98A2B3] hover:text-[#F4F6FA] cursor-pointer"
              >
                <span>{shortAddr(activeAddress)}</span>
                {copied ? (
                  <Check size={11} className="text-[#22C55E]" weight="bold" />
                ) : (
                  <Copy size={11} />
                )}
              </button>
            </div>
            <p className="text-[12px] text-[#636E80] mt-0.5">
              {isViewingConnected
                ? `Connected via ${wallet?.adapter.name ?? 'Solana Wallet'} · CoinGecko RWA parity check`
                : 'Inspecting Solana balances with CoinGecko RWA parity check'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!connected && (
            <button
              type="button"
              onClick={openConnectModal}
              className="h-8 px-3 rounded-lg bg-[#141923] hover:bg-[#1B2230] border border-white/[0.06] text-[12px] font-medium text-[#3B82F6] hover:text-[#60A5FA] flex items-center gap-1.5 cursor-pointer"
            >
              <PlugsConnected size={14} weight="bold" />
              <span>Connect Wallet</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAudit}
            className="h-8 px-3 rounded-lg bg-[#141923] hover:bg-[#1B2230] border border-white/[0.06] text-[12px] font-medium text-[#D0D7E2] hover:text-[#F4F6FA] flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck size={14} weight="duotone" className="text-[#3B82F6]" />
            <span>Execution Audit</span>
          </button>
          <button
            type="button"
            onClick={onOpenTerminal}
            className="h-8 px-3 rounded-lg shade-btn-blue text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ChartLineUp size={14} weight="bold" />
            <span>Trade Parity</span>
          </button>
        </div>
      </div>

      {/* Band 2: Flush 4-Column Account Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 hairline-b bg-[#0A0D13]">
        <div className="px-4 sm:px-6 py-3 hairline-r border-b lg:border-b-0 border-white/[0.065]">
          <div className="text-[11px] text-[#636E80]">Portfolio Value</div>
          <div className="text-[16px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {portfolio ? fmtUsd(portfolio.totalValueUsd) : loading ? 'Loading' : '$0.00'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 lg:border-r border-b lg:border-b-0 border-white/[0.065]">
          <div className="text-[11px] text-[#636E80]">Realized PnL</div>
          <div
            className={`text-[16px] font-bold font-mono-num mt-0.5 ${
              (portfolio?.realizedPnlUsd ?? 0) >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'
            }`}
          >
            {portfolio ? fmtUsd(portfolio.realizedPnlUsd, true) : '$0.00'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 hairline-r">
          <div className="text-[11px] text-[#636E80]">Unrealized PnL</div>
          <div
            className={`text-[16px] font-bold font-mono-num mt-0.5 ${
              (portfolio?.unrealizedPnlUsd ?? 0) >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'
            }`}
          >
            {portfolio ? fmtUsd(portfolio.unrealizedPnlUsd, true) : '$0.00'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3">
          <div className="text-[11px] text-[#636E80]">Tracked Assets</div>
          <div className="text-[16px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {portfolio ? portfolio.holdingsCount : 0}
          </div>
        </div>
      </div>

      {/* Band 3: Flush Token Holdings Section */}
      <div className="px-4 sm:px-6 py-2.5 bg-[#090B0E] hairline-b flex items-center justify-between">
        <span className="text-[12px] font-semibold text-[#F4F6FA]">Token Holdings</span>
        <span className="text-[11px] text-[#636E80]">Click any token to inspect parity</span>
      </div>

      <TokensTab
        portfolio={portfolio}
        loading={loading}
        selectedMint={selectedMint}
        onSelectHolding={onSelectHolding}
        onQuickSwap={onQuickSwap}
      />
    </div>
  );
}
