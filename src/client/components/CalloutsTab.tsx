import { useState } from 'react';
import {
  ArrowSquareOut,
  Broadcast,
  Lightning,
  Plus,
  ShieldCheck,
  ShieldWarning,
  Signature,
  UserCheck,
  UserPlus,
} from '@phosphor-icons/react';
import type { SocialCallout } from '@shared/types';
import { fmtCompactUsd, fmtPriceCheck, fmtTimeAgo } from '../lib/format';
import { TokenAvatar } from './BrandMarks';

interface CalloutsTabProps {
  callouts: SocialCallout[];
  loading: boolean;
  followedTraders: string[];
  isFollowing: (address: string) => boolean;
  onToggleFollow: (address: string) => void;
  onInspectTrader: (address: string, label: string) => void;
  onGuardedCopy: (callout: SocialCallout) => void;
  onInspectAsset: (callout: SocialCallout) => void;
  onOpenPostModal: () => void;
  onOpenBlink: (blinkUrl: string) => void;
}

export function CalloutsTab({
  callouts,
  loading,
  followedTraders,
  isFollowing,
  onToggleFollow,
  onInspectTrader,
  onGuardedCopy,
  onInspectAsset,
  onOpenPostModal,
  onOpenBlink,
}: CalloutsTabProps) {
  const [filter, setFilter] = useState<'all' | 'following' | 'rwa' | 'crypto' | 'signed'>('all');

  const visible = callouts.filter((c) => {
    if (filter === 'following') return isFollowing(c.callerAddress);
    if (filter === 'rwa') return c.kind === 'rwa';
    if (filter === 'crypto') return c.kind === 'crypto';
    if (filter === 'signed') return c.source === 'signed';
    return true;
  });

  return (
    <div>
      {/* Flush Filter Strip + Post CTA */}
      <div className="px-3 py-2 hairline-b bg-[#0A0D13] flex items-center justify-between gap-2 sticky top-0 z-10">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          {(
            [
              ['all', 'All'],
              ['following', followedTraders.length > 0 ? `Following (${followedTraders.length})` : 'Following'],
              ['rwa', 'Stocks'],
              ['crypto', 'Crypto'],
              ['signed', 'Signed'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === key
                  ? 'status-pill-blue'
                  : 'text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-white/[0.04]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenPostModal}
          className="h-7 px-2.5 rounded-lg shade-btn-blue text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Plus size={12} weight="bold" />
          <span>Post</span>
        </button>
      </div>

      {/* Flush Callout Stream */}
      {loading && callouts.length === 0 ? (
        <div>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 hairline-b px-3.5 py-3 animate-pulse bg-[#0B0E14]/40" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="p-8 text-center space-y-1.5 hairline-b">
          <Broadcast size={22} className="mx-auto text-[#636E80]" />
          <div className="text-[12px] font-medium text-[#D0D7E2]">
            {filter === 'following' ? 'Not following any callers yet' : 'No callouts in this view'}
          </div>
          {filter === 'following' && (
            <div className="text-[11px] text-[#636E80]">
              Tap the follow icon on any trader to track their callouts
            </div>
          )}
        </div>
      ) : (
        <div>
          {visible.map((c) => {
            const check = fmtPriceCheck(c.spreadBps, c.maxSpreadBps, c.direction);
            const isPass = c.guardStatus === 'PASS' && (c.kind !== 'rwa' || check.healthy);
            const followed = isFollowing(c.callerAddress);
            const copyTargetSymbol = c.betterIssuerSymbol ?? c.symbol;

            return (
              <article
                key={c.id}
                onClick={() => onInspectAsset(c)}
                className="px-3.5 py-3 hairline-b flat-row space-y-2.5 cursor-pointer"
              >
                {/* Caller Row */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectTrader(c.callerAddress, `Trader ${c.callerShort}`);
                      }}
                      title="View trader profile"
                      className="flex items-center gap-1.5 min-w-0 hover:text-[#3B82F6] transition-colors cursor-pointer"
                    >
                      {c.source === 'signed' ? (
                        <Signature size={13} weight="duotone" className="text-[#3B82F6] shrink-0" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isPass ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                          }`}
                        />
                      )}
                      <span className="text-[11px] font-mono-num font-medium text-[#D0D7E2] hover:text-[#3B82F6]">
                        {c.callerShort}
                      </span>
                    </button>

                    {c.callerRealizedPnlUsd !== null && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono-num font-semibold ${
                          c.callerRealizedPnlUsd >= 0 ? 'status-pill-pass' : 'status-pill-danger'
                        }`}
                      >
                        PnL {fmtCompactUsd(c.callerRealizedPnlUsd)}
                      </span>
                    )}

                    <button
                      type="button"
                      aria-label={followed ? `Unfollow ${c.callerShort}` : `Follow ${c.callerShort}`}
                      title={followed ? 'Following' : 'Follow trader'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFollow(c.callerAddress);
                      }}
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        followed
                          ? 'text-[#3B82F6] bg-[#3B82F6]/15'
                          : 'text-[#636E80] hover:text-[#F4F6FA] hover:bg-white/[0.05]'
                      }`}
                    >
                      {followed ? <UserCheck size={11} weight="bold" /> : <UserPlus size={11} />}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {c.txHash ? (
                      <a
                        href={`https://solscan.io/tx/${c.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-1.5 py-0.5 rounded-md bg-[#121721] text-[10px] text-[#98A2B3] hover:text-[#3B82F6] inline-flex items-center gap-1"
                        title="Verify transaction on Solscan"
                      >
                        <span>Tx</span>
                        <ArrowSquareOut size={10} />
                      </a>
                    ) : c.source === 'signed' ? (
                      <span className="px-1.5 py-0.5 rounded-md status-pill-blue text-[10px] font-medium">
                        {c.verifiedProof === 'verified_trade' ? 'Verified Trade' : 'Holder'}
                      </span>
                    ) : null}

                    <span className="text-[10px] font-mono-num text-[#636E80]">
                      {fmtTimeAgo(c.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Token + Price Check Badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TokenAvatar src={c.logoUrl} symbol={c.symbol} size={30} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-semibold uppercase ${
                            c.direction === 'buy' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                          }`}
                        >
                          {c.direction}
                        </span>
                        <span className="text-[13px] font-semibold text-[#F4F6FA] truncate">
                          {fmtCompactUsd(c.tradeSizeUsd)} {c.symbol}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#98A2B3] truncate">{c.note}</div>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-1 rounded-full text-[10px] font-semibold flex items-center gap-1 shrink-0 ${
                      isPass ? 'status-pill-pass' : 'status-pill-danger'
                    }`}
                  >
                    {isPass ? (
                      <ShieldCheck size={12} weight="bold" />
                    ) : (
                      <ShieldWarning size={12} weight="bold" />
                    )}
                    <span>
                      {c.kind === 'rwa' ? check.label : isPass ? 'Live' : 'Caution'}
                    </span>
                  </span>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onGuardedCopy(c);
                    }}
                    className={`flex-1 h-8 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      isPass || c.betterIssuerMint
                        ? 'shade-btn-blue text-white'
                        : 'shade-btn-danger'
                    }`}
                  >
                    {isPass
                      ? `Copy ${c.direction === 'buy' ? 'Buy' : 'Sell'} ${c.symbol}`
                      : c.betterIssuerMint
                        ? `Use Best Price ${copyTargetSymbol}`
                        : 'Review Trade'}
                  </button>

                  <button
                    type="button"
                    title="Share Blink"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenBlink(c.blinkUrl);
                    }}
                    className="w-8 h-8 rounded-xl shade-pill flex items-center justify-center text-[#98A2B3] hover:text-[#3B82F6] cursor-pointer"
                  >
                    <Lightning size={14} weight="duotone" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
