import { ShieldWarning } from '@phosphor-icons/react';
import type { AuditedSwap, WalletAuditResponse } from '@shared/types';
import { fmtBps, fmtTimeAgo, fmtUsd } from '../lib/format';
import { DexAvatar, TokenAvatar } from './BrandMarks';

interface ActivityTabProps {
  audit: WalletAuditResponse | null;
  loading: boolean;
  selectedSwapId: string | null;
  onSelectSwap: (swap: AuditedSwap) => void;
  hideSummary?: boolean;
}

export function ActivityTab({
  audit,
  loading,
  selectedSwapId,
  onSelectSwap,
  hideSummary = false,
}: ActivityTabProps) {
  if (loading && !audit) {
    return (
      <div>
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-14 px-4 py-3 hairline-b animate-pulse bg-[#0B0E14]/40" />
        ))}
      </div>
    );
  }

  if (!audit || audit.swaps.length === 0) {
    return (
      <div className="p-8 text-center space-y-1.5 hairline-b">
        <div className="text-[13px] font-medium text-[#D0D7E2]">No recent Solana swaps</div>
        <div className="text-[11px] text-[#636E80]">Try a demo wallet to inspect fill quality</div>
      </div>
    );
  }

  return (
    <div>
      {!hideSummary && (
        <div className="grid grid-cols-3 divide-x divide-white/[0.06] hairline-b bg-[#0A0D13]">
          <div className="px-3 py-2.5">
            <div className="text-[10px] text-[#636E80]">Execution Tax</div>
            <div
              className={`text-[13px] font-semibold font-mono-num mt-0.5 ${
                audit.totalHiddenSlippageUsd > 25 ? 'text-[#EF4444]' : 'text-[#F4F6FA]'
              }`}
            >
              {audit.totalHiddenSlippageUsd > 0 ? `-${fmtUsd(audit.totalHiddenSlippageUsd)}` : '$0'}
            </div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[10px] text-[#636E80]">Avg Drag</div>
            <div className="text-[13px] font-semibold font-mono-num text-[#F4F6FA] mt-0.5">
              {fmtBps(audit.avgDragBps, false)}
            </div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[10px] text-[#636E80]">Flagged</div>
            <div
              className={`text-[13px] font-semibold font-mono-num mt-0.5 ${
                audit.anomalousCount > 0 ? 'text-[#EF4444]' : 'text-[#22C55E]'
              }`}
            >
              {audit.anomalousCount} / {audit.swapsCount}
            </div>
          </div>
        </div>
      )}

      {/* Flush Audited Swaps Rows */}
      <div>
        {audit.swaps.map((s) => {
          const active = s.id === selectedSwapId;
          const isBad = s.grade === 'D' || s.grade === 'F' || s.likelySandwiched;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectSwap(s)}
              className={`w-full px-4 py-3 hairline-b flex items-center justify-between gap-2 text-left cursor-pointer ${
                active ? 'flat-row-active' : 'flat-row'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <TokenAvatar src={s.tokenLogoUrl} symbol={s.tokenSymbol} size={32} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded-md ${
                        s.kind === 'buy' ? 'status-pill-pass' : 'status-pill-danger'
                      }`}
                    >
                      {s.kind}
                    </span>
                    <span className="text-[12px] font-semibold text-[#F4F6FA] truncate">
                      {s.tokenSymbol}
                    </span>
                    {s.likelySandwiched && (
                      <ShieldWarning size={13} weight="duotone" className="text-[#EF4444] shrink-0" />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-[#636E80] mt-0.5 min-w-0">
                    <DexAvatar dexId={s.dexId} name={s.dexName} size={13} />
                    <span className="truncate max-w-[115px]">{s.dexName}</span>
                    <span className="shrink-0">·</span>
                    <span className="whitespace-nowrap shrink-0">{fmtTimeAgo(s.blockTimestamp)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <div className="text-[12px] font-mono-num font-semibold text-[#F4F6FA]">
                    {fmtUsd(s.volumeUsd)}
                  </div>
                  <div
                    className={`text-[10px] font-mono-num ${
                      s.slippageBps <= 25 ? 'text-[#22C55E]' : isBad ? 'text-[#EF4444]' : 'text-[#98A2B3]'
                    }`}
                  >
                    {s.hasCandleMatch ? fmtBps(s.slippageBps) : 'Unmatched'}
                  </div>
                </div>

                <span
                  className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-bold flex items-center justify-center ${
                    s.grade === 'A' || s.grade === 'B'
                      ? 'status-pill-pass'
                      : s.grade === 'C'
                        ? 'status-pill-blue'
                        : 'status-pill-danger'
                  }`}
                >
                  {s.grade}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
