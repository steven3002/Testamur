import { ConnectButton } from "@rainbow-me/rainbowkit";
import { qorechainTestnet } from "@qorechain/evm";
import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useAccount } from "wagmi";

const LINKS = [
  { to: "/", label: "Check a transcript" },
  { to: "/issue", label: "Issue" },
  { to: "/inbox", label: "Inbox" },
  { to: "/card", label: "Publish card" },
  { to: "/accredit", label: "Accredit" },
  { to: "/revoke", label: "Revoke" },
];

export function Layout({ children }: { children: ReactNode }) {
  const { chainId, isConnected } = useAccount();
  const wrongNetwork = isConnected && chainId !== qorechainTestnet.id;
  return (
    <div className="shell">
      <header className="header">
        <div className="brand">
          <strong>Testamur</strong>
          <span>Sealed transcripts on QoreChain testnet</span>
        </div>
        <ConnectButton showBalance={false} chainStatus="icon" />
      </header>
      <nav className="nav">
        {LINKS.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.to === "/"}>
            {link.label}
          </NavLink>
        ))}
      </nav>
      {wrongNetwork && (
        <p className="notice notice-warn">
          Testamur runs on the QoreChain testnet only. Switch your wallet to the testnet (EVM chain 9800,
          qorechain-diana) and reload.
        </p>
      )}
      <main className="main">{children}</main>
      <footer className="footer">Testnet only. Demo transcripts are synthetic and labelled as demo data.</footer>
    </div>
  );
}
