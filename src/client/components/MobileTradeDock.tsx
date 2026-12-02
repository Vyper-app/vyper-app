import { useState } from 'react';
import { CaretDown, Lightning, X } from '@phosphor-icons/react';
import type {
  GuardrailSettings,
  ParityAssetDetail,
  ParityAssetSummary,
} from '@shared/types';
import { fmtBps, fmtPrice, isSpreadHealthy } from '../lib/format';
import { TokenAvatar } from './BrandMarks';
import { SwapTab } from './SwapTab';

interface MobileTradeDockProps {
  rwaMarkets: ParityAssetSummary[];
  cryptoMarkets: ParityAssetSummary[];
  detail: ParityAssetDetail | null;
  selectedAssetId: string;
  selectedMint: string;
  clipUsd: number;
  direction: 'buy' | 'sell';
  settings: GuardrailSettings;
  onChangeClipUsd: (usd: number) => void;
  onChangeDirection: (dir: 'buy' | 'sell') => void;
  onSelectAsset: (assetId: string, mint: string) => void;
  onChangeSettings: (next: GuardrailSettings) => void;
  onOpenBlink: (actionPath: string) => void;
  onSwapSuccess?: () => void;
}

export function MobileTradeDock({
  rwaMarkets,
  cryptoMarkets,
  detail,
  selectedAssetId,
  selectedMint,
  clipUsd,
  direction,
  settings,
  onChangeClipUsd,
  onChangeDirection,
  onSelectAsset,
  onChangeSettings,
  onOpenBlink,
  onSwapSuccess,
}: MobileTradeDockProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const selectedSummary =
    rwaMarkets.find((m) => m.id === selectedAssetId) ??
    cryptoMarkets.find((m) => m.id === selectedAssetId);

  const displaySymbol = detail?.asset.displaySymbol ?? selectedSummary?.displaySymbol ?? 'Token';
  const logoUrl = detail?.asset.logoUrl ?? selectedSummary?.logoUrl ?? null;
  const spotPrice =
    detail?.selectedPool?.priceUsd ??
    detail?.asset.bestIssuer.priceUsd ??
    selectedSummary?.bestIssuer.priceUsd ??
    0;
  const spreadBps = detail?.asset.spreadBps ?? selectedSummary?.spreadBps ?? 0;
  const isRwa = (detail?.asset.kind ?? selectedSummary?.kind) === 'rwa';
  const healthy =
    (!detail || detail.guardrail.status === 'PASS') &&
    (!isRwa || isSpreadHealthy(spreadBps, settings.maxSpreadBps, direction));

  const blinkPath = `/api/actions/guarded-swap?mint=${encodeURIComponent(
    selectedMint,
  )}&amountUsd=${clipUsd}&maxSpreadBps=${settings.maxSpreadBps}&direction=${direction}`;

  const openWithDirection = (dir: 'buy' | 'sell') => {
    onChangeDirection(dir);
    setDrawerOpen(true);
  };

  return (
    <>
      {/* Fixed Bottom Action Dock (< lg) */}
      {!drawerOpen && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 md:left-auto md:right-4 md:bottom-4 md:w-[360px] z-40 dock-mobile-nav md:rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 pb-[calc(0.625rem+env(safe-area-inset-bottom))] md:pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <TokenAvatar src={logoUrl} symbol={displaySymbol} size={28} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-bold text-[#F4F6FA] truncate">
                  {displaySymbol}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num shrink-0 ${
                    healthy ? 'status-pill-pass' : 'status-pill-danger'
                  }`}
                >
                  {isRwa ? fmtBps(spreadBps) : 'Safe'}
                </span>
              </div>
              <div className="text-[11px] font-mono-num text-[#98A2B3]">
                {spotPrice > 0 ? fmtPrice(spotPrice) : 'Loading'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openWithDirection('buy')}
              className="h-9 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#050B07] text-[12px] font-bold transition-colors cursor-pointer"
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => openWithDirection('sell')}
              className="h-9 px-4 rounded-xl bg-[#EF4444]/18 hover:bg-[#EF4444]/26 text-[#F87171] text-[12px] font-bold transition-colors cursor-pointer"
            >
              Sell
            </button>
            <button
              type="button"
              aria-label="Open Guarded Blink"
              onClick={() => onOpenBlink(blinkPath)}
              className="w-9 h-9 rounded-xl shade-pill flex items-center justify-center text-[#3B82F6] hover:bg-[#1E2533] cursor-pointer"
            >
              <Lightning size={15} weight="duotone" />
            </button>
          </div>
        </div>
      )}

      {/* Slide-up Guarded Swap Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end justify-center md:justify-end md:p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full md:w-[390px] max-h-[88dvh] rounded-t-3xl md:rounded-3xl shade-modal flex flex-col overflow-hidden">
            <div className="h-12 hairline-b px-4 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-2 text-[13px] font-semibold text-[#F4F6FA] cursor-pointer"
              >
                <CaretDown size={15} className="text-[#98A2B3]" />
                <span>Guarded Swap</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] status-pill-blue">
                  PARITY
                </span>
              </button>
              <button
                type="button"
                aria-label="Close swap drawer"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-xl shade-pill flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pb-6 no-scrollbar">
              <SwapTab
                rwaMarkets={rwaMarkets}
                cryptoMarkets={cryptoMarkets}
                detail={detail}
                selectedAssetId={selectedAssetId}
                selectedMint={selectedMint}
                clipUsd={clipUsd}
                direction={direction}
                settings={settings}
                onChangeClipUsd={onChangeClipUsd}
                onChangeDirection={onChangeDirection}
                onSelectAsset={onSelectAsset}
                onChangeSettings={onChangeSettings}
                onOpenBlink={onOpenBlink}
                onOpenMobileParity={() => setDrawerOpen(false)}
                mobileButtonLabel="View Parity Chart"
                onSwapSuccess={onSwapSuccess}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
