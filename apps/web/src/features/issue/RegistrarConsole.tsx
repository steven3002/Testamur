import { qorechainTestnet } from "@qorechain/evm";
import { evmAddress, nativeAddress, signText } from "bowline";
import { sealTo } from "bowline/seal";
import { CircleCheck, CircleX } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Address, Hex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";

import { signingDeadline } from "../../chain/freshness.js";
import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID, REST } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { ConfirmDialog } from "../../ui/ConfirmDialog.js";
import { EnvelopeCard } from "../../ui/EnvelopeCard.js";
import { FilePicker } from "../../ui/FilePicker.js";
import { formatSize } from "../../ui/format.js";
import { EXPLORER } from "../../ui/links.js";
import { Notice } from "../../ui/Notice.js";
import { FormStep, NeedsWallet, Page, RegistryGate } from "../../ui/Page.js";
import { REFUSALS, refusalFor } from "../../ui/refusals.js";
import { SigningSteps } from "../../ui/SigningSteps.js";
import { useStepper, type StepDef } from "../../ui/stepper.js";
import { readCard } from "../cards/readCard.js";
import { readStatus, type DroppedPdf } from "../checker/CheckerPage.js";
import { MAX_PDF_BYTES, SEAL_PURPOSE, fileHash, issueText, newNonce } from "./issueText.js";
import { uploadEnvelope } from "./uploadEnvelope.js";

const STEPS: StepDef[] = [
  { id: "card", label: "Find the institution's encryption card", hint: "Finding the institution's encryption card…" },
  { id: "seal", label: "Seal the transcript in your browser", hint: "Sealing the transcript in your browser…" },
  { id: "sign", label: "Sign the issue in QoreX", hint: "Waiting for QoreX…" },
  { id: "check", label: "Check the signature on QoreChain" },
  { id: "upload", label: "Upload the sealed file (ciphertext only)", hint: "Uploading the sealed file (ciphertext only)…" },
  { id: "approve", label: "Approve the transaction in QoreX", hint: "Waiting for QoreX…" },
  { id: "record", label: "Record on QoreChain", hint: "Waiting for the block…" },
];

interface Issued {
  docHash: Hex;
  storageURI: string;
  envelopeBytes: number;
  sealMs: number;
  tx: Hex;
  issuedAt?: Date;
}

type CardState = { state: "idle" } | { state: "loading" } | { state: "found"; block: bigint } | { state: "problem"; message: string };

function parse(input: string): Address | undefined {
  try {
    return evmAddress(input.trim()) as Address;
  } catch {
    return undefined;
  }
}

/** The registrar seals a transcript to the receiving institution's registered key and records it. */
export function RegistrarConsole() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const { writeContractAsync } = useWriteContract();
  const [recipientInput, setRecipientInput] = useState("");
  const [pdf, setPdf] = useState<DroppedPdf>();
  const [card, setCard] = useState<CardState>({ state: "idle" });
  const [confirming, setConfirming] = useState(false);
  const [issued, setIssued] = useState<Issued>();
  const [error, setError] = useState<string>();
  const stepper = useStepper(STEPS);
  const began = useRef(false);

  const recipient = useMemo(() => parse(recipientInput), [recipientInput]);
  const accreditation = useReadContract({
    address: REGISTRY_ADDRESS,
    abi: REGISTRY_ABI,
    functionName: "accredited",
    args: address ? [address] : undefined,
    chainId: qorechainTestnet.id,
    query: { enabled: !!address && !!REGISTRY_ADDRESS },
  });

  const begin = (id: string) => {
    began.current = true;
    stepper.start(id);
  };

  const findCard = async () => {
    if (!client || !REGISTRY_ADDRESS || !recipient) return;
    setCard({ state: "loading" });
    try {
      const found = await readCard(client, REGISTRY_ADDRESS, recipient);
      setCard({ state: "found", block: found.blockNumber });
    } catch (e) {
      setCard({ state: "problem", message: refusalFor(e) });
    }
  };

  const issue = async () => {
    setConfirming(false);
    setError(undefined);
    setIssued(undefined);
    stepper.reset();
    began.current = false;
    try {
      if (!REGISTRY_ADDRESS || !client || !address || !pdf) throw new Error("Connect QoreX on the testnet and choose a PDF first.");
      const registry = REGISTRY_ADDRESS;
      let to: Address;
      try {
        to = evmAddress(recipientInput.trim()) as Address;
      } catch {
        throw new Error("Enter the receiving institution's address, as 0x… or qor1….");
      }
      if (pdf.bytes.length > MAX_PDF_BYTES) throw new Error(REFUSALS.tooBig);
      const accredited = await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "accredited", args: [address] });
      if (!accredited) throw new Error(REFUSALS.notAccredited);
      const [state] = await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "status", args: [pdf.docHash] });
      if (state !== 0) throw new Error(REFUSALS.alreadyIssued);

      begin("card");
      const { card: found } = await readCard(client, registry, to);
      begin("seal");
      const started = performance.now();
      const envelope = await sealTo({
        rest: REST,
        chainId: COSMOS_CHAIN_ID,
        purpose: SEAL_PURPOSE,
        recipients: [{ address: nativeAddress(to), card: found }],
        plaintext: pdf.bytes,
        maxBytes: MAX_PDF_BYTES,
      });
      const sealMs = Math.round(performance.now() - started);
      const envelopeHash = fileHash(envelope);
      const nonce = newNonce();
      const deadline = await signingDeadline(client);

      begin("sign");
      const signed = await signText({ chainId: COSMOS_CHAIN_ID, signer: address, text: issueText(registry, address, pdf.docHash, to, envelopeHash, nonce, deadline) });
      const signature = signed.pqSignatureHex;
      const call = (storageURI: string) =>
        ({ address: registry, abi: REGISTRY_ABI, functionName: "issue", args: [pdf.docHash, to, storageURI, envelopeHash, nonce, deadline, signature] }) as const;
      begin("check");
      await client.simulateContract({ ...call(""), account: address });

      begin("upload");
      const storageURI = await uploadEnvelope(envelope, { registrar: address, docHash: pdf.docHash, recipient: to, envelopeHash, nonce, deadline, signature });
      begin("approve");
      const tx = await writeContractAsync({ ...call(storageURI), chainId: qorechainTestnet.id });
      begin("record");
      const receipt = await client.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction was reverted, so the transcript wasn't recorded.");
      stepper.finish();
      let issuedAt: Date | undefined;
      try {
        issuedAt = (await readStatus(client, pdf.docHash)).issuedAt;
      } catch {
        issuedAt = undefined;
      }
      setIssued({ docHash: pdf.docHash, storageURI, envelopeBytes: envelope.length, sealMs, tx, issuedAt });
    } catch (e) {
      const message = refusalFor(e);
      if (began.current) stepper.fail(message);
      else setError(message);
    }
  };

  const startOver = () => {
    setIssued(undefined);
    setPdf(undefined);
    setRecipientInput("");
    setCard({ state: "idle" });
    setError(undefined);
    stepper.reset();
    began.current = false;
  };

  const accredited = accreditation.data;
  const reason = !address
    ? "Connect QoreX with your registrar account first."
    : accredited === false
      ? "This account isn't accredited yet, so the registry would refuse it."
      : !recipientInput
        ? "Enter the receiving institution's address first."
        : !recipient
          ? "Enter the receiving institution's address, as 0x… or qor1…."
          : !pdf
            ? "Choose the transcript PDF first."
            : undefined;

  const envelopeStatus = issued ? "recorded" : recipient || pdf ? "draft" : "empty";

  return (
    <RegistryGate>
      <Page
        wide
        title="Issue a transcript"
        intro="The PDF is sealed in your browser to the receiving institution's registered post-quantum key, so only that institution can open it. Only the sealed file is stored; its fingerprint and your signature are recorded on QoreChain."
      >
        {!address ? (
          <NeedsWallet>Connect QoreX with your registrar account to issue transcripts.</NeedsWallet>
        ) : accredited === false ? (
          <div className="card-tint">
            <p className="flex items-start gap-2 text-base font-semibold">
              <CircleX className="mt-0.5 h-5 w-5 shrink-0 text-bad" aria-hidden="true" />
              This account isn't accredited yet, so the registry would refuse it. Send this address to the accrediting body:
            </p>
            <p className="mt-3 text-sm">
              <AddressFull address={address} copy />
            </p>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm font-semibold text-genuine">
            <CircleCheck className="h-5 w-5" aria-hidden="true" />
            {accredited === undefined ? "Reading your accreditation…" : "This account is accredited."}
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <div className="space-y-6">
            <FormStep n={1} title="Recipient institution">
              <label htmlFor="recipient" className="field-label">
                Receiving institution's address
              </label>
              <input
                id="recipient"
                type="text"
                className="input mono"
                autoComplete="off"
                spellCheck={false}
                value={recipientInput}
                onChange={(e) => {
                  setRecipientInput(e.target.value);
                  setCard({ state: "idle" });
                }}
                placeholder="0x… or qor1…"
              />
              {recipient && (
                <div className="mt-3 text-sm">
                  <AddressFull address={recipient} />
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className="btn btn-quiet btn-sm" disabled={!recipient || card.state === "loading"} onClick={() => void findCard()}>
                  {card.state === "loading" ? "Finding…" : "Find its card"}
                </button>
                {card.state === "found" && (
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-genuine">
                    <CircleCheck className="h-5 w-5" aria-hidden="true" />
                    Card published, found in block {card.block.toString()}
                  </span>
                )}
              </div>
              {card.state === "problem" && <Notice tone="bad">{card.message}</Notice>}
            </FormStep>

            <FormStep n={2} title="Transcript PDF">
              <FilePicker
                label="Choose the transcript PDF (up to 5 MB)"
                chosen={pdf ? { name: pdf.name, size: pdf.bytes.length } : undefined}
                onPdf={(dropped) => {
                  setPdf(dropped);
                  setError(undefined);
                }}
                onRefused={(message) => {
                  setPdf(undefined);
                  setError(message);
                }}
              />
              {pdf && <p className="help mt-2">Fingerprint ready. It was made in this browser; the PDF is not uploaded.</p>}
            </FormStep>

            <FormStep n={3} title="Seal and record">
              <button type="button" className="btn btn-primary" disabled={!address || !!reason || stepper.running || !!issued} onClick={() => setConfirming(true)}>
                Seal and record…
              </button>
              {reason && <p className="help mt-3">{reason}</p>}
              {error && (
                <Notice tone="bad">
                  {error} <strong>Nothing was recorded.</strong>
                </Notice>
              )}
            </FormStep>
          </div>

          <div className="space-y-6">
            <EnvelopeCard
              status={envelopeStatus}
              to={recipient}
              from={address}
              accredited={accredited === true}
              cardPublished={card.state === "found"}
              issuedAt={issued?.issuedAt}
              sealedBytes={issued?.envelopeBytes}
              note={stepper.running ? "Recording now…" : undefined}
            />
            {stepper.started && <SigningSteps defs={STEPS} state={stepper.state} doneNote="Recorded on QoreChain." />}
            {issued && (
              <div className="card border-genuine bg-genuine-tint">
                <h2 className="!text-3xl text-genuine">Recorded on QoreChain</h2>
                <p className="mt-2 text-base">
                  Sealed file: {formatSize(issued.envelopeBytes)}, sealed in {issued.sealMs} ms. Only the institution's key file can open it.
                </p>
                <p className="mono mt-3 break-all text-xs text-muted">Transaction {issued.tx}</p>
                <p className="mt-2 text-sm">
                  <a href={EXPLORER} target="_blank" rel="noreferrer">
                    Open the QoreChain explorer<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </p>
                <button type="button" className="btn btn-quiet mt-4" onClick={startOver}>
                  Issue another
                </button>
              </div>
            )}
          </div>
        </div>
      </Page>

      <ConfirmDialog
        open={confirming}
        title="Seal and record this transcript?"
        confirmLabel="Seal and record"
        cancelLabel="Go back"
        onConfirm={() => void issue()}
        onCancel={() => setConfirming(false)}
      >
        {recipient && (
          <p>
            <strong>To:</strong> <AddressFull address={recipient} />
          </p>
        )}
        {pdf && (
          <p>
            <strong>File:</strong> {pdf.name} · {formatSize(pdf.bytes.length)}
          </p>
        )}
        <p>
          Only this institution's key file can open it. The fingerprint is recorded on QoreChain for anyone to check, and this exact PDF can't be
          issued again.
        </p>
      </ConfirmDialog>
    </RegistryGate>
  );
}
