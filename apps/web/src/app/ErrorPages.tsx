import { ArrowRight, Compass, RotateCw, TriangleAlert } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { SealMark } from "../ui/Logo.js";
import { WORKSPACES } from "./nav.js";

/** `*`: a route that doesn't exist. It says so plainly and offers the way back. */
export function NotFound() {
  return (
    <div className="frame-narrow py-12 sm:py-16">
      <div className="card">
        <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-violet-deep">
          <Compass className="h-4 w-4" aria-hidden="true" />
          Page not found
        </p>
        <h1 className="mt-3 !text-4xl sm:!text-5xl">This page doesn't exist.</h1>
        <p className="mt-4 text-base text-ink">The link may be mistyped or out of date. Checking a transcript needs no account, and it starts on the home page.</p>
        <div className="mt-6">
          <Link to="/" className="btn btn-primary no-underline">
            Go to the checker
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-8 border-t border-line pt-5">
          <p className="text-sm font-semibold">Or open a workspace (these need QoreX)</p>
          <ul className="m-0 mt-3 grid list-none gap-x-6 gap-y-1 p-0 sm:grid-cols-2">
            {WORKSPACES.flatMap((group) => group.items).map((item) => (
              <li key={item.to}>
                <Link to={item.to}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * What a visitor sees if a page throws while drawing. It says plainly what still holds and never shows a stack trace
 * or the error's own text. It uses plain links, so it works even when the router itself is what broke.
 */
export function CrashPage({ full = false }: { full?: boolean }) {
  return (
    <div className={`${full ? "min-h-screen bg-paper" : ""} frame-narrow py-12 sm:py-16`}>
      <div className="card">
        <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-warn">
          <TriangleAlert className="h-4 w-4" aria-hidden="true" />
          Something went wrong
        </p>
        <h1 className="mt-3 !text-4xl sm:!text-5xl">This page stopped working.</h1>
        <div className="mt-4 space-y-3 text-base text-ink">
          <p>Anything already recorded on QoreChain is unaffected, and no PDF or key file was uploaded.</p>
          <p>
            If you were approving something in QoreX, it may still have gone through. Check before you try again.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            Reload
          </button>
          <a href="/" className="btn btn-quiet no-underline">
            Go to the home page
          </a>
        </div>
        {full && (
          <p className="mt-8 flex items-center gap-2 text-sm text-muted">
            <SealMark className="h-6 w-6 text-ink" />
            Testamur · testnet demo
          </p>
        )}
      </div>
    </div>
  );
}

interface BoundaryProps {
  children: ReactNode;
  /** The boundary clears when this changes, for example when the person moves to another page. */
  resetKey?: string;
  /** The outer boundary has no page frame around it, so its page stands alone. */
  full?: boolean;
}

/** Catches an error while drawing. The details go to the browser console only. */
export class ErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("Testamur page error:", error, info.componentStack);
  }

  componentDidUpdate(previous: BoundaryProps) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? <CrashPage full={this.props.full} /> : this.props.children;
  }
}
