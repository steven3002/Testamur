import { openWithKeyFile, type SealKeyFile } from "bowline/seal";
import type { Address, Hex } from "viem";

import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { REFUSALS } from "../../ui/refusals.js";
import { MAX_PDF_BYTES, SEAL_PURPOSE, fileHash } from "../issue/issueText.js";
import { MAX_ENVELOPE_BYTES } from "../issue/uploadEnvelope.js";

/** One `Issued` event from the registry. */
export interface IssuedRecord {
  docHash: Hex;
  issuer: Address;
  recipient: Address;
  storageURI: string;
  envelopeHash: Hex;
  blockNumber: bigint;
}

export type FetchEnvelope = (url: string) => Promise<Uint8Array>;

/** Downloads a sealed file, refusing anything larger than a sealed 5 MB transcript. */
export const downloadEnvelope: FetchEnvelope = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`The sealed file couldn't be downloaded (HTTP ${res.status}).`);
  const declared = Number(res.headers.get("content-length") ?? "0");
  if (declared > MAX_ENVELOPE_BYTES) throw new Error(REFUSALS.tooBig);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_ENVELOPE_BYTES) throw new Error(REFUSALS.tooBig);
  return bytes;
};

/**
 * Opens a transcript for the institution holding the key file, and proves it is the one recorded:
 * the downloaded file must hash to the recorded `envelopeHash`, and the PDF inside to `docHash`.
 * Any mismatch, or a key file the envelope wasn't sealed to, is refused with the same message.
 */
export async function openTranscript(
  record: Pick<IssuedRecord, "docHash" | "storageURI" | "envelopeHash">,
  keyFile: SealKeyFile | string,
  fetchEnvelope: FetchEnvelope = downloadEnvelope,
): Promise<Uint8Array> {
  const envelope = await fetchEnvelope(record.storageURI);
  if (fileHash(envelope) !== record.envelopeHash.toLowerCase()) throw new Error(REFUSALS.notForYou);
  const pdf = openWithKeyFile({ chainId: COSMOS_CHAIN_ID, purpose: SEAL_PURPOSE, envelope, keyFile, maxBytes: MAX_PDF_BYTES });
  if (fileHash(pdf) !== record.docHash.toLowerCase()) throw new Error(REFUSALS.notForYou);
  return pdf;
}
