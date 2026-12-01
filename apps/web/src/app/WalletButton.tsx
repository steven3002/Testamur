import { ConnectButton } from "@rainbow-me/rainbowkit";
import { AlertTriangle, ChevronDown, Wallet } from "lucide-react";

/**
 * RainbowKit's own Connect button, drawn through its documented custom renderer so it fits the page.
 * The library still owns the connect, account and network dialogs.
 */
export function WalletButton({ full = false }: { full?: boolean }) {
  return (
    <ConnectButton.Custom>
      {({ account, chain, openAccountModal, openChainModal, openConnectModal, authenticationStatus, mounted }) => {
        const ready = mounted && authenticationStatus !== "loading";
        const connected = ready && !!account && !!chain && (!authenticationStatus || authenticationStatus === "authenticated");
        const width = full ? "w-full" : "";
        if (!ready) return <span aria-hidden="true" className={`btn btn-sm invisible ${width}`}>Connect QoreX</span>;
        if (!connected) {
          return (
            <button type="button" onClick={openConnectModal} className={`btn btn-sm btn-primary whitespace-nowrap px-3 min-[400px]:px-4 ${width}`}>
              <Wallet className="hidden h-4 w-4 min-[400px]:block" aria-hidden="true" />
              Connect QoreX
            </button>
          );
        }
        if (chain.unsupported) {
          return (
            <button type="button" onClick={openChainModal} className={`btn btn-sm border-warn bg-warn-tint text-warn ${width}`}>
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Wrong network
            </button>
          );
        }
        return (
          <button type="button" onClick={openAccountModal} className={`btn btn-sm btn-quiet ${width}`} aria-label={`Account ${account.displayName}`}>
            <span className="h-2 w-2 rounded-full bg-genuine" aria-hidden="true" />
            <span className="font-mono text-sm">{account.displayName}</span>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}
