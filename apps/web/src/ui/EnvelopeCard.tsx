import { ArrowDownToLine, Ban, CircleCheck, CircleDashed, CircleX, Lock, LockOpen, Mail } from "lucide-react";
import type { ReactNode } from "react";

import { LABEL_NOTE, demoLabel } from "../chain/demoLabels.js";
import { formatSize, shortAddress } from "./format.js";
import { formatDate } from "./refusals.js";

export type EnvelopeStatus = "empty" | "draft" | "recorded" | "revoked";

export interface EnvelopeCardProps {
  status: EnvelopeStatus;
  /** The receiving institution. */
  to?: string;
  /** The registrar. */
  from?: string;
  accredited?: boolean;
  cardPublished?: boolean;
  issuedAt?: Date;
  revokedAt?: Date;
  /** The size of the sealed file, when it is known. */
  sealedBytes?: number;
  /** The block at which the institution's encryption key was registered, when it is known. */
  keyBlock?: number;
  /** Shown in place of the lifecycle's third line while a record is being made. */
  note?: ReactNode;
  heading?: string;
  /** Explanatory mode names no one: it shows how any transcript is shared. */
  explain?: boolean;
}

const CHIP: Record<EnvelopeStatus, { word: string; className: string }> = {
  empty: { word: "No recipient yet", className: "chip-idle" },
  draft: { word: "Draft", className: "chip-checking" },
  recorded: { word: "Recorded", className: "chip-genuine" },
  revoked: { word: "Revoked", className: "chip-bad" },
};

function Party({ label, address, empty }: { label: string; address?: string; empty: string }) {
  const demo = demoLabel(address);
  return (
    <p className="text-sm">
      <span className="inline-block w-12 font-semibold text-muted">{label}</span>
      {address ? (
        <>
          <span className="mono">{shortAddress(address)}</span>
          {demo && (
            <span className="text-muted">
              {" "}
              · {demo} <span className="text-xs">({LABEL_NOTE})</span>
            </span>
          )}
        </>
      ) : (
        <span className="text-muted">{empty}</span>
      )}
    </p>
  );
}

function Line({ done, children, tone = "ok" }: { done: boolean; children: ReactNode; tone?: "ok" | "bad" }) {
  const Icon = tone === "bad" ? Ban : done ? CircleCheck : CircleDashed;
  const colour = tone === "bad" ? "text-bad" : done ? "text-genuine" : "text-muted";
  return (
    <li className="flex gap-3 py-1.5 text-sm">
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${colour}`} aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

/**
 * Key visual B and C in one card: what is on chain about one transcript's envelope (only what the registry
 * holds), and who can read it. It never shows delivery or opening as a public fact, because the registry
 * records neither.
 */
export function EnvelopeCard(props: EnvelopeCardProps) {
  const { status, to, from, accredited, cardPublished, issuedAt, revokedAt, sealedBytes, keyBlock, note, explain, heading = "Transcript envelope" } = props;
  const chip = CHIP[status];
  const recorded = status === "recorded" || status === "revoked";
  const dashed = status === "draft" || status === "empty";
  return (
    <article className={`rounded-3xl border-2 bg-sheet p-5 shadow-float sm:p-6 ${dashed ? "border-dashed border-control" : "border-line"}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-violet-deep" aria-hidden="true" />
          {heading}
        </h3>
        <span className="flex gap-2">
          {!explain && <span className={`chip ${chip.className}`}>{chip.word}</span>}
          <span className="chip chip-demo">Testnet</span>
        </span>
      </header>
      {!explain && (
        <div className="mt-3 space-y-1">
          <Party label="To" address={to} empty="choose an institution" />
          <Party label="From" address={from} empty="no registrar yet" />
        </div>
      )}

      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div className="md:order-2">
          <h4 className="text-sm font-bold uppercase tracking-wide text-muted">Who can read it</h4>
          <dl className="m-0 mt-2 space-y-3 text-sm">
            <div className="flex gap-3">
              <LockOpen className="mt-0.5 h-5 w-5 shrink-0 text-violet-deep" aria-hidden="true" />
              <div>
                <dt className="font-semibold">Can open</dt>
                <dd className="m-0">
                  {to ? <span className="mono">{shortAddress(to)}</span> : "The receiving institution"} only, with its key file
                  {keyBlock ? ` (encryption key registered at block ${keyBlock.toLocaleString("en-GB")})` : ""}.
                </dd>
              </div>
            </div>
            <div className="flex gap-3">
              <ArrowDownToLine className="mt-0.5 h-5 w-5 shrink-0 text-violet-deep" aria-hidden="true" />
              <div>
                <dt className="font-semibold">Can download</dt>
                <dd className="m-0">
                  Anyone who has the sealed file's address. The public store holds only the sealed file
                  {sealedBytes ? ` (${formatSize(sealedBytes)})` : ""}, which is unreadable without the key file.
                </dd>
              </div>
            </div>
            <div className="flex gap-3">
              <CircleX className="mt-0.5 h-5 w-5 shrink-0 text-bad" aria-hidden="true" />
              <div>
                <dt className="font-semibold">Can read it without the key file</dt>
                <dd className="m-0">Nobody. It is sealed with hybrid ML-KEM-1024 and X25519 encryption.</dd>
              </div>
            </div>
          </dl>
        </div>
        <div className="md:order-1">
          <h4 className="text-sm font-bold uppercase tracking-wide text-muted">What the chain records</h4>
          <ol aria-label="On-chain lifecycle" className="m-0 mt-2 list-none p-0">
            <Line done={!!accredited || !!explain}>
              {explain ? "Registrar accredited" : accredited ? "Registrar accredited" : "Registrar accreditation: not confirmed"}
            </Line>
            <Line done={!!cardPublished || !!explain}>
              {explain ? "Recipient card published" : cardPublished ? "Recipient card published" : "Recipient card: not confirmed"}
            </Line>
            <Line done={recorded || !!explain}>
              {explain
                ? "Sealed and recorded"
                : recorded && issuedAt
                  ? `Sealed and recorded, ${formatDate(issuedAt)}`
                  : (note ?? "Not yet recorded")}
            </Line>
            {status === "revoked" ? (
              <Line done tone="bad">
                Revoked{revokedAt ? `, ${formatDate(revokedAt)}` : ""}
              </Line>
            ) : (
              <Line done={false}>{explain ? "Revoked, only if the registrar revokes it" : `Revoked: ${recorded ? "not revoked" : "not applicable yet"}`}</Line>
            )}
          </ol>
          <p className="mt-2 flex items-start gap-2 text-xs text-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>The registry records the fingerprint, not the content. It records no delivery and no reading.</span>
          </p>
        </div>
      </div>
    </article>
  );
}
