import { ChartLineUp, Compass, MagnifyingGlass, Wallet } from '@phosphor-icons/react';
import { VyperLogo } from './BrandMarks';
import type { WorkspaceView } from './LeftSidebar';

interface MobileBottomNavProps {
  activeView: WorkspaceView;
  hidden: boolean;
  onChangeView: (view: WorkspaceView) => void;
  onOpenSearch: () => void;
}

export function MobileBottomNav({
  activeView,
  hidden,
  onChangeView,
  onOpenSearch,
}: MobileBottomNavProps) {
  if (hidden) return null;

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 dock-mobile-nav flex items-center justify-around px-2 pb-[env(safe-area-inset-bottom)]"
    >
      <button
        type="button"
        aria-label="Live Callouts Feed"
        onClick={() => onChangeView('feed')}
        className={`relative w-12 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
          activeView === 'feed' ? 'bg-[#3B82F6]/14' : 'hover:bg-[#171D27]'
        }`}
      >
        <VyperLogo size={23} />
        {activeView === 'feed' && (
          <span className="absolute bottom-1 w-4 h-0.5 rounded-full bg-[#3B82F6]" />
        )}
      </button>

      <button
        type="button"
        aria-label="Explore Markets"
        onClick={() => onChangeView('explore')}
        className={`relative w-12 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
          activeView === 'explore' ? 'text-[#3B82F6] bg-[#3B82F6]/14' : 'text-[#98A2B3]'
        }`}
      >
        <Compass size={22} weight={activeView === 'explore' ? 'fill' : 'duotone'} />
        {activeView === 'explore' && (
          <span className="absolute bottom-1 w-4 h-0.5 rounded-full bg-[#3B82F6]" />
        )}
      </button>

      <button
        type="button"
        aria-label="Trade"
        onClick={() => onChangeView('terminal')}
        className={`relative w-12 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
          activeView === 'terminal' ? 'text-[#3B82F6] bg-[#3B82F6]/14' : 'text-[#98A2B3]'
        }`}
      >
        <ChartLineUp size={22} weight={activeView === 'terminal' ? 'fill' : 'duotone'} />
        {activeView === 'terminal' && (
          <span className="absolute bottom-1 w-4 h-0.5 rounded-full bg-[#3B82F6]" />
        )}
      </button>

      <button
        type="button"
        aria-label="Wallet Portfolio"
        onClick={() => onChangeView('wallet')}
        className={`relative w-12 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
          activeView === 'wallet' ? 'text-[#3B82F6] bg-[#3B82F6]/14' : 'text-[#98A2B3]'
        }`}
      >
        <Wallet size={22} weight={activeView === 'wallet' ? 'fill' : 'duotone'} />
        {activeView === 'wallet' && (
          <span className="absolute bottom-1 w-4 h-0.5 rounded-full bg-[#3B82F6]" />
        )}
      </button>

      <button
        type="button"
        aria-label="Search Markets"
        onClick={onOpenSearch}
        className="w-12 h-11 rounded-xl flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-[#171D27] transition-colors cursor-pointer"
      >
        <MagnifyingGlass size={22} weight="bold" />
      </button>
    </nav>
  );
}
