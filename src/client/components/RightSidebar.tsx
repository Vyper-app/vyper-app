import { CaretDoubleLeft, CaretDoubleRight, Lightning } from '@phosphor-icons/react';
import type {
  GuardrailSettings,
  ParityAssetDetail,
  ParityAssetSummary,
  PayCurrency,
} from '@shared/types';
import type { WalletBalancesState } from '../lib/useWalletBalances';
import { SwapTab } from './SwapTab';

interface RightSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  rwaMarkets: ParityAssetSummary[];
  cryptoMarkets: ParityAssetSummary[];
  detail: ParityAssetDetail | null;
  selectedAssetId: string;
  selectedMint: string;
  clipUsd: number;
  direction: 'buy' | 'sell';
  payCurrency: PayCurrency;
  solPriceUsd: number;
  walletBalances: WalletBalancesState;
  settings: GuardrailSettings;
  onChangeClipUsd: (usd: number) => void;
  onChangeDirection: (dir: 'buy' | 'sell') => void;
  onChangePayCurrency: (currency: PayCurrency) => void;
  onSelectAsset: (assetId: string, mint: string) => void;
  onChangeSettings: (next: GuardrailSettings) => void;
  onOpenBlink: (actionPath: string) => void;
  onSwapSuccess?: () => void;
  onRecordSaving?: (entry: { txSig: string; symbol: string; savedUsd: number }) => void;
}

export function RightSidebar({
  collapsed,
  onToggleCollapse,
  rwaMarkets,
  cryptoMarkets,
  detail,
  selectedAssetId,
  selectedMint,
  clipUsd,
  direction,
  payCurrency,
  solPriceUsd,
  walletBalances,
  settings,
  onChangeClipUsd,
  onChangeDirection,
  onChangePayCurrency,
  onSelectAsset,
  onChangeSettings,
  onOpenBlink,
  onSwapSuccess,
  onRecordSaving,
}: RightSidebarProps) {
  if (collapsed) {
    return (
      <aside className="hidden lg:flex flex-col items-center shrink-0 h-full w-12 col-sidebar-right py-3 gap-3 z-20">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand swap ticket"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] hover:bg-[#171D27] transition-colors cursor-pointer"
        >
          <CaretDoubleLeft size={15} weight="bold" />
        </button>
        <div className="w-8 h-8 rounded-xl status-pill-blue flex items-center justify-center">
          <Lightning size={15} weight="duotone" />
        </div>
        <span
          className="text-[11px] font-semibold tracking-wider uppercase text-[#636E80]"
          style={{ writingMode: 'vertical-rl' }}
        >
          Trade
        </span>
      </aside>
    );
  }

  return (
    <aside className="hidden lg:flex flex-col shrink-0 h-full w-[356px] col-sidebar-right overflow-hidden z-20">
      <div className="h-11 hairline-b px-4 flex items-center justify-between shrink-0">
        <span className="text-[13px] font-semibold text-[#F4F6FA]">Trade</span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse swap ticket"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#636E80] hover:text-[#F4F6FA] hover:bg-[#171D27] transition-colors cursor-pointer"
        >
          <CaretDoubleRight size={14} weight="bold" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pb-4 no-scrollbar">
        <SwapTab
          rwaMarkets={rwaMarkets}
          cryptoMarkets={cryptoMarkets}
          detail={detail}
          selectedAssetId={selectedAssetId}
          selectedMint={selectedMint}
          clipUsd={clipUsd}
          direction={direction}
          payCurrency={payCurrency}
          solPriceUsd={solPriceUsd}
          walletBalances={walletBalances}
          settings={settings}
          onChangeClipUsd={onChangeClipUsd}
          onChangeDirection={onChangeDirection}
          onChangePayCurrency={onChangePayCurrency}
          onSelectAsset={onSelectAsset}
          onChangeSettings={onChangeSettings}
          onOpenBlink={onOpenBlink}
          onSwapSuccess={onSwapSuccess}
          onRecordSaving={onRecordSaving}
        />
      </div>
    </aside>
  );
}
