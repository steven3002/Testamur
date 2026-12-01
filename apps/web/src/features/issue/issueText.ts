import { approvalText } from "bowline";
import { keccak256, type Address, type Hex } from "viem";

export const APP_VERSION = "testamur-v1";

/** The purpose every Testamur envelope is sealed for; it opens only in Testamur. */
export const SEAL_PURPOSE = "testamur/v1";

/** The largest transcript PDF the registrar console accepts. */
export const MAX_PDF_BYTES = 5 * 1024 * 1024;

/** `docHash` and `envelopeHash`: keccak256 of the file's bytes. */
export function fileHash(bytes: Uint8Array): Hex {
  return keccak256(bytes);
}

/** A fresh random 64-bit nonce for one signed text. */
export function newNonce(): bigint {
  const words = crypto.getRandomValues(new Uint32Array(2));
  return (BigInt(words[0]) << 32n) | BigInt(words[1]);
}

/** What the registrar signs to issue a transcript: app, chain, registry, signer, document, recipient, sealed file, nonce and deadline. */
export function issueText(
  registry: Address,
  signer: Address,
  docHash: Hex,
  recipient: Address,
  envelopeHash: Hex,
  nonce: bigint,
  deadline: bigint,
): string {
  return approvalText(APP_VERSION, "issue", [
    { kind: "address", value: registry },
    { kind: "address", value: signer },
    { kind: "bytes32", value: docHash },
    { kind: "address", value: recipient },
    { kind: "bytes32", value: envelopeHash },
    { kind: "uint256", value: nonce },
    { kind: "uint256", value: deadline },
  ]);
}

/** What the issuing registrar signs to revoke a transcript. */
export function revokeText(registry: Address, signer: Address, docHash: Hex, nonce: bigint, deadline: bigint): string {
  return approvalText(APP_VERSION, "revoke", [
    { kind: "address", value: registry },
    { kind: "address", value: signer },
    { kind: "bytes32", value: docHash },
    { kind: "uint256", value: nonce },
    { kind: "uint256", value: deadline },
  ]);
}
