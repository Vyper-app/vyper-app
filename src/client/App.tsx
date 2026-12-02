import { useCallback, useEffect, useRef, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  DEFAULT_GUARDRAIL_SETTINGS,
  type AuditedSwap,
  type GuardrailSettings,
  type LiveTickerEvent,
  type ParityAssetDetail,
  type ParityAssetSummary,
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
  fetchTrendingCrypto,
  fetchWalletAudit,
  fetchWalletPortfolio,
} from './lib/api';
import { BlinkModal } from './components/BlinkModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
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
import { AuditView } from './views/AuditView';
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
  const [walletRefreshNonce, setWalletRefreshNonce] = useState(0);

  const [activeAddress, setActiveAddress] = useState(DEMO_WALLETS[0].address);
  const [activeLabel, setActiveLabel] = useState<string | null>(DEMO_WALLETS[0].label);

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
  const [settings, setSettings] = useState<GuardrailSettings>(DEFAULT_GUARDRAIL_SETTINGS);

  const [detail, setDetail] = useState<ParityAssetDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);

  const [portfolio, setPortfolio] = useState<WalletPortfolioResponse | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(true);

  const [audit, setAudit] = useState<WalletAuditResponse | null>(null);
  const [auditLoading, setAuditLoading] = useState(true);
  const [selectedSwap, setSelectedSwap] = useState<AuditedSwap | null>(null);

  const [callouts, setCallouts] = useState<SocialCallout[]>([]);
  const [ticker, setTicker] = useState<LiveTickerEvent[]>([]);
  const [calloutsLoading, setCalloutsLoading] = useState(true);

  const [blinkModalUrl, setBlinkModalUrl] = useState<string | null>(null);
  const [postModalOpen, setPostModalOpen] = useState(false);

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

    refreshCallouts();
    const timer = setInterval(refreshCallouts, 30000);
    return () => clearInterval(timer);
  }, [refreshCallouts]);

  useEffect(() => {
    let cancelled = false;
    setDetailLoading(true);
    fetchAssetDetail({
      idOrMint: selectedAssetId,
      mint: selectedMint,
      clipUsd,
      settings,
    })
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAssetId, selectedMint, clipUsd, settings]);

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
    setSelectedSwap(null);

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
        if (!cancelled) {
          setAudit(a);
          if (a.swaps.length > 0) setSelectedSwap(a.swaps[0]);
        }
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

  const openAssetTerminal = (assetId: string, mint: string) => {
    setSelectedAssetId(assetId);
    setSelectedMint(mint);
    setActiveView('terminal');
  };

  const handleSelectHolding = (holding: WalletHolding) => {
    openAssetTerminal(holding.rwaId ?? holding.mint, holding.mint);
  };

  const handleQuickSwapHolding = (holding: WalletHolding) => {
    setSelectedAssetId(holding.rwaId ?? holding.mint);
    setSelectedMint(holding.mint);
    setSwapDirection('sell');
    setClipUsd(Math.max(50, Math.min(25000, Math.round(holding.valueUsd || 500))));
    setRightCollapsed(false);
    setActiveView('terminal');
  };

  const handleGuardedCopy = (callout: SocialCallout) => {
    const targetMint = callout.betterIssuerMint ?? callout.mint;
    setSelectedAssetId(callout.assetId);
    setSelectedMint(targetMint);
    setSwapDirection(callout.direction);
    setClipUsd(Math.max(100, Math.min(10000, Math.round(callout.tradeSizeUsd || 500))));
    setRightCollapsed(false);
    setActiveView('terminal');
  };

  const handleInspectCallout = (callout: SocialCallout) => {
    openAssetTerminal(callout.assetId, callout.mint);
  };

  const handleTickerClick = (ev: LiveTickerEvent) => {
    openAssetTerminal(ev.assetId, ev.mint);
  };

  const handleTradeGuardedFromAudit = (mint: string) => {
    setSelectedAssetId(mint);
    setSelectedMint(mint);
    setSwapDirection('buy');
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
          {/* Column 2: Collapsible Live Social Callouts Drawer + Slim Reopen Rail (Desktop XL) */}
          {activeView !== 'feed' && (
            <FeedSidebar
              callouts={callouts}
              loading={calloutsLoading}
              onGuardedCopy={handleGuardedCopy}
              onInspectAsset={handleInspectCallout}
              onOpenPostModal={() => setPostModalOpen(true)}
              onOpenBlink={(url) => setBlinkModalUrl(url)}
              collapsed={!feedOpen}
              onToggleCollapse={() => setFeedOpen((v) => !v)}
            />
          )}

          {/* Column 3: Center Edge-to-Edge Scrollable Workstation */}
          <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-x-hidden overflow-y-auto bg-[#090B0E]">
            {activeView === 'explore' && (
              <ExploreView
                rwaMarkets={rwaMarkets}
                cryptoMarkets={cryptoMarkets}
                settings={settings}
                onSelectAsset={openAssetTerminal}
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
                selectedMint={selectedMint}
                onSelectHolding={handleSelectHolding}
                onQuickSwap={handleQuickSwapHolding}
                onOpenTerminal={() => setActiveView('terminal')}
                onOpenAudit={() => setActiveView('audit')}
              />
            )}

            {activeView === 'audit' && (
              <AuditView
                audit={audit}
                loading={auditLoading}
                selectedSwap={selectedSwap}
                onSelectSwap={setSelectedSwap}
                onTradeGuarded={handleTradeGuardedFromAudit}
              />
            )}

            {activeView === 'feed' && (
              <FeedSidebar
                isMobileView
                callouts={callouts}
                loading={calloutsLoading}
                onGuardedCopy={handleGuardedCopy}
                onInspectAsset={handleInspectCallout}
                onOpenPostModal={() => setPostModalOpen(true)}
                onOpenBlink={(url) => setBlinkModalUrl(url)}
              />
            )}

            <div className="h-20 lg:hidden shrink-0" aria-hidden="true" />
          </main>

          {/* Column 4: Contextual Guarded Swap Ticket (Desktop LG+, Terminal Only) */}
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
              settings={settings}
              onChangeClipUsd={setClipUsd}
              onChangeDirection={setSwapDirection}
              onSelectAsset={(assetId, mint) => {
                setSelectedAssetId(assetId);
                setSelectedMint(mint);
              }}
              onChangeSettings={setSettings}
              onOpenBlink={(url) => setBlinkModalUrl(url)}
              onSwapSuccess={() => setWalletRefreshNonce((n) => n + 1)}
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

      {/* Mobile / Tablet Terminal Action Bar + Slide-Up Swap Drawer */}
      {activeView === 'terminal' && (
        <MobileTradeDock
          rwaMarkets={rwaMarkets}
          cryptoMarkets={cryptoMarkets}
          detail={detail}
          selectedAssetId={selectedAssetId}
          selectedMint={selectedMint}
          clipUsd={clipUsd}
          direction={swapDirection}
          settings={settings}
          onChangeClipUsd={setClipUsd}
          onChangeDirection={setSwapDirection}
          onSelectAsset={(assetId, mint) => {
            setSelectedAssetId(assetId);
            setSelectedMint(mint);
          }}
          onChangeSettings={setSettings}
          onOpenBlink={(url) => setBlinkModalUrl(url)}
          onSwapSuccess={() => setWalletRefreshNonce((n) => n + 1)}
        />
      )}

      {/* Global Search / Wallet Inspector Palette */}
      <CommandPaletteModal
        open={commandPaletteOpen}
        rwaMarkets={rwaMarkets}
        cryptoMarkets={cryptoMarkets}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectAsset={openAssetTerminal}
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
