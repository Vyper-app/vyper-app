import { CaretDoubleLeft, CaretDoubleRight, Pulse } from '@phosphor-icons/react';
import type { SocialCallout } from '@shared/types';
import { CalloutsTab } from './CalloutsTab';

interface FeedSidebarProps {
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
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobileView?: boolean;
}

export function FeedSidebar({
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
  collapsed = false,
  onToggleCollapse,
  isMobileView = false,
}: FeedSidebarProps) {
  if (isMobileView) {
    return (
      <div className="flex flex-col flex-1 min-h-0">
        <div className="px-4 py-3 hairline-b bg-[#0B0E14] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
            <h1 className="text-[16px] font-bold tracking-tight text-[#F4F6FA]">
              Live Callouts
            </h1>
          </div>
          <span className="text-[11px] font-mono-num text-[#636E80]">
            {callouts.length} alerts
          </span>
        </div>

        <CalloutsTab
          callouts={callouts}
          loading={loading}
          followedTraders={followedTraders}
          isFollowing={isFollowing}
          onToggleFollow={onToggleFollow}
          onInspectTrader={onInspectTrader}
          onGuardedCopy={onGuardedCopy}
          onInspectAsset={onInspectAsset}
          onOpenPostModal={onOpenPostModal}
          onOpenBlink={onOpenBlink}
        />
      </div>
    );
  }

  if (collapsed) {
    return (
      <aside className="hidden xl:flex flex-col items-center shrink-0 h-full w-12 col-sidebar-feed py-3 gap-3 z-10 select-none">
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Open live callouts"
            title="Open Live Callouts"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-[#171D27] transition-colors cursor-pointer"
          >
            <CaretDoubleRight size={15} weight="bold" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand live callouts feed"
          title="Open Live Callouts"
          className="flex flex-col items-center gap-2.5 py-2 px-1 rounded-xl hover:bg-[#141923] transition-colors cursor-pointer"
        >
          <div className="relative w-8 h-8 rounded-xl status-pill-blue flex items-center justify-center">
            <Pulse size={15} weight="duotone" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#3B82F6]" />
          </div>

          {callouts.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono-num status-pill-blue">
              {callouts.length}
            </span>
          )}

          <span
            className="text-[11px] font-semibold tracking-wider uppercase text-[#636E80]"
            style={{ writingMode: 'vertical-rl' }}
          >
            Live Callouts
          </span>
        </button>
      </aside>
    );
  }

  return (
    <aside className="hidden xl:flex flex-col shrink-0 h-full w-[312px] col-sidebar-feed overflow-hidden z-10">
      <div className="h-11 hairline-b px-3.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
          <span className="text-[13px] font-semibold text-[#F4F6FA]">Live Callouts</span>
          <span className="text-[11px] font-mono-num text-[#636E80]">{callouts.length}</span>
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse live callouts"
            title="Collapse Live Callouts"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#636E80] hover:text-[#F4F6FA] hover:bg-[#171D27] transition-colors cursor-pointer"
          >
            <CaretDoubleLeft size={14} weight="bold" />
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
        <CalloutsTab
          callouts={callouts}
          loading={loading}
          followedTraders={followedTraders}
          isFollowing={isFollowing}
          onToggleFollow={onToggleFollow}
          onInspectTrader={onInspectTrader}
          onGuardedCopy={onGuardedCopy}
          onInspectAsset={onInspectAsset}
          onOpenPostModal={onOpenPostModal}
          onOpenBlink={onOpenBlink}
        />
      </div>
    </aside>
  );
}
