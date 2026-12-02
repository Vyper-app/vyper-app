import {
  CaretDoubleLeft,
  CaretDoubleRight,
  ChartLineUp,
  Compass,
  Pulse,
  ShieldCheck,
  Wallet,
} from '@phosphor-icons/react';
import { VyperLogo } from './BrandMarks';

export type WorkspaceView = 'explore' | 'terminal' | 'wallet' | 'audit' | 'feed';

interface LeftSidebarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  feedOpen: boolean;
  onToggleFeed: () => void;
  calloutCount: number;
}

const NAV_ITEMS: Array<{
  id: Exclude<WorkspaceView, 'feed'>;
  label: string;
  icon: typeof Compass;
}> = [
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'terminal', label: 'Parity Terminal', icon: ChartLineUp },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'audit', label: 'Execution Audit', icon: ShieldCheck },
];

export function LeftSidebar({
  activeView,
  onChangeView,
  collapsed,
  onToggleCollapse,
  feedOpen,
  onToggleFeed,
  calloutCount,
}: LeftSidebarProps) {
  return (
    <aside
      className={`hidden md:flex flex-col shrink-0 h-full col-sidebar-left select-none transition-all duration-200 z-20 ${
        collapsed ? 'w-[68px]' : 'w-[220px]'
      }`}
    >
      {/* Top Brand Header */}
      <div
        className={`h-14 hairline-b flex items-center shrink-0 px-3 ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        <button
          type="button"
          onClick={() => onChangeView('explore')}
          className="flex items-center gap-2.5 cursor-pointer min-w-0"
          title="Vyper Workspace"
        >
          <VyperLogo size={26} />
          {!collapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[15px] font-bold tracking-tight text-[#F4F6FA]">Vyper</span>
              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider status-pill-blue">
                PARITY
              </span>
            </div>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#636E80] hover:text-[#F4F6FA] hover:bg-[#171D27] transition-colors cursor-pointer"
          >
            <CaretDoubleLeft size={14} weight="bold" />
          </button>
        )}
      </div>

      {collapsed && (
        <div className="px-3 pb-2 flex justify-center">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="w-9 h-7 rounded-lg flex items-center justify-center text-[#636E80] hover:text-[#F4F6FA] hover:bg-[#171D27] transition-colors cursor-pointer"
          >
            <CaretDoubleRight size={14} weight="bold" />
          </button>
        </div>
      )}

      {/* Primary Navigation */}
      <nav className="flex-1 px-2.5 py-2 space-y-1 overflow-y-auto no-scrollbar">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              title={collapsed ? item.label : undefined}
              className={`w-full h-10 rounded-xl flex items-center transition-colors cursor-pointer ${
                collapsed ? 'justify-center px-0' : 'px-3 gap-2.5'
              } ${
                active
                  ? 'shade-row-active text-[#F4F6FA]'
                  : 'text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-[#141923]'
              }`}
            >
              <Icon
                size={18}
                weight={active ? 'fill' : 'duotone'}
                className={active ? 'text-[#3B82F6] shrink-0' : 'text-[#98A2B3] shrink-0'}
              />
              {!collapsed && (
                <span className="text-[13px] font-medium truncate">{item.label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Feed Dock Toggle (Desktop XL Live Tape Drawer) */}
      <div className="p-2.5 hairline-t shrink-0">
        <button
          type="button"
          onClick={onToggleFeed}
          title={collapsed ? 'Live Callouts' : undefined}
          className={`w-full h-10 rounded-xl flex items-center transition-colors cursor-pointer ${
            collapsed ? 'justify-center px-0' : 'justify-between px-3'
          } ${
            feedOpen
              ? 'shade-elevated text-[#F4F6FA]'
              : 'shade-row text-[#98A2B3] hover:text-[#F4F6FA]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#3B82F6] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#3B82F6]" />
            </span>
            {!collapsed && (
              <span className="text-[12px] font-medium truncate">Live Callouts</span>
            )}
          </div>
          {!collapsed && (
            <div className="flex items-center gap-1.5 shrink-0">
              {calloutCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono-num status-pill-blue">
                  {calloutCount}
                </span>
              )}
              <Pulse
                size={14}
                weight="duotone"
                className={feedOpen ? 'text-[#3B82F6]' : 'text-[#636E80]'}
              />
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
