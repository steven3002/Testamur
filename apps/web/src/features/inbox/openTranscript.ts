import { openWithKeyFile, type SealKeyFile } from "bowline/seal";
import type { Address, Hex } from "viem";

import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { REFUSALS } from "../../ui/refusals.js";
import { MAX_PDF_BYTES, SEAL_PURPOSE, fileHash } from "../issue/issueText.js";
import { MAX_ENVELOPE_BYTES } from "../issue/uploadEnvelope.js";
import { assertStorageUrl } from "./storageUrl.js";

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

/**
 * Downloads a sealed file from a trusted storage address, without cookies or a referrer and without following
 * redirects. Reading stops as soon as the file is larger than a sealed 5 MB transcript, so a hostile or broken
 * server can't fill the browser's memory.
 */
export const downloadEnvelope: FetchEnvelope = async (url) => {
  const target = assertStorageUrl(url).href;
  const res = await fetch(target, { redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error(`The sealed file couldn't be downloaded (HTTP ${res.status}).`);
  const declared = Number(res.headers.get("content-length") ?? Number.NaN);
  const limit = Number.isFinite(declared) ? Math.min(declared, MAX_ENVELOPE_BYTES) : MAX_ENVELOPE_BYTES;
  if (declared > MAX_ENVELOPE_BYTES) throw new Error(REFUSALS.tooBig);
  const reader = res.body?.getReader();
  if (!reader) throw new Error("The sealed file couldn't be downloaded.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw new Error(REFUSALS.tooBig);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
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
  assertStorageUrl(record.storageURI);
  const envelope = await fetchEnvelope(record.storageURI);
  if (fileHash(envelope) !== record.envelopeHash.toLowerCase()) throw new Error(REFUSALS.notForYou);
  const pdf = openWithKeyFile({ chainId: COSMOS_CHAIN_ID, purpose: SEAL_PURPOSE, envelope, keyFile, maxBytes: MAX_PDF_BYTES });
  if (fileHash(pdf) !== record.docHash.toLowerCase()) throw new Error(REFUSALS.notForYou);
  return pdf;
}
