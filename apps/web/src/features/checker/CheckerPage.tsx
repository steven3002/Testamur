import type { Address, Hex } from "viem";
import type { usePublicClient } from "wagmi";

import { latestFreshBlock } from "../../chain/freshness.js";
import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { REFUSALS, formatDate, revokedMessage, withdrawnMessage } from "../../ui/refusals.js";
import { MAX_PDF_BYTES, fileHash } from "../issue/issueText.js";

export interface DroppedPdf {
  name: string;
  bytes: Uint8Array;
  docHash: Hex;
}

/** Reads a dropped file and hashes it. A file over the transcript limit is refused before it is read. */
export async function readPdf(file: Pick<File, "name" | "size" | "arrayBuffer">): Promise<DroppedPdf> {
  if (file.size > MAX_PDF_BYTES) throw new Error(REFUSALS.tooBig);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > MAX_PDF_BYTES) throw new Error(REFUSALS.tooBig);
  return { name: file.name, bytes, docHash: fileHash(bytes) };
}

export interface TranscriptStatus {
  state: "unknown" | "genuine" | "revoked";
  issuer?: Address;
  issuedAt?: Date;
  revokedAt?: Date;
  issuerAccredited?: boolean;
  /** When the accrediting body withdrew the issuer's accreditation, if it did. */
  accreditationWithdrawnAt?: Date;
  /** The block the answer was read at, so a late or stale answer can be told apart. */
  checkedBlock?: bigint;
}

/** Reads `status(docHash)` and whether the issuer is accredited, refusing to answer from a stale chain. */
export async function readStatus(client: Pick<NonNullable<ReturnType<typeof usePublicClient>>, "getBlock" | "readContract">, docHash: Hex): Promise<TranscriptStatus> {
  if (!REGISTRY_ADDRESS) throw new Error("The registry isn't deployed yet.");
  const checkedBlock = await latestFreshBlock(client);
  const [state, issuer, issuedAt, revokedAt] = await client.readContract({
    address: REGISTRY_ADDRESS,
    abi: REGISTRY_ABI,
    functionName: "status",
    args: [docHash],
  });
  if (state === 0) return { state: "unknown", checkedBlock };
  const [issuerAccredited, withdrawnAt] = await Promise.all([
    client.readContract({ address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "accredited", args: [issuer] }),
    client.readContract({ address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "withdrawnAt", args: [issuer] }),
  ]);
  return {
    state: state === 2 ? "revoked" : "genuine",
    issuer,
    issuedAt: new Date(Number(issuedAt) * 1000),
    revokedAt: revokedAt > 0n ? new Date(Number(revokedAt) * 1000) : undefined,
    issuerAccredited,
    accreditationWithdrawnAt: withdrawnAt > 0n ? new Date(Number(withdrawnAt) * 1000) : undefined,
    checkedBlock,
  };
}

export function StatusNotice({ status }: { status: TranscriptStatus }) {
  const checked = status.checkedBlock !== undefined && <small className="hint"> Checked at block {status.checkedBlock.toString()}.</small>;
  if (status.state === "unknown") {
    return (
      <Notice tone="warn">
        Unknown: no transcript with this fingerprint was issued through Testamur. The file may have been changed.{checked}
      </Notice>
    );
  }
  if (status.state === "revoked") {
    return (
      <Notice tone="bad">
        {revokedMessage(status.revokedAt!)}
        {checked}
      </Notice>
    );
  }
  if (!status.issuerAccredited && status.accreditationWithdrawnAt) {
    return (
      <Notice tone="warn">
        {withdrawnMessage(status.issuedAt!, status.accreditationWithdrawnAt)} Issued by <AddressFull address={status.issuer!} />.{checked}
      </Notice>
    );
  }
  return (
    <Notice tone="ok">
      Genuine: issued by <AddressFull address={status.issuer!} />, {status.issuerAccredited ? "accredited" : "not accredited"}, on{" "}
      {formatDate(status.issuedAt!)}.{checked}
    </Notice>
  );
}
