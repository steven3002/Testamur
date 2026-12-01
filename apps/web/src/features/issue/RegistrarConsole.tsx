import { qorechainTestnet } from "@qorechain/evm";
import { evmAddress, nativeAddress, signText } from "bowline";
import { sealTo } from "bowline/seal";
import { useState } from "react";
import type { Address, Hex } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";

import { signingDeadline } from "../../chain/freshness.js";
import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID, REST } from "../../chain/rest.js";
import { Notice } from "../../ui/Notice.js";
import { REFUSALS, refusalFor } from "../../ui/refusals.js";
import { readCard } from "../cards/readCard.js";
import type { DroppedPdf } from "../checker/CheckerPage.js";
import { FilePicker } from "../../ui/FilePicker.js";
import { MAX_PDF_BYTES, SEAL_PURPOSE, fileHash, issueText, newNonce } from "./issueText.js";
import { uploadEnvelope } from "./uploadEnvelope.js";

interface Issued {
  docHash: Hex;
  storageURI: string;
  envelopeBytes: number;
  sealMs: number;
  tx: Hex;
}

/** The registrar seals a transcript to the receiving institution's registered key and records it. */
export function RegistrarConsole() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const { writeContractAsync } = useWriteContract();
  const [recipientInput, setRecipientInput] = useState("");
  const [pdf, setPdf] = useState<DroppedPdf>();
  const [step, setStep] = useState<string>();
  const [issued, setIssued] = useState<Issued>();
  const [error, setError] = useState<string>();

  const issue = async () => {
    setError(undefined);
    setIssued(undefined);
    try {
      if (!REGISTRY_ADDRESS || !client || !address || !pdf) throw new Error("Connect QoreX on the testnet and choose a PDF first.");
      const registry = REGISTRY_ADDRESS;
      let recipient: Address;
      try {
        recipient = evmAddress(recipientInput.trim()) as Address;
      } catch {
        throw new Error("Enter the receiving institution's address, as 0x… or qor1….");
      }
      if (pdf.bytes.length > MAX_PDF_BYTES) throw new Error(REFUSALS.tooBig);
      const accredited = await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "accredited", args: [address] });
      if (!accredited) throw new Error(REFUSALS.notAccredited);
      const [state] = await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "status", args: [pdf.docHash] });
      if (state !== 0) throw new Error(REFUSALS.alreadyIssued);

      setStep("Finding the institution's encryption card…");
      const { card } = await readCard(client, registry, recipient);
      setStep("Sealing the transcript in your browser…");
      const started = performance.now();
      const envelope = await sealTo({
        rest: REST,
        chainId: COSMOS_CHAIN_ID,
        purpose: SEAL_PURPOSE,
        recipients: [{ address: nativeAddress(recipient), card }],
        plaintext: pdf.bytes,
        maxBytes: MAX_PDF_BYTES,
      });
      const sealMs = Math.round(performance.now() - started);
      const envelopeHash = fileHash(envelope);
      const nonce = newNonce();
      const deadline = await signingDeadline(client);

      setStep("Sign the issue in QoreX…");
      const signed = await signText({ chainId: COSMOS_CHAIN_ID, signer: address, text: issueText(registry, address, pdf.docHash, recipient, envelopeHash, nonce, deadline) });
      const signature = signed.pqSignatureHex;
      const call = (storageURI: string) =>
        ({ address: registry, abi: REGISTRY_ABI, functionName: "issue", args: [pdf.docHash, recipient, storageURI, envelopeHash, nonce, deadline, signature] }) as const;
      await client.simulateContract({ ...call(""), account: address });

      setStep("Uploading the sealed file (ciphertext only)…");
      const storageURI = await uploadEnvelope(envelope, { registrar: address, docHash: pdf.docHash, recipient, envelopeHash, nonce, deadline, signature });
      setStep("Approve the transaction in QoreX…");
      const tx = await writeContractAsync({ ...call(storageURI), chainId: qorechainTestnet.id });
      setStep("Waiting for the block…");
      const receipt = await client.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction was reverted, so the transcript wasn't recorded.");
      setIssued({ docHash: pdf.docHash, storageURI, envelopeBytes: envelope.length, sealMs, tx });
    } catch (e) {
      setError(refusalFor(e));
    } finally {
      setStep(undefined);
    }
  };

  if (!REGISTRY_ADDRESS) return <Notice tone="warn">The registry isn't deployed yet.</Notice>;
  return (
    <section>
      <h1>Issue a transcript</h1>
      <p className="hint">
        The PDF is sealed in your browser to the receiving institution's registered post-quantum key, so only that institution can open
        it. Only the sealed file is stored; its fingerprint and your signature are recorded on QoreChain.
      </p>
      <label htmlFor="recipient">Receiving institution's address</label>
      <input id="recipient" type="text" value={recipientInput} onChange={(e) => setRecipientInput(e.target.value)} placeholder="0x… or qor1…" />
      <FilePicker onPdf={(dropped) => (setPdf(dropped), setError(undefined))} onRefused={(message) => (setPdf(undefined), setError(message))} label="Choose the transcript PDF (up to 5 MB)" />
      {pdf && (
        <p className="hint">
          {pdf.name}: {pdf.bytes.length.toLocaleString("en-GB")} bytes, fingerprint <code>{pdf.docHash}</code>
        </p>
      )}
      <button type="button" disabled={!address || !pdf || !recipientInput || !!step} onClick={issue}>
        Seal, sign and issue
      </button>
      {step && <Notice>{step}</Notice>}
      {issued && (
        <Notice tone="ok">
          Issued. Sealed file: {issued.envelopeBytes.toLocaleString("en-GB")} bytes, sealed in {issued.sealMs} ms, stored at{" "}
          <code>{issued.storageURI}</code>. Transaction <code>{issued.tx}</code>
        </Notice>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
    </section>
  );
}
