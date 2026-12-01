import { qorechainTestnet } from "@qorechain/evm";
import { Lock, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePublicClient } from "wagmi";

import { REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { LABEL_NOTE, demoLabel } from "../../chain/demoLabels.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { CopyButton } from "../../ui/CopyButton.js";
import { FilePicker, acceptPdf } from "../../ui/FilePicker.js";
import { formatSize, hashInFours } from "../../ui/format.js";
import { MESSAGES } from "../../ui/messages.js";
import { formatDate, refusalFor } from "../../ui/refusals.js";
import { DemoDataChip } from "../../ui/TestnetChip.js";
import { StepList, VerificationPath } from "../../ui/VerificationPath.js";
import { DEMOS, type DemoFile } from "../landing/demoFiles.js";
import { buildVerdict, waitingSteps, type CheckStage } from "./checkModel.js";
import { readStatus, type DroppedPdf, type TranscriptStatus } from "./CheckerPage.js";

interface Checked {
  pdf: DroppedPdf;
  stage: CheckStage;
}

/** The public checker: choose a PDF (or a labelled demo), and the browser hashes it and asks QoreChain. */
export function CheckerCard({ intro, resultId = "result" }: { intro: ReactNode; resultId?: string }) {
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const [checked, setChecked] = useState<Checked>();
  const [refused, setRefused] = useState<string>();
  const [demoBusy, setDemoBusy] = useState<DemoFile["id"]>();
  const run = useRef(0);
  const picker = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const live = !!REGISTRY_ADDRESS;

  const verdict = refused
    ? buildVerdict({ stage: "refused", message: refused })
    : checked
      ? buildVerdict(checked.stage)
      : undefined;

  // Announce each result once: politely for good news, at once for anything else.
  const [announce, setAnnounce] = useState({ polite: "", assertive: "" });
  useEffect(() => {
    if (!verdict || verdict.kind === "checking") return setAnnounce({ polite: verdict ? "Checking" : "", assertive: "" });
    const text = `${verdict.word}. ${verdict.sentence}`;
    setAnnounce(verdict.assertive ? { polite: "", assertive: text } : { polite: text, assertive: "" });
  }, [verdict?.kind, verdict?.sentence]);

  const check = async (pdf: DroppedPdf) => {
    const id = ++run.current;
    setRefused(undefined);
    setChecked({ pdf, stage: { stage: "checking", fileName: pdf.name } });
    try {
      if (!client) throw new Error(MESSAGES.couldNotCheck);
      const status = await readStatus(client, pdf.docHash);
      if (run.current === id) setChecked({ pdf, stage: { stage: "done", status } });
    } catch (e) {
      if (run.current === id) setChecked({ pdf, stage: { stage: "error", message: refusalFor(e), hashed: true } });
    }
  };

  const refuse = (message: string) => {
    run.current++;
    setChecked(undefined);
    setRefused(message);
  };

  const loadDemo = async (demo: DemoFile) => {
    setDemoBusy(demo.id);
    try {
      const res = await fetch(demo.url, { credentials: "omit" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const outcome = await acceptPdf(new File([blob], demo.fileName, { type: "application/pdf" }));
      if ("pdf" in outcome) await check(outcome.pdf);
      else refuse(outcome.refused);
    } catch {
      refuse(MESSAGES.demoUnavailable);
    } finally {
      setDemoBusy(undefined);
    }
  };

  // Bring a new result into view and move focus to it, so the verdict is what a keyboard or screen reader meets next.
  useEffect(() => {
    if (!verdict || verdict.kind === "checking") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    result.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [verdict?.kind]);

  const reset = () => {
    run.current++;
    setChecked(undefined);
    setRefused(undefined);
    picker.current?.focus();
  };

  return (
    <section aria-labelledby="hero" className="frame pt-8 sm:pt-12">
      <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-7">{intro}</div>
        <div className="lg:col-span-5">
      <div className="card" id="checker">
        <h2 className="!text-3xl sm:!text-4xl">Is this transcript genuine?</h2>
        <FilePicker
          ref={picker}
          className="mt-5"
          disabled={!live}
          chosen={checked ? { name: checked.pdf.name, size: checked.pdf.bytes.length } : undefined}
          onPdf={(pdf) => void check(pdf)}
          onRefused={refuse}
        />
        <p className="mt-4 flex items-start gap-2 text-sm text-ink">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-violet-deep" aria-hidden="true" />
          <span>{MESSAGES.privacy}</span>
        </p>
        {!live && <p className="mt-3 text-sm font-medium text-warn">{MESSAGES.registryNotLive}</p>}
        {live && (
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-sm font-semibold">No PDF? Try a demo.</p>
            <ul className="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
              {DEMOS.map((demo) => (
                <li key={demo.id}>
                  <button type="button" onClick={() => void loadDemo(demo)} className="btn btn-quiet btn-sm">
                    {demoBusy === demo.id ? "Loading…" : demo.label}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              <DemoDataChip>Demo data · synthetic transcripts</DemoDataChip>
              <span>The genuine demo is about 5 MB.</span>
            </p>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-semibold text-violet-deep">Save the demo PDFs to try them yourself</summary>
              <ul className="m-0 mt-2 list-none space-y-1 p-0">
                {DEMOS.map((demo) => (
                  <li key={demo.id}>
                    <a href={demo.url} download={demo.fileName}>
                      {demo.fileName}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
      </div>
        </div>
      </div>

      <div className="sr-only" aria-live="polite" role="status">
        {announce.polite}
      </div>
      <div className="sr-only" role="alert">
        {announce.assertive}
      </div>

      <div ref={result} id={resultId} className="scroll-mt-28">
        {verdict && (
          <div className="mt-6">
            <VerificationPath verdict={verdict}>
              {verdict.kind !== "checking" && (
                <div className="mt-6 flex flex-wrap gap-2">
                  {verdict.kind === "couldnt-check" && checked && (
                    <button type="button" onClick={() => void check(checked.pdf)} className="btn btn-primary btn-sm">
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Try again
                    </button>
                  )}
                  <button type="button" onClick={reset} className="btn btn-quiet btn-sm">
                    Check another PDF
                  </button>
                </div>
              )}
            </VerificationPath>
            {checked && <TechnicalDetails pdf={checked.pdf} status={checked.stage.stage === "done" ? checked.stage.status : undefined} />}
          </div>
        )}
        {!verdict && (
          <div className="mt-6 rounded-3xl border border-line bg-sheet p-5 sm:p-7">
            <p className="mb-4 text-sm font-semibold text-muted">What gets checked, in order</p>
            <StepList steps={waitingSteps()} label="What will be checked" muted />
          </div>
        )}
      </div>
    </section>
  );
}

function TechnicalDetails({ pdf, status }: { pdf: DroppedPdf; status?: TranscriptStatus }) {
  return (
    <details className="mt-4 rounded-2xl border border-line bg-sheet p-4">
      <summary className="cursor-pointer text-sm font-semibold">Technical details</summary>
      <dl className="mt-3 space-y-3 text-sm">
        <div>
          <dt className="font-semibold">File</dt>
          <dd className="break-all text-muted">
            {pdf.name} · {formatSize(pdf.bytes.length)}
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Fingerprint (keccak256 of the file's bytes, made in your browser)</dt>
          <dd className="mono mt-1 break-words text-muted">{hashInFours(pdf.docHash)}</dd>
          <dd className="mt-1">
            <CopyButton value={pdf.docHash} what="fingerprint" />
          </dd>
        </div>
        {status?.issuer && (
          <div>
            <dt className="font-semibold">Issuer</dt>
            <dd className="mt-1 text-muted">
              <AddressFull address={status.issuer} />
              {demoLabel(status.issuer) && (
                <span className="mt-1 block">
                  {demoLabel(status.issuer)} <span className="text-xs">({LABEL_NOTE})</span>
                </span>
              )}
            </dd>
          </div>
        )}
        {status?.issuedAt && (
          <div>
            <dt className="font-semibold">Recorded</dt>
            <dd className="text-muted">{formatDate(status.issuedAt)}</dd>
          </div>
        )}
        {status?.checkedBlock !== undefined && (
          <div>
            <dt className="font-semibold">Read at block</dt>
            <dd className="text-muted">{status.checkedBlock.toString()}</dd>
          </div>
        )}
        {REGISTRY_ADDRESS && (
          <div>
            <dt className="font-semibold">Registry</dt>
            <dd className="mono break-all text-muted">{REGISTRY_ADDRESS}</dd>
          </div>
        )}
      </dl>
    </details>
  );
}
