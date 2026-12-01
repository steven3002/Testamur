import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";

import { CrashPage, NotFound } from "../../app/ErrorPages.js";
import { PageNotice } from "../../app/Layout.js";
import { ConfirmDialog } from "../../ui/ConfirmDialog.js";
import { EnvelopeCard } from "../../ui/EnvelopeCard.js";
import { MESSAGES } from "../../ui/messages.js";
import { RegistryMissing } from "../../ui/Page.js";
import { COULD_NOT_CHECK, REFUSALS } from "../../ui/refusals.js";
import { SigningSteps } from "../../ui/SigningSteps.js";
import { failStep, initialStepper, startStep, type StepDef } from "../../ui/stepper.js";
import { VerificationPath } from "../../ui/VerificationPath.js";
import { buildVerdict, type CheckStage } from "../checker/checkModel.js";
import type { TranscriptStatus } from "../checker/CheckerPage.js";
import { buildOpenVerdict, type OpenStage } from "../inbox/inboxModel.js";

/**
 * Every state the app can show, drawn from fixtures. This route exists only in development: the production build
 * leaves it out (test/build.test.ts). Open /dev/states, or /dev/states?state=<id> for one section.
 */
export const PREVIEW_MARKER = "Every state, for development";

const registrar = "0x228bFAE0323574366FAa65bbD4BC7f860B3488E8" as const;
const institution = "0xc6f31E6F3012bfEb958Bfd509d08376bF9DEa6Fc" as const;
const issuedAt = new Date("2026-12-01T13:05:00Z");
const revokedAt = new Date("2026-12-01T13:08:00Z");
const withdrawnAt = new Date("2026-12-01T13:07:00Z");
const genuine: TranscriptStatus = { state: "genuine", issuer: registrar, issuedAt, issuerAccredited: true };

const check = (input: CheckStage) => <VerificationPath verdict={buildVerdict(input)} />;
const open = (input: OpenStage) => <VerificationPath verdict={buildOpenVerdict(input)} />;

const SIGN_STEPS: StepDef[] = [
  { id: "sign", label: "Sign the revocation in QoreX", hint: "Waiting for QoreX…" },
  { id: "check", label: "Check the signature on QoreChain" },
  { id: "approve", label: "Approve the transaction in QoreX", hint: "Waiting for QoreX…" },
  { id: "record", label: "Record on QoreChain", hint: "Waiting for the block…" },
];
const ids = SIGN_STEPS.map((s) => s.id);

function DialogButton({ label, title, confirm, cancel, danger, children }: { label: string; title: string; confirm: string; cancel: string; danger?: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-quiet" onClick={() => setShown(true)}>
        {label}
      </button>
      <ConfirmDialog open={shown} title={title} confirmLabel={confirm} cancelLabel={cancel} danger={danger} onConfirm={() => setShown(false)} onCancel={() => setShown(false)}>
        {children}
      </ConfirmDialog>
    </>
  );
}

const SECTIONS: { id: string; title: string; node: () => ReactNode }[] = [
  { id: "checking", title: "Checker: checking", node: () => check({ stage: "checking", fileName: "transcript.pdf" }) },
  { id: "genuine", title: "Checker: genuine", node: () => check({ stage: "done", status: genuine }) },
  { id: "not-on-record", title: "Checker: not on record (a changed copy)", node: () => check({ stage: "done", status: { state: "unknown" } }) },
  { id: "revoked", title: "Checker: revoked", node: () => check({ stage: "done", status: { ...genuine, state: "revoked", revokedAt } }) },
  {
    id: "withdrawn",
    title: "Checker: needs attention (the registrar's accreditation was withdrawn)",
    node: () => check({ stage: "done", status: { ...genuine, issuerAccredited: false, accreditationWithdrawnAt: withdrawnAt } }),
  },
  { id: "not-answering", title: "Checker: the testnet isn't answering (couldn't check)", node: () => check({ stage: "error", message: COULD_NOT_CHECK, hashed: true }) },
  { id: "not-a-pdf", title: "Checker: not a PDF", node: () => check({ stage: "refused", message: MESSAGES.notAPdf }) },
  { id: "too-big", title: "Checker: too big", node: () => check({ stage: "refused", message: REFUSALS.tooBig }) },
  { id: "inbox-opening", title: "Inbox: opening", node: () => open({ stage: "opening" }) },
  { id: "inbox-genuine", title: "Inbox: opened and genuine", node: () => open({ stage: "done", status: genuine }) },
  { id: "inbox-revoked", title: "Inbox: opened and revoked", node: () => open({ stage: "done", status: { ...genuine, state: "revoked", revokedAt } }) },
  { id: "inbox-fetch-failed", title: "Inbox: couldn't fetch the sealed file", node: () => open({ stage: "fetch-failed", message: "The sealed file couldn't be downloaded." }) },
  { id: "inbox-cant-open", title: "Inbox: can't open (changed, or not for this key file)", node: () => open({ stage: "cant-open", message: REFUSALS.notForYou }) },
  { id: "inbox-status-failed", title: "Inbox: opened, but QoreChain didn't answer", node: () => open({ stage: "status-failed", message: COULD_NOT_CHECK }) },
  {
    id: "envelope",
    title: "Envelope card: empty, draft, recorded, revoked",
    node: () => (
      <div className="grid gap-6 lg:grid-cols-2">
        <EnvelopeCard status="empty" />
        <EnvelopeCard status="draft" to={institution} from={registrar} accredited cardPublished />
        <EnvelopeCard status="recorded" to={institution} from={registrar} accredited cardPublished issuedAt={issuedAt} sealedBytes={3042} />
        <EnvelopeCard status="revoked" to={institution} from={registrar} accredited cardPublished issuedAt={issuedAt} revokedAt={revokedAt} />
      </div>
    ),
  },
  {
    id: "signing",
    title: "Signing steps: waiting for QoreX, failed at a step, done",
    node: () => (
      <div className="grid gap-6 lg:grid-cols-3">
        <SigningSteps defs={SIGN_STEPS} state={startStep(initialStepper(ids), ids, "sign")} />
        <SigningSteps defs={SIGN_STEPS} state={failStep(startStep(initialStepper(ids), ids, "approve"), ids, "You declined the request in your wallet.")} />
        <SigningSteps defs={SIGN_STEPS} state={{ status: { sign: "done", check: "done", approve: "done", record: "done" } }} />
      </div>
    ),
  },
  {
    id: "dialogs",
    title: "Confirmations",
    node: () => (
      <div className="flex flex-wrap gap-3">
        <DialogButton label="Seal and record…" title="Seal and record this transcript?" confirm="Seal and record" cancel="Go back">
          <p>Only this institution's key file can open it. The fingerprint is recorded on QoreChain for anyone to check, and this exact PDF can't be issued again.</p>
        </DialogButton>
        <DialogButton label="Accredit…" title="Accredit this registrar?" confirm="Accredit this registrar" cancel="Cancel">
          <p>It will be able to issue transcripts that anyone can check. The accrediting body can withdraw the accreditation later.</p>
        </DialogButton>
        <DialogButton label="Withdraw…" title="Withdraw this accreditation?" confirm="Withdraw accreditation" cancel="Keep it" danger>
          <p>The registrar can no longer issue transcripts. Transcripts it already issued stay on record and show a warning with the withdrawal date.</p>
        </DialogButton>
        <DialogButton label="Revoke…" title="Revoke this transcript?" confirm="Revoke this transcript" cancel="Keep it valid" danger>
          <p>Anyone who checks it will see “Revoked”. This can't be undone.</p>
        </DialogButton>
      </div>
    ),
  },
  {
    id: "notices",
    title: "Page notices (one at a time)",
    node: () => (
      <div className="space-y-4">
        <PageNotice kind="offline" />
        <PageNotice kind="wrong-network" />
      </div>
    ),
  },
  { id: "registry-missing", title: "Registry not deployed", node: () => <RegistryMissing /> },
  { id: "not-found", title: "Route not found", node: () => <NotFound /> },
  { id: "crash", title: "Crash page", node: () => <CrashPage /> },
];

export function StatesPreview() {
  const [params] = useSearchParams();
  const only = params.get("state");
  const shown = only ? SECTIONS.filter((s) => s.id === only) : SECTIONS;
  return (
    <div className="frame py-10">
      <h1 className="!text-4xl sm:!text-5xl">{PREVIEW_MARKER}</h1>
      <p className="mt-3 max-w-2xl text-base text-ink">
        Fixtures, not chain data. This page exists only in development. Add <code>?state=&lt;id&gt;</code> to see one section.
      </p>
      <ul className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a href={`?state=${s.id}`} className="chip chip-idle no-underline">
              {s.id}
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-8 space-y-12">
        {shown.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`h-${s.id}`}>
            <h2 id={`h-${s.id}`} className="mb-4 !text-2xl !normal-case !tracking-normal">
              {s.title}
            </h2>
            {s.node()}
          </section>
        ))}
      </div>
    </div>
  );
}
