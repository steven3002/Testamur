import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { REGISTRY_ADDRESS } from "../chain/generated/contracts.js";
import { WalletButton } from "../app/WalletButton.js";

/** The frame of a task page: a title, one plain paragraph on what it is for, then the work. */
export function Page({ title, intro, children, wide = false }: { title: string; intro: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`${wide ? "frame" : "frame-narrow"} py-8 sm:py-12`}>
      <h1 className="!text-4xl sm:!text-5xl lg:!text-6xl">{title}</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink">{intro}</p>
      <div className="mt-8 space-y-6">{children}</div>
    </div>
  );
}

/** What a task page shows when the registry isn't deployed: a way forward, not a dead end. */
export function RegistryGate({ children }: { children: ReactNode }) {
  if (REGISTRY_ADDRESS) return <>{children}</>;
  return <RegistryMissing />;
}

export function RegistryMissing() {
  return (
    <div className="frame-narrow py-12">
      <div className="card">
        <h1 className="!text-4xl">The registry isn't deployed yet.</h1>
        <p className="mt-3 text-base text-ink">Nothing here can work until it is. Checks start when the registry is live on QoreChain testnet.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/" className="btn btn-primary no-underline">
            Go to the checker
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Shown in place of a form when the page needs the person's QoreX account and none is connected. */
export function NeedsWallet({ children }: { children: ReactNode }) {
  return (
    <div className="card-tint">
      <p className="text-base font-semibold text-ink">{children}</p>
      <div className="mt-4 max-w-xs">
        <WalletButton full />
      </div>
    </div>
  );
}

/** A numbered step heading for a form. */
export function FormStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`step-${n}`} className="card">
      <h2 id={`step-${n}`} className="flex items-center gap-3 !text-2xl !normal-case !tracking-normal sm:!text-3xl">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink font-sans text-base font-bold text-on-ink">{n}</span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
