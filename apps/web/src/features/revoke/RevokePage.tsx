import { qorechainTestnet } from "@qorechain/evm";
import { signText } from "bowline";
import { useRef, useState } from "react";
import { isAddressEqual, type Hex } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";

import { signingDeadline } from "../../chain/freshness.js";
import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { ConfirmDialog } from "../../ui/ConfirmDialog.js";
import { EnvelopeCard } from "../../ui/EnvelopeCard.js";
import { FilePicker } from "../../ui/FilePicker.js";
import { EXPLORER } from "../../ui/links.js";
import { Notice } from "../../ui/Notice.js";
import { NeedsWallet, Page, RegistryGate } from "../../ui/Page.js";
import { formatDate, refusalFor } from "../../ui/refusals.js";
import { shortAddress } from "../../ui/format.js";
import { SigningSteps } from "../../ui/SigningSteps.js";
import { useStepper, type StepDef } from "../../ui/stepper.js";
import { readStatus, type DroppedPdf, type TranscriptStatus } from "../checker/CheckerPage.js";
import { newNonce, revokeText } from "../issue/issueText.js";
import { readRecord, type RecordSummary } from "./readRecord.js";

const STEPS: StepDef[] = [
  { id: "sign", label: "Sign the revocation in QoreX", hint: "Waiting for QoreX…" },
  { id: "check", label: "Check the signature on QoreChain" },
  { id: "approve", label: "Approve the transaction in QoreX", hint: "Waiting for QoreX…" },
  { id: "record", label: "Record on QoreChain", hint: "Waiting for the block…" },
];

export function RevokePage() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const { writeContractAsync } = useWriteContract();
  const [pdf, setPdf] = useState<DroppedPdf>();
  const [status, setStatus] = useState<TranscriptStatus>();
  const [record, setRecord] = useState<RecordSummary>();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<Hex>();
  const [error, setError] = useState<string>();
  const stepper = useStepper(STEPS);
  const began = useRef(false);

  const begin = (id: string) => {
    began.current = true;
    stepper.start(id);
  };

  const reset = () => {
    setDone(undefined);
    setError(undefined);
    setRecord(undefined);
    stepper.reset();
    began.current = false;
  };

  const load = async (dropped: DroppedPdf) => {
    reset();
    setPdf(dropped);
    setStatus(undefined);
    try {
      const read = await readStatus(client!, dropped.docHash);
      setStatus(read);
      if (read.state !== "unknown" && REGISTRY_ADDRESS) setRecord(await readRecord(client!, REGISTRY_ADDRESS, dropped.docHash));
    } catch (e) {
      setStatus(undefined);
      setError(refusalFor(e));
    }
  };

  const revoke = async () => {
    setConfirming(false);
    setError(undefined);
    stepper.reset();
    began.current = false;
    try {
      if (!REGISTRY_ADDRESS || !client || !address || !pdf) throw new Error("Connect QoreX on the testnet first.");
      const nonce = newNonce();
      const deadline = await signingDeadline(client);
      begin("sign");
      const signed = await signText({ chainId: COSMOS_CHAIN_ID, signer: address, text: revokeText(REGISTRY_ADDRESS, address, pdf.docHash, nonce, deadline) });
      begin("check");
      const call = { address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "revoke", args: [pdf.docHash, nonce, deadline, signed.pqSignatureHex] } as const;
      await client.simulateContract({ ...call, account: address });
      begin("approve");
      const hash = await writeContractAsync({ ...call, chainId: qorechainTestnet.id });
      begin("record");
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The transaction was reverted, so nothing was recorded.");
      stepper.finish();
      setDone(hash);
      setStatus(await readStatus(client, pdf.docHash));
    } catch (e) {
      const message = refusalFor(e);
      if (began.current) stepper.fail(message);
      else setError(message);
    }
  };

  const isIssuer = !!address && status?.issuer !== undefined && isAddressEqual(address, status.issuer);

  // Why the button is off, in words under it.
  const reason = !address
    ? "Connect QoreX with the registrar account that issued it."
    : !pdf
      ? "Choose a transcript first."
      : !status
        ? undefined
        : status.state === "unknown"
          ? "No transcript with this fingerprint is on record."
          : status.state === "revoked"
            ? "This transcript has already been revoked."
            : !isIssuer
              ? "The connected account didn't issue this transcript, so the registry will refuse to revoke it."
              : undefined;
  const loading = !!pdf && !status && !error;

  return (
    <RegistryGate>
      <Page
        title="Revoke a transcript"
        intro="Only the registrar who issued a transcript can revoke it, with a post-quantum signature. After that, anyone who checks it sees Revoked."
      >
        {!address && <NeedsWallet>Connect QoreX with the registrar account that issued the transcript.</NeedsWallet>}
        <div className="card">
          <h2 className="!text-2xl !normal-case !tracking-normal sm:!text-3xl">Choose the transcript</h2>
          <p className="help mt-1">Choose the PDF you issued. It is hashed in this browser and never uploaded.</p>
          <FilePicker
            className="mt-4"
            label="Choose the transcript PDF you issued"
            chosen={pdf ? { name: pdf.name, size: pdf.bytes.length } : undefined}
            onPdf={(dropped) => void load(dropped)}
            onRefused={(message) => {
              reset();
              setPdf(undefined);
              setStatus(undefined);
              setError(message);
            }}
          />
          {loading && <Notice>Checking the record on QoreChain…</Notice>}
          {error && !stepper.started && <Notice tone="bad">{error}</Notice>}
        </div>

        {status && status.state !== "unknown" && (
          <EnvelopeCard
            status={status.state === "revoked" ? "revoked" : "recorded"}
            to={record?.recipient}
            from={status.issuer}
            accredited={status.issuerAccredited}
            issuedAt={status.issuedAt}
            revokedAt={status.revokedAt}
          />
        )}
        {status?.state === "unknown" && <Notice tone="warn">No transcript with this fingerprint is on record, so there is nothing to revoke.</Notice>}

        <div className="card">
          <button type="button" className="btn btn-danger" disabled={!!reason || loading || stepper.running || !!done} onClick={() => setConfirming(true)}>
            Revoke…
          </button>
          {reason && <p className="help mt-3">{reason}</p>}
        </div>

        {stepper.started && <SigningSteps defs={STEPS} state={stepper.state} doneNote="Revoked on QoreChain." />}
        {done && (
          <div className="card border-bad bg-bad-tint">
            <h2 className="!text-3xl text-bad">Revoked{status?.revokedAt ? `, ${formatDate(status.revokedAt)}` : ""}</h2>
            <p className="mt-2 text-base">Anyone who checks this transcript now sees Revoked.</p>
            <p className="mono mt-3 break-all text-xs text-muted">Transaction {done}</p>
            <p className="mt-2 text-sm">
              <a href={EXPLORER} target="_blank" rel="noreferrer">
                Open the QoreChain explorer<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          </div>
        )}
      </Page>

      <ConfirmDialog
        open={confirming}
        title="Revoke this transcript?"
        confirmLabel="Revoke this transcript"
        cancelLabel="Keep it valid"
        danger
        onConfirm={() => void revoke()}
        onCancel={() => setConfirming(false)}
      >
        <p>
          Revoke the transcript issued to {record ? <span className="mono">{shortAddress(record.recipient)}</span> : "its recipient"}
          {record ? ` on ${formatDate(record.issuedAt)}` : ""}? Anyone who checks it will see “Revoked”. This can't be undone.
        </p>
        {record && (
          <p className="text-sm text-muted">
            Sealed to: <AddressFull address={record.recipient} />
          </p>
        )}
      </ConfirmDialog>
    </RegistryGate>
  );
}
