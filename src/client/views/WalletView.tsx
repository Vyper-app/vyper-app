import { useState } from 'react';
import {
  ArrowSquareOut,
  ChartLineUp,
  Check,
  ClockCounterClockwise,
  Coins,
  Copy,
  PlugsConnected,
  UserCheck,
  UserPlus,
  Wallet,
} from '@phosphor-icons/react';
import { useWallet } from '@solana/wallet-adapter-react';
import type {
  WalletAuditResponse,
  WalletHolding,
  WalletPortfolioResponse,
} from '@shared/types';
import { fmtTimeAgo, fmtTokenAmount, fmtUsd, shortAddr } from '../lib/format';
import { TokenAvatar } from '../components/BrandMarks';
import { TokensTab } from '../components/TokensTab';
import { useWalletUi } from '../components/WalletProviderShell';

interface WalletViewProps {
  activeAddress: string;
  activeLabel: string | null;
  portfolio: WalletPortfolioResponse | null;
  loading: boolean;
  audit: WalletAuditResponse | null;
  auditLoading: boolean;
  selectedMint: string;
  savedWithVyperUsd?: number;
  isFollowing: boolean;
  onToggleFollow: () => void;
  onSelectHolding: (holding: WalletHolding) => void;
  onQuickSwap: (holding: WalletHolding) => void;
  onSelectActivityMint: (mint: string) => void;
  onOpenTerminal: () => void;
}

export function WalletView({
  activeAddress,
  activeLabel,
  portfolio,
  loading,
  audit,
  auditLoading,
  selectedMint,
  savedWithVyperUsd = 0,
  isFollowing,
  onToggleFollow,
  onSelectHolding,
  onQuickSwap,
  onSelectActivityMint,
  onOpenTerminal,
}: WalletViewProps) {
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<'holdings' | 'activity'>('holdings');
  const { connected, publicKey, wallet } = useWallet();
  const { openConnectModal } = useWalletUi();
  const isViewingConnected = Boolean(connected && publicKey && publicKey.toBase58() === activeAddress);

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const swaps = audit?.swaps ?? [];
  const historyFillSavingsUsd = swaps.reduce(
    (sum, sw) => (sw.slippageBps < 0 ? sum + Math.abs((sw.volumeUsd * sw.slippageBps) / 10000) : sum),
    0,
  );
  const displaySavedUsd = isViewingConnected ? savedWithVyperUsd : historyFillSavingsUsd;
  const showSavedPill = isViewingConnected ? savedWithVyperUsd >= 0.5 : historyFillSavingsUsd > 1;

  return (
    <div className="flex flex-col">
      {/* Band 1: Clean Account Header */}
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
                ? `Connected via ${wallet?.adapter.name ?? 'Solana Wallet'}`
                : 'Solana Trader Profile'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showSavedPill && (
            <span className="h-8 px-2.5 rounded-lg status-pill-pass text-[11px] font-semibold inline-flex items-center">
              Saved {fmtUsd(displaySavedUsd)} with Vyper
            </span>
          )}
          {!isViewingConnected && (
            <button
              type="button"
              onClick={onToggleFollow}
              className={`h-8 px-3 rounded-lg border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                isFollowing
                  ? 'status-pill-blue border-[#3B82F6]/35'
                  : 'bg-[#141923] hover:bg-[#1B2230] border-white/[0.06] text-[#D0D7E2] hover:text-[#F4F6FA]'
              }`}
            >
              {isFollowing ? <UserCheck size={14} weight="bold" /> : <UserPlus size={14} />}
              <span>{isFollowing ? 'Following' : 'Follow'}</span>
            </button>
          )}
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
            onClick={onOpenTerminal}
            className="h-8 px-3 rounded-lg shade-btn-blue text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ChartLineUp size={14} weight="bold" />
            <span>Trade</span>
          </button>
        </div>
      </div>

      {/* Band 2: Clean 4-Column Account Metrics */}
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
          <div className="text-[11px] text-[#636E80]">Tokens Held</div>
          <div className="text-[16px] font-bold font-mono-num text-[#F4F6FA] mt-0.5">
            {portfolio ? portfolio.holdingsCount : 0}
          </div>
        </div>
      </div>

      {/* Band 3: Holdings / Activity Tabs */}
      <div className="px-4 sm:px-6 bg-[#090B0E] hairline-b flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-6">
          {(
            [
              { id: 'holdings', label: 'Holdings', icon: Coins, count: portfolio?.holdings.length },
              { id: 'activity', label: 'Activity', icon: ClockCounterClockwise, count: swaps.length },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative h-10 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active ? 'text-[#F4F6FA]' : 'text-[#98A2B3] hover:text-[#F4F6FA]'
                }`}
              >
                <Icon
                  size={14}
                  weight={active ? 'fill' : 'duotone'}
                  className={active ? 'text-[#3B82F6]' : undefined}
                />
                <span>{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono-num bg-[#151B25] text-[#98A2B3]">
                    {item.count}
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 inset-x-0 h-[2px] bg-[#3B82F6] rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Band 4: Holdings or Activity List */}
      {tab === 'holdings' ? (
        <TokensTab
          portfolio={portfolio}
          loading={loading}
          selectedMint={selectedMint}
          onSelectHolding={onSelectHolding}
          onQuickSwap={onQuickSwap}
        />
      ) : auditLoading && swaps.length === 0 ? (
        <div>
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-14 px-4 sm:px-6 py-3 hairline-b animate-pulse bg-[#0B0E14]/40" />
          ))}
        </div>
      ) : swaps.length === 0 ? (
        <div className="p-10 text-center space-y-1.5 hairline-b">
          <ClockCounterClockwise size={22} className="mx-auto text-[#636E80]" />
          <div className="text-[13px] font-medium text-[#D0D7E2]">No recent swaps found</div>
          <div className="text-[11px] text-[#636E80]">
            Completed Solana swaps will appear here automatically
          </div>
        </div>
      ) : (
        <div>
          {swaps.map((sw) => {
            const badFill = sw.isAnomalous || sw.likelySandwiched || Math.abs(sw.slippageBps) > 100;
            return (
              <div
                key={sw.id}
                onClick={() => onSelectActivityMint(sw.tokenMint)}
                className="px-4 sm:px-6 py-3 hairline-b flat-row flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <TokenAvatar src={sw.tokenLogoUrl} symbol={sw.tokenSymbol} size={32} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[11px] font-semibold uppercase ${
                          sw.kind === 'buy' ? 'text-[#22C55E]' : 'text-[#F87171]'
                        }`}
                      >
                        {sw.kind === 'buy' ? 'Bought' : 'Sold'}
                      </span>
                      <span className="text-[13px] font-semibold text-[#F4F6FA] truncate">
                        {fmtTokenAmount(sw.tokenAmount)} {sw.tokenSymbol}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                          badFill ? 'status-pill-danger' : 'status-pill-pass'
                        }`}
                      >
                        {badFill ? 'High Slippage' : 'Good Price'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#636E80] truncate">
                      {sw.dexName} · {fmtTimeAgo(sw.blockTimestamp)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-[13px] font-semibold font-mono-num text-[#F4F6FA]">
                      {fmtUsd(sw.volumeUsd)}
                    </div>
                    <a
                      href={`https://solscan.io/tx/${sw.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-[10px] text-[#98A2B3] hover:text-[#3B82F6] inline-flex items-center gap-0.5 justify-end"
                    >
                      <span>Solscan</span>
                      <ArrowSquareOut size={10} />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
