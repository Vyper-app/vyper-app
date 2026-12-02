import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { WalletError } from '@solana/wallet-adapter-base';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare';

interface WalletUiContextValue {
  connectModalOpen: boolean;
  openConnectModal: () => void;
  closeConnectModal: () => void;
  walletError: string | null;
  clearWalletError: () => void;
}

const WalletUiContext = createContext<WalletUiContextValue>({
  connectModalOpen: false,
  openConnectModal: () => {},
  closeConnectModal: () => {},
  walletError: null,
  clearWalletError: () => {},
});

export function useWalletUi(): WalletUiContextValue {
  return useContext(WalletUiContext);
}

function formatWalletError(error: WalletError): string {
  const raw = error.message || error.name || 'Wallet connection error';
  if (raw.includes('WalletNotSelectedError')) return 'Select a Solana wallet to continue';
  if (raw.includes('WalletNotReadyError')) return 'Wallet extension is not installed or ready';
  if (raw.includes('User rejected') || raw.includes('rejected')) return 'Connection rejected in wallet';
  return raw;
}

export function WalletProviderShell({ children }: { children: ReactNode }) {
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const rpcEndpoint = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/api/rpc`;
    }
    return 'https://api.mainnet-beta.solana.com';
  }, []);

  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    []
  );

  const handleWalletError = useCallback((error: WalletError) => {
    // Ignore silent background errors unless modal or action is active
    const msg = formatWalletError(error);
    setWalletError(msg);
  }, []);

  const openConnectModal = useCallback(() => {
    setWalletError(null);
    setConnectModalOpen(true);
  }, []);

  const closeConnectModal = useCallback(() => {
    setConnectModalOpen(false);
  }, []);

  const clearWalletError = useCallback(() => {
    setWalletError(null);
  }, []);

  const uiValue = useMemo<WalletUiContextValue>(
    () => ({
      connectModalOpen,
      openConnectModal,
      closeConnectModal,
      walletError,
      clearWalletError,
    }),
    [connectModalOpen, openConnectModal, closeConnectModal, walletError, clearWalletError]
  );

  return (
    <ConnectionProvider endpoint={rpcEndpoint}>
      <WalletProvider wallets={wallets} autoConnect={true} onError={handleWalletError}>
        <WalletUiContext.Provider value={uiValue}>{children}</WalletUiContext.Provider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
