import { upload } from "@vercel/blob/client";
import { envelopeSize } from "bowline/seal";
import { isAddress, isHex, type Address, type Hex } from "viem";

import { REFUSALS } from "../../ui/refusals.js";
import { assertStorageUrl } from "../inbox/storageUrl.js";
import { MAX_PDF_BYTES } from "./issueText.js";

/** The route that hands out upload tokens for the public sealed-file store. */
export const UPLOAD_ROUTE = "/api/upload";

/** The largest envelope the store accepts: a maximum-size PDF sealed to one recipient. */
export const MAX_ENVELOPE_BYTES = envelopeSize({ recipients: 1, plaintextLength: MAX_PDF_BYTES });

/**
 * The registrar's signed issue approval. The upload route checks it with the registry before it
 * hands out a token, so only an accredited registrar holding a valid signature can store a file.
 */
export interface UploadAuthorisation {
  registrar: Address;
  docHash: Hex;
  recipient: Address;
  envelopeHash: Hex;
  nonce: bigint;
  deadline: bigint;
  signature: Hex;
}

export function envelopePathname(docHash: Hex): string {
  return `sealed/${docHash.toLowerCase()}.qseal`;
}

export function encodeAuthorisation(auth: UploadAuthorisation): string {
  return JSON.stringify({ ...auth, nonce: auth.nonce.toString(), deadline: auth.deadline.toString() });
}

export function decodeAuthorisation(payload: string | null): UploadAuthorisation {
  const refuse = () => new Error("The upload request doesn't carry a valid issue approval.");
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(payload ?? "") as Record<string, unknown>;
  } catch {
    throw refuse();
  }
  const { registrar, docHash, recipient, envelopeHash, nonce, deadline, signature } = raw;
  const isHash = (v: unknown): v is Hex => typeof v === "string" && isHex(v) && v.length === 66;
  if (
    typeof registrar !== "string" || !isAddress(registrar) ||
    typeof recipient !== "string" || !isAddress(recipient) ||
    !isHash(docHash) || !isHash(envelopeHash) ||
    typeof nonce !== "string" || !/^\d{1,78}$/.test(nonce) ||
    typeof deadline !== "string" || !/^\d{1,20}$/.test(deadline) ||
    typeof signature !== "string" || !isHex(signature)
  ) {
    throw refuse();
  }
  return { registrar, docHash, recipient, envelopeHash, nonce: BigInt(nonce), deadline: BigInt(deadline), signature };
}

/** Uploads a sealed transcript (ciphertext only) and returns its public URL. */
export async function uploadEnvelope(envelope: Uint8Array, auth: UploadAuthorisation): Promise<string> {
  if (envelope.length > MAX_ENVELOPE_BYTES) throw new Error(REFUSALS.tooBig);
  const blob = await upload(envelopePathname(auth.docHash), new Blob([new Uint8Array(envelope)], { type: "application/octet-stream" }), {
    access: "public",
    handleUploadUrl: UPLOAD_ROUTE,
    clientPayload: encodeAuthorisation(auth),
    contentType: "application/octet-stream",
  });
  assertStorageUrl(blob.url);
  return blob.url;
}
