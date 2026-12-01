import { qorechainTestnet } from "@qorechain/evm";
import { AlertTriangle, ChevronDown, Menu, WifiOff, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAccount } from "wagmi";

import { Logo } from "../ui/Logo.js";
import { PAGE_NOTICE_TEXT, pickPageNotice } from "../ui/pageNotice.js";
import { TestnetChip } from "../ui/TestnetChip.js";
import { PUBLIC_LINKS, WORKSPACES, WORKSPACE_PATHS } from "./nav.js";
import { WalletButton } from "./WalletButton.js";

const REPOSITORY = "https://github.com/steven3002/Testamur";
const EXPLORER = "https://explore.qore.network";

const pill = (active: boolean) =>
  `inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold no-underline transition-colors duration-100 ${
    active ? "bg-ink text-on-ink" : "text-ink hover:bg-mist"
  }`;

/** True while the device reports a connection. The browser's own flag is only a hint, so this never gates a check. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

/** Scrolls to a #section after a navigation, because the router leaves the page where it was. */
function useHashScroll() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [pathname, hash]);
}

function WorkspacesMenu() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const active = WORKSPACE_PATHS.includes(pathname);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)} className={pill(active)}>
        Workspaces
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="absolute left-1/2 top-full z-50 mt-3 w-72 -translate-x-1/2 rounded-3xl border border-line bg-sheet p-3 shadow-float">
          {WORKSPACES.map((group) => (
            <div key={group.name} className="p-2">
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">{group.name}</p>
              <ul className="m-0 list-none p-0">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink to={item.to} className={({ isActive }) => `block rounded-xl px-3 py-2.5 text-sm font-semibold no-underline ${isActive ? "bg-lavender text-violet-dark" : "text-ink hover:bg-mist"}`}>
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PhoneMenu({ onNavigate }: { onNavigate: () => void }) {
  const link = ({ isActive }: { isActive: boolean }) =>
    `block rounded-xl px-3 py-3 text-base font-semibold no-underline ${isActive ? "bg-lavender text-violet-dark" : "text-ink hover:bg-mist"}`;
  return (
    <nav aria-label="Menu" className="mt-3 rounded-3xl border border-line bg-sheet p-3 shadow-float">
      <ul className="m-0 list-none p-0">
        {PUBLIC_LINKS.map((item) => (
          <li key={item.to}>
            {item.to.includes("#") ? (
              <Link to={item.to} onClick={onNavigate} className="block rounded-xl px-3 py-3 text-base font-semibold text-ink no-underline hover:bg-mist">
                {item.label}
              </Link>
            ) : (
              <NavLink to={item.to} end onClick={onNavigate} className={link}>
                {item.label}
              </NavLink>
            )}
          </li>
        ))}
      </ul>
      {WORKSPACES.map((group) => (
        <div key={group.name} className="mt-2 border-t border-line pt-2">
          <p className="px-3 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-muted">{group.name}</p>
          <ul className="m-0 list-none p-0">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} onClick={onNavigate} className={link}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Header() {
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const menuId = useId();
  useEffect(() => setMenu(false), [pathname]);

  return (
    <header className="sticky top-0 z-40 bg-paper/95 pb-2 pt-3 backdrop-blur">
      <div className="frame">
        <div className="flex items-center justify-between gap-3 rounded-full border border-line bg-sheet py-2 pl-4 pr-2 shadow-float sm:pl-5">
          <Link to="/" aria-label="Testamur, home" className="no-underline">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 rounded-full bg-paper p-1 lg:flex">
            {PUBLIC_LINKS.map((item) =>
              item.to.includes("#") ? (
                <Link key={item.to} to={item.to} className={pill(false)}>
                  {item.label}
                </Link>
              ) : (
                <NavLink key={item.to} to={item.to} end className={({ isActive }) => pill(isActive)}>
                  {item.label}
                </NavLink>
              ),
            )}
            <WorkspacesMenu />
          </nav>
          <div className="flex items-center gap-2">
            <TestnetChip className="hidden sm:inline-flex" />
            <WalletButton />
            <button
              type="button"
              aria-expanded={menu}
              aria-controls={menuId}
              aria-label={menu ? "Close menu" : "Open menu"}
              onClick={() => setMenu(!menu)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-control bg-sheet text-ink lg:hidden"
            >
              {menu ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
        <div className="mt-2 flex justify-center sm:hidden">
          <TestnetChip />
        </div>
        {menu && (
          <div id={menuId} className="lg:hidden">
            <PhoneMenu onNavigate={() => setMenu(false)} />
          </div>
        )}
      </div>
    </header>
  );
}

/** One notice at a time, most important first. */
function PageNotice({ kind }: { kind: "offline" | "wrong-network" }) {
  const Icon = kind === "offline" ? WifiOff : AlertTriangle;
  return (
    <div className="frame pt-2">
      <p role="status" className="page-notice border-warn bg-warn-tint text-warn">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-bold">{kind === "offline" ? "Offline. " : "Wrong network. "}</strong>
          {PAGE_NOTICE_TEXT[kind]}
        </span>
      </p>
    </div>
  );
}

function Footer() {
  return (
    <footer className="on-ink mt-16 bg-ink text-on-ink">
      <div className="frame grid gap-8 py-10 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo onInk />
          <p className="max-w-sm text-sm text-on-ink-muted">
            Testnet only. Demo transcripts are synthetic and labelled as demo data.
          </p>
          <TestnetChip />
        </div>
        <nav aria-label="Footer" className="text-sm">
          <p className="mb-2 font-semibold">Use it</p>
          <ul className="m-0 list-none space-y-1.5 p-0">
            <li><Link to="/" className="text-on-ink-muted decoration-on-ink-muted/40 hover:text-on-ink">Check a transcript</Link></li>
            <li><Link to="/#how-it-works" className="text-on-ink-muted decoration-on-ink-muted/40 hover:text-on-ink">How it works</Link></li>
            <li><Link to="/inbox" className="text-on-ink-muted decoration-on-ink-muted/40 hover:text-on-ink">Inbox</Link></li>
          </ul>
        </nav>
        <div className="text-sm">
          <p className="mb-2 font-semibold">Proof</p>
          <ul className="m-0 list-none space-y-1.5 p-0">
            <li><a href={REPOSITORY} target="_blank" rel="noreferrer" className="text-on-ink-muted decoration-on-ink-muted/40 hover:text-on-ink">Source on GitHub (MIT)</a></li>
            <li><a href={EXPLORER} target="_blank" rel="noreferrer" className="text-on-ink-muted decoration-on-ink-muted/40 hover:text-on-ink">QoreChain explorer</a></li>
            <li><a href={`${REPOSITORY}#design-and-credits`} target="_blank" rel="noreferrer" className="text-on-ink-muted decoration-on-ink-muted/40 hover:text-on-ink">Design and credits</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { chainId, isConnected } = useAccount();
  const online = useOnline();
  useHashScroll();
  const notice = pickPageNotice({ offline: !online, wrongNetwork: isConnected && chainId !== qorechainTestnet.id });
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <Header />
      {notice && <PageNotice kind={notice} />}
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer />
    </div>
  );
}
