import { MagnifyingGlass } from '@phosphor-icons/react';

interface FooterBarProps {
  assetCount: number;
  onOpenCommandPalette: () => void;
}

export function FooterBar({ assetCount, onOpenCommandPalette }: FooterBarProps) {
  return (
    <footer className="hidden md:flex items-center justify-between h-7 px-4 shrink-0 col-footer text-[11px] text-[#98A2B3] select-none z-10">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
          <span className="font-medium text-[#D0D7E2]">Solana</span>
        </div>

        {assetCount > 0 && (
          <>
            <span className="text-[#636E80]">·</span>
            <span className="font-mono-num text-[#636E80]">{assetCount} markets</span>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenCommandPalette}
        className="flex items-center gap-1.5 px-2 py-0.5 rounded-md hover:bg-[#171D27] text-[#98A2B3] hover:text-[#F4F6FA] transition-colors cursor-pointer shrink-0"
      >
        <MagnifyingGlass size={11} weight="bold" />
        <span>Quick Find</span>
        <span className="px-1 py-0.2 rounded bg-[#161C26] text-[10px] font-mono-num text-[#D0D7E2]">
          ⌘K
        </span>
      </button>
    </footer>
  );
}
