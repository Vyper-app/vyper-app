import { useCallback, useEffect, useRef, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  DEFAULT_GUARDRAIL_SETTINGS,
  type ChartTimeframe,
  type GuardrailSettings,
  type LiveTickerEvent,
  type OhlcvPoint,
  type ParityAssetDetail,
  type ParityAssetSummary,
  type PayCurrency,
  type SocialCallout,
  type WalletAuditResponse,
  type WalletHolding,
  type WalletPortfolioResponse,
} from '@shared/types';
import {
  DEMO_WALLETS,
  fetchAssetDetail,
  fetchCalloutsAndTicker,
  fetchParityMarkets,
  fetchPoolChart,
  fetchSolPrice,
  fetchTrendingCrypto,
  fetchWalletAudit,
  fetchWalletPortfolio,
} from './lib/api';
import { useFollowedTraders } from './lib/useFollowedTraders';
import { usePriceAlerts } from './lib/usePriceAlerts';
import { useSavings } from './lib/useSavings';
import { useWalletBalances } from './lib/useWalletBalances';
import { useWatchlist } from './lib/useWatchlist';
import { BlinkModal } from './components/BlinkModal';
import { CommandPaletteModal, type QuickTradeAction } from './components/CommandPaletteModal';
import { FeedSidebar } from './components/FeedSidebar';
import { FooterBar } from './components/FooterBar';
import { Header } from './components/Header';
import { LeftSidebar, type WorkspaceView } from './components/LeftSidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MobileTradeDock } from './components/MobileTradeDock';
import { PostCalloutModal } from './components/PostCalloutModal';
import { RightSidebar } from './components/RightSidebar';
import { WalletConnectModal } from './components/WalletConnectModal';
import { WalletProviderShell } from './components/WalletProviderShell';
import { ExploreView } from './views/ExploreView';
import { TerminalView } from './views/TerminalView';
import { WalletView } from './views/WalletView';

function VyperWorkspace() {
  const [activeView, setActiveView] = useState<WorkspaceView>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'explore' : 'terminal',
  );
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [feedOpen, setFeedOpen] = useState(true);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const { publicKey: connectedPublicKey, connected, wallet: connectedWallet } = useWallet();
  const prevConnectedAddrRef = useRef<string | null>(null);
  const lastFetchedAddrRef = useRef<string | null>(null);
  const manualWrapperOverrideRef = useRef(false);
  const [walletRefreshNonce, setWalletRefreshNonce] = useState(0);

  const [activeAddress, setActiveAddress] = useState(DEMO_WALLETS[0].address);
  const [activeLabel, setActiveLabel] = useState<string | null>(DEMO_WALLETS[0].label);

  const { watchedIds, isWatched, toggleWatch } = useWatchlist();
  const { followed, isFollowing, toggleFollow } = useFollowedTraders();

  useEffect(() => {
    const addr = connected && connectedPublicKey ? connectedPublicKey.toBase58() : null;
    if (addr && addr !== prevConnectedAddrRef.current) {
      setActiveAddress(addr);
      setActiveLabel(connectedWallet?.adapter.name ?? 'Connected');
    }
    prevConnectedAddrRef.current = addr;
  }, [connected, connectedPublicKey, connectedWallet]);

  const [rwaMarkets, setRwaMarkets] = useState<ParityAssetSummary[]>([]);
  const [cryptoMarkets, setCryptoMarkets] = useState<ParityAssetSummary[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState('nvidia');
  const [selectedMint, setSelectedMint] = useState(
    'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
  );
  const [clipUsd, setClipUsd] = useState(1000);
  const [swapDirection, setSwapDirection] = useState<'buy' | 'sell'>('buy');
  const [payCurrency, setPayCurrency] = useState<PayCurrency>('USDC');
  const [solPriceUsd, setSolPriceUsd] = useState(150);
  const [settings, setSettings] = useState<GuardrailSettings>(DEFAULT_GUARDRAIL_SETTINGS);

  const [detail, setDetail] = useState<ParityAssetDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [chartTimeframe, setChartTimeframe] = useState<ChartTimeframe>('1H');
  const chartTimeframeRef = useRef<ChartTimeframe>('1H');
  chartTimeframeRef.current = chartTimeframe;
  const [chartOhlcv, setChartOhlcv] = useState<OhlcvPoint[] | null>(null);
  const [chartLoading, setChartLoading] = useState(false);

  const [portfolio, setPortfolio] = useState<WalletPortfolioResponse | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(true);

  const [audit, setAudit] = useState<WalletAuditResponse | null>(null);
  const [auditLoading, setAuditLoading] = useState(true);

  const [callouts, setCallouts] = useState<SocialCallout[]>([]);
  const [ticker, setTicker] = useState<LiveTickerEvent[]>([]);
  const [calloutsLoading, setCalloutsLoading] = useState(true);

  const [blinkModalUrl, setBlinkModalUrl] = useState<string | null>(null);
  const [postModalOpen, setPostModalOpen] = useState(false);

  const connectedAddress = connected && connectedPublicKey ? connectedPublicKey.toBase58() : null;
  const connectedPortfolio =
    connectedAddress && portfolio?.address === connectedAddress ? portfolio : null;
  const walletBalances = useWalletBalances(selectedMint, connectedPortfolio);
  const {
    addAlert,
    removeAlert,
    getAlertsForAsset,
    triggeredToast,
    dismissToast,
  } = usePriceAlerts(rwaMarkets, detail);
  const { totalSavedUsd, recordSaving } = useSavings();

  const refreshCallouts = useCallback(async () => {
    setCalloutsLoading(true);
    try {
      const res = await fetchCalloutsAndTicker();
      setCallouts(res.callouts);
      setTicker(res.ticker);
    } catch {
      // Keep previous feed if transient error
    } finally {
      setCalloutsLoading(false);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    fetchParityMarkets(1000)
      .then((items) => setRwaMarkets(items))
      .catch(() => {});

    fetchTrendingCrypto(1000)
      .then((items) => setCryptoMarkets(items))
      .catch(() => {});

    fetchSolPrice()
      .then((price) => setSolPriceUsd(price))
      .catch(() => {});

    refreshCallouts();
    const timer = setInterval(() => {
      refreshCallouts();
      fetchSolPrice()
        .then((price) => setSolPriceUsd(price))
        .catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [refreshCallouts]);

  useEffect(() => {
    setChartOhlcv(null);
    setDetail((prev) =>
      prev && prev.asset.id !== selectedAssetId && prev.selectedMint !== selectedMint
        ? null
        : prev,
    );
  }, [selectedAssetId, selectedMint]);

  useEffect(() => {
    let cancelled = false;
    setDetailLoading(true);
    fetchAssetDetail({
      idOrMint: selectedAssetId,
      mint: selectedMint,
      clipUsd,
      settings,
      timeframe: chartTimeframeRef.current,
    })
      .then((res) => {
        if (!cancelled) {
          setDetail(res);
          if (
            !manualWrapperOverrideRef.current &&
            swapDirection === 'buy' &&
            res.asset.kind === 'rwa' &&
            res.asset.bestIssuer.mint !== selectedMint
          ) {
            setSelectedMint(res.asset.bestIssuer.mint);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAssetId, selectedMint, clipUsd, settings, swapDirection]);

  useEffect(() => {
    let cancelled = false;
    const isNewAddress = lastFetchedAddrRef.current !== activeAddress;
    lastFetchedAddrRef.current = activeAddress;
    if (isNewAddress) {
      setPortfolio(null);
      setAudit(null);
    }
    setPortfolioLoading(true);
    setAuditLoading(true);

    fetchWalletPortfolio(activeAddress)
      .then((p) => {
        if (!cancelled) setPortfolio(p);
      })
      .catch(() => {
        if (!cancelled) setPortfolio(null);
      })
      .finally(() => {
        if (!cancelled) setPortfolioLoading(false);
      });

    fetchWalletAudit(activeAddress)
      .then((a) => {
        if (!cancelled) setAudit(a);
      })
      .catch(() => {
        if (!cancelled) setAudit(null);
      })
      .finally(() => {
        if (!cancelled) setAuditLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeAddress, walletRefreshNonce]);

  const handleChangeTimeframe = useCallback(
    async (tf: ChartTimeframe) => {
      setChartTimeframe(tf);
      const poolAddr = detail?.selectedPool?.poolAddress;
      if (!poolAddr) return;
      setChartLoading(true);
      try {
        const series = await fetchPoolChart(poolAddr, tf, detail?.asset.referencePriceUsd);
        setChartOhlcv(series);
      } catch {
        // Keep current series on transient fetch error
      } finally {
        setChartLoading(false);
      }
    },
    [detail?.selectedPool?.poolAddress, detail?.asset.referencePriceUsd],
  );

  const openAssetTerminal = (assetId: string, mint: string, manualOverride = false) => {
    manualWrapperOverrideRef.current = manualOverride;
    setSelectedAssetId(assetId);
    setSelectedMint(mint);
    setActiveView('terminal');
  };

  const handleSelectHolding = (holding: WalletHolding) => {
    openAssetTerminal(holding.rwaId ?? holding.mint, holding.mint, true);
  };

  const handleQuickSwapHolding = (holding: WalletHolding) => {
    manualWrapperOverrideRef.current = true;
    setSelectedAssetId(holding.rwaId ?? holding.mint);
    setSelectedMint(holding.mint);
    setSwapDirection('sell');
    setClipUsd(Math.max(10, Math.min(25000, Math.round(holding.valueUsd || 500))));
    setRightCollapsed(false);
    setActiveView('terminal');
  };

  const handleGuardedCopy = (callout: SocialCallout) => {
    const targetMint = callout.betterIssuerMint ?? callout.mint;
    manualWrapperOverrideRef.current = false;
    setSelectedAssetId(callout.assetId);
    setSelectedMint(targetMint);
    setSwapDirection(callout.direction);
    setClipUsd(Math.max(50, Math.min(10000, Math.round(callout.tradeSizeUsd || 500))));
    setRightCollapsed(false);
    setActiveView('terminal');
  };

  const handleInspectCallout = (callout: SocialCallout) => {
    openAssetTerminal(callout.assetId, callout.betterIssuerMint ?? callout.mint, false);
  };

  const handleTickerClick = (ev: LiveTickerEvent) => {
    openAssetTerminal(ev.assetId, ev.mint, false);
  };

  const handleInspectTrader = (address: string, label: string) => {
    setActiveAddress(address);
    setActiveLabel(label);
    setActiveView('wallet');
  };

  const handleBuyDeal = (assetId: string, mint: string) => {
    manualWrapperOverrideRef.current = false;
    setSelectedAssetId(assetId);
    setSelectedMint(mint);
    setSwapDirection('buy');
    setRightCollapsed(false);
    setActiveView('terminal');
  };

  const handleQuickTradeCommand = (cmd: QuickTradeAction) => {
    manualWrapperOverrideRef.current = false;
    setSelectedAssetId(cmd.asset.id);
    setSelectedMint(cmd.asset.bestIssuer.mint);
    setSwapDirection(cmd.direction);
    setPayCurrency(cmd.payCurrency);
    setClipUsd(cmd.clipUsd);
    setRightCollapsed(false);
    setActiveView('terminal');
  };

  const handleToggleFeed = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setActiveView((prev) => (prev === 'feed' ? 'explore' : 'feed'));
    } else {
      if (activeView === 'feed') {
        setActiveView('terminal');
        setFeedOpen(true);
      } else {
        setFeedOpen((v) => !v);
      }
    }
  };

  const showDesktopFeedCol = feedOpen && activeView !== 'feed';

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#090B0E] text-[#F4F6FA]">
      {/* Column 1: Desktop Primary Navigation Sidebar */}
      <LeftSidebar
        activeView={activeView}
        onChangeView={setActiveView}
        collapsed={leftCollapsed}
        onToggleCollapse={() => setLeftCollapsed((v) => !v)}
        feedOpen={activeView === 'feed' || showDesktopFeedCol}
        onToggleFeed={handleToggleFeed}
        calloutCount={callouts.length}
      />

      {/* Right Workstation Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <Header
          ticker={ticker}
          activeAddress={activeAddress}
          activeLabel={activeLabel}
          portfolioUsd={portfolio?.totalValueUsd ?? null}
          onSelectAddress={(addr, lbl) => {
            setActiveAddress(addr);
            setActiveLabel(lbl);
          }}
          onSelectTickerAsset={handleTickerClick}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onGoExplore={() => setActiveView('explore')}
        />

        {/* Middle Multi-Column Workspace */}
        <div className="flex-1 flex overflow-hidden min-h-0 relative">
          {/* Column 2: Collapsible Live Social Callouts Drawer (Desktop XL) */}
          {activeView !== 'feed' && (
            <FeedSidebar
              callouts={callouts}
              loading={calloutsLoading}
              followedTraders={followed}
              isFollowing={isFollowing}
              onToggleFollow={toggleFollow}
              onInspectTrader={handleInspectTrader}
              onGuardedCopy={handleGuardedCopy}
              onInspectAsset={handleInspectCallout}
              onOpenPostModal={() => setPostModalOpen(true)}
              onOpenBlink={(url) => setBlinkModalUrl(url)}
              collapsed={!feedOpen}
              onToggleCollapse={() => setFeedOpen((v) => !v)}
            />
          )}

          {/* Column 3: Center Edge-to-Edge Scrollable View */}
          <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-x-hidden overflow-y-auto bg-[#090B0E]">
            {activeView === 'explore' && (
              <ExploreView
                rwaMarkets={rwaMarkets}
                cryptoMarkets={cryptoMarkets}
                settings={settings}
                watchedIds={watchedIds}
                isWatched={isWatched}
                onToggleWatch={toggleWatch}
                onSelectAsset={(assetId, mint) => openAssetTerminal(assetId, mint, false)}
                onBuyDeal={handleBuyDeal}
                onOpenSearch={() => setCommandPaletteOpen(true)}
              />
            )}

            {activeView === 'terminal' && (
              <TerminalView
                detail={detail}
                loading={detailLoading}
                rwaMarkets={rwaMarkets}
                selectedAssetId={selectedAssetId}
                selectedMint={selectedMint}
                direction={swapDirection}
                settings={settings}
                timeframe={chartTimeframe}
                chartOhlcv={chartOhlcv}
                chartLoading={chartLoading}
                isWatched={isWatched}
                onToggleWatch={toggleWatch}
                assetAlerts={getAlertsForAsset(selectedAssetId)}
                onAddAlert={addAlert}
                onRemoveAlert={removeAlert}
                onChangeTimeframe={(tf) => void handleChangeTimeframe(tf)}
                onSelectAsset={openAssetTerminal}
                onBackExplore={() => setActiveView('explore')}
              />
            )}

            {activeView === 'wallet' && (
              <WalletView
                activeAddress={activeAddress}
                activeLabel={activeLabel}
                portfolio={portfolio}
                loading={portfolioLoading}
                audit={audit}
                auditLoading={auditLoading}
                selectedMint={selectedMint}
                savedWithVyperUsd={totalSavedUsd}
                isFollowing={isFollowing(activeAddress)}
                onToggleFollow={() => toggleFollow(activeAddress)}
                onSelectHolding={handleSelectHolding}
                onQuickSwap={handleQuickSwapHolding}
                onSelectActivityMint={(mint) => openAssetTerminal(mint, mint, true)}
                onOpenTerminal={() => setActiveView('terminal')}
              />
            )}

            {activeView === 'feed' && (
              <FeedSidebar
                isMobileView
                callouts={callouts}
                loading={calloutsLoading}
                followedTraders={followed}
                isFollowing={isFollowing}
                onToggleFollow={toggleFollow}
                onInspectTrader={handleInspectTrader}
                onGuardedCopy={handleGuardedCopy}
                onInspectAsset={handleInspectCallout}
                onOpenPostModal={() => setPostModalOpen(true)}
                onOpenBlink={(url) => setBlinkModalUrl(url)}
              />
            )}

            <div className="h-20 lg:hidden shrink-0" aria-hidden="true" />
          </main>

          {/* Column 4: Contextual Buy/Sell Ticket (Desktop LG+, Trade Only) */}
          {activeView === 'terminal' && (
            <RightSidebar
              collapsed={rightCollapsed}
              onToggleCollapse={() => setRightCollapsed((v) => !v)}
              rwaMarkets={rwaMarkets}
              cryptoMarkets={cryptoMarkets}
              detail={detail}
              selectedAssetId={selectedAssetId}
              selectedMint={selectedMint}
              clipUsd={clipUsd}
              direction={swapDirection}
              payCurrency={payCurrency}
              solPriceUsd={solPriceUsd}
              walletBalances={walletBalances}
              settings={settings}
              onChangeClipUsd={setClipUsd}
              onChangeDirection={setSwapDirection}
              onChangePayCurrency={setPayCurrency}
              onSelectAsset={(assetId, mint) => {
                manualWrapperOverrideRef.current = false;
                setSelectedAssetId(assetId);
                setSelectedMint(mint);
              }}
              onChangeSettings={setSettings}
              onOpenBlink={(url) => setBlinkModalUrl(url)}
              onSwapSuccess={() => setWalletRefreshNonce((n) => n + 1)}
              onRecordSaving={recordSaving}
            />
          )}
        </div>

        {/* Bottom Status Bar (Desktop MD+) */}
        <FooterBar
          assetCount={rwaMarkets.length + cryptoMarkets.length}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        />
      </div>

      {/* Mobile Non-Terminal Fixed Bottom Dock */}
      <MobileBottomNav
        activeView={activeView}
        hidden={activeView === 'terminal' || commandPaletteOpen}
        onChangeView={setActiveView}
        onOpenSearch={() => setCommandPaletteOpen(true)}
      />

      {/* Mobile / Tablet Trade Action Bar + Slide-Up Drawer */}
      {activeView === 'terminal' && (
        <MobileTradeDock
          rwaMarkets={rwaMarkets}
          cryptoMarkets={cryptoMarkets}
          detail={detail}
          selectedAssetId={selectedAssetId}
          selectedMint={selectedMint}
          clipUsd={clipUsd}
          direction={swapDirection}
          payCurrency={payCurrency}
          solPriceUsd={solPriceUsd}
          walletBalances={walletBalances}
          settings={settings}
          onChangeClipUsd={setClipUsd}
          onChangeDirection={setSwapDirection}
          onChangePayCurrency={setPayCurrency}
          onSelectAsset={(assetId, mint) => {
            manualWrapperOverrideRef.current = false;
            setSelectedAssetId(assetId);
            setSelectedMint(mint);
          }}
          onChangeSettings={setSettings}
          onOpenBlink={(url) => setBlinkModalUrl(url)}
          onSwapSuccess={() => setWalletRefreshNonce((n) => n + 1)}
          onRecordSaving={recordSaving}
        />
      )}

      {/* Price Alert Toast Banner */}
      {triggeredToast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-10 right-4 z-50 max-w-xs rounded-2xl shade-modal px-4 py-3 border border-[#3B82F6]/35 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-[12px] font-bold text-[#F4F6FA]">
              {triggeredToast.symbol} Alert
            </div>
            <div className="text-[11px] text-[#98A2B3] truncate">{triggeredToast.message}</div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                openAssetTerminal(triggeredToast.assetId, triggeredToast.mint, false);
                dismissToast();
              }}
              className="h-7 px-2.5 rounded-lg shade-btn-blue text-white text-[11px] font-semibold cursor-pointer"
            >
              Trade
            </button>
            <button
              type="button"
              aria-label="Dismiss alert"
              onClick={dismissToast}
              className="text-[#636E80] hover:text-[#F4F6FA] text-[12px] px-1 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Global Search / Wallet Inspector Palette */}
      <CommandPaletteModal
        open={commandPaletteOpen}
        rwaMarkets={rwaMarkets}
        cryptoMarkets={cryptoMarkets}
        solPriceUsd={solPriceUsd}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectAsset={(assetId, mint) => openAssetTerminal(assetId, mint, false)}
        onQuickTradeCommand={handleQuickTradeCommand}
        onSelectWallet={(addr) => {
          setActiveAddress(addr);
          setActiveLabel('Custom Wallet');
          setActiveView('wallet');
        }}
      />

      <BlinkModal
        open={blinkModalUrl !== null}
        actionPath={blinkModalUrl ?? ''}
        onClose={() => setBlinkModalUrl(null)}
      />

      <PostCalloutModal
        open={postModalOpen}
        assets={[...rwaMarkets, ...cryptoMarkets]}
        defaultMint={selectedMint}
        onClose={() => setPostModalOpen(false)}
        onPublished={refreshCallouts}
      />

      <WalletConnectModal
        onInspectConnected={(addr, label) => {
          setActiveAddress(addr);
          setActiveLabel(label);
          setActiveView('wallet');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <WalletProviderShell>
      <VyperWorkspace />
    </WalletProviderShell>
  );
}
