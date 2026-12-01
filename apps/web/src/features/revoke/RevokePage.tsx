import { qorechainTestnet } from "@qorechain/evm";
import { signText } from "bowline";
import { useState } from "react";
import { isAddressEqual, type Hex } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";

import { signingDeadline } from "../../chain/freshness.js";
import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { Notice } from "../../ui/Notice.js";
import { refusalFor } from "../../ui/refusals.js";
import { readStatus, StatusNotice, type DroppedPdf, type TranscriptStatus } from "../checker/CheckerPage.js";
import { FilePicker } from "../../ui/FilePicker.js";
import { newNonce, revokeText } from "../issue/issueText.js";

export function RevokePage() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const { writeContractAsync } = useWriteContract();
  const [pdf, setPdf] = useState<DroppedPdf>();
  const [status, setStatus] = useState<TranscriptStatus>();
  const [step, setStep] = useState<string>();
  const [done, setDone] = useState<Hex>();
  const [error, setError] = useState<string>();

  const load = async (dropped: DroppedPdf) => {
    setPdf(dropped);
    setDone(undefined);
    setError(undefined);
    try {
      setStatus(await readStatus(client!, dropped.docHash));
    } catch (e) {
      setError(refusalFor(e));
    }
  };

  const revoke = async () => {
    setError(undefined);
    try {
      if (!REGISTRY_ADDRESS || !client || !address || !pdf) throw new Error("Connect QoreX on the testnet first.");
      const nonce = newNonce();
      const deadline = await signingDeadline(client);
      setStep("Sign the revocation in QoreX…");
      const signed = await signText({ chainId: COSMOS_CHAIN_ID, signer: address, text: revokeText(REGISTRY_ADDRESS, address, pdf.docHash, nonce, deadline) });
      setStep("Checking the signature on QoreChain…");
      const call = { address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "revoke", args: [pdf.docHash, nonce, deadline, signed.pqSignatureHex] } as const;
      await client.simulateContract({ ...call, account: address });
      setStep("Approve the transaction in QoreX…");
      const hash = await writeContractAsync({ ...call, chainId: qorechainTestnet.id });
      setStep("Waiting for the block…");
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The transaction was reverted, so nothing was recorded.");
      setDone(hash);
      setStatus(await readStatus(client, pdf.docHash));
    } catch (e) {
      setError(refusalFor(e));
    } finally {
      setStep(undefined);
    }
  };

  const isIssuer = !!address && status?.issuer !== undefined && isAddressEqual(address, status.issuer);
  return (
    <section>
      <h1>Revoke a transcript</h1>
      <p className="hint">Only the registrar who issued a transcript can revoke it, with a post-quantum signature. Checks then show it as revoked.</p>
      <FilePicker onPdf={load} onRefused={(message) => (setPdf(undefined), setStatus(undefined), setError(message))} label="Choose the transcript PDF you issued" />
      {status && <StatusNotice status={status} />}
      {status?.state === "genuine" && address && !isIssuer && (
        <Notice tone="warn">The connected account didn't issue this transcript, so the registry will refuse to revoke it.</Notice>
      )}
      <button type="button" disabled={!address || status?.state !== "genuine" || !!step} onClick={revoke}>
        Sign and revoke
      </button>
      {step && <Notice>{step}</Notice>}
      {done && <Notice tone="ok">Revoked. Transaction <code>{done}</code></Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
    </section>
  );
}
