import { qorechainTestnet } from "@qorechain/evm";
import { useState, type ChangeEvent, type DragEvent } from "react";
import type { Address, Hex } from "viem";
import { usePublicClient } from "wagmi";

import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { formatDate, refusalFor, revokedMessage } from "../../ui/refusals.js";
import { fileHash } from "../issue/issueText.js";

export interface DroppedPdf {
  name: string;
  bytes: Uint8Array;
  docHash: Hex;
}

/** A drop zone that reads a PDF into memory and hashes it. Nothing leaves the browser. */
export function PdfDrop({ onFile, label = "Drop a transcript PDF here, or choose one" }: { onFile: (pdf: DroppedPdf) => void; label?: string }) {
  const read = async (file: File | undefined) => {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    onFile({ name: file.name, bytes, docHash: fileHash(bytes) });
  };
  return (
    <label className="drop" onDragOver={(e: DragEvent) => e.preventDefault()} onDrop={(e: DragEvent) => (e.preventDefault(), read(e.dataTransfer.files[0]))}>
      {label}
      <input type="file" accept="application/pdf,.pdf" hidden onChange={(e: ChangeEvent<HTMLInputElement>) => read(e.target.files?.[0])} />
    </label>
  );
}

export interface TranscriptStatus {
  state: "unknown" | "genuine" | "revoked";
  issuer?: Address;
  issuedAt?: Date;
  revokedAt?: Date;
  issuerAccredited?: boolean;
}

/** Reads `status(docHash)` and whether the issuer is accredited. */
export async function readStatus(client: NonNullable<ReturnType<typeof usePublicClient>>, docHash: Hex): Promise<TranscriptStatus> {
  if (!REGISTRY_ADDRESS) throw new Error("The registry isn't deployed yet.");
  const [state, issuer, issuedAt, revokedAt] = await client.readContract({
    address: REGISTRY_ADDRESS,
    abi: REGISTRY_ABI,
    functionName: "status",
    args: [docHash],
  });
  if (state === 0) return { state: "unknown" };
  const issuerAccredited = await client.readContract({ address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "accredited", args: [issuer] });
  return {
    state: state === 2 ? "revoked" : "genuine",
    issuer,
    issuedAt: new Date(Number(issuedAt) * 1000),
    revokedAt: revokedAt > 0n ? new Date(Number(revokedAt) * 1000) : undefined,
    issuerAccredited,
  };
}

export function StatusNotice({ status }: { status: TranscriptStatus }) {
  if (status.state === "unknown") {
    return <Notice tone="warn">Unknown: no transcript with this fingerprint was issued through Testamur. The file may have been changed.</Notice>;
  }
  if (status.state === "revoked") return <Notice tone="bad">{revokedMessage(status.revokedAt!)}</Notice>;
  return (
    <Notice tone="ok">
      Genuine: issued by <AddressFull address={status.issuer!} />, {status.issuerAccredited ? "accredited" : "not accredited"}, on{" "}
      {formatDate(status.issuedAt!)}.
    </Notice>
  );
}

export function CheckerPage() {
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const [pdf, setPdf] = useState<DroppedPdf>();
  const [status, setStatus] = useState<TranscriptStatus>();
  const [error, setError] = useState<string>();

  const check = async (dropped: DroppedPdf) => {
    setPdf(dropped);
    setStatus(undefined);
    setError(undefined);
    try {
      setStatus(await readStatus(client!, dropped.docHash));
    } catch (e) {
      setError(refusalFor(e));
    }
  };

  return (
    <section>
      <h1>Check a transcript</h1>
      <p className="hint">
        Anyone can check a copy. The PDF is hashed in your browser and only its fingerprint is looked up on QoreChain; the file
        itself is never uploaded.
      </p>
      <PdfDrop onFile={check} />
      {pdf && (
        <p className="hint">
          {pdf.name}: fingerprint <code>{pdf.docHash}</code>
        </p>
      )}
      {status && <StatusNotice status={status} />}
      {error && <Notice tone="bad">{error}</Notice>}
    </section>
  );
}
