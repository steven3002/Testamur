import { approvalText } from "bowline";
import type { Address } from "viem";

import { APP_VERSION } from "../issue/issueText.js";

/** What the accrediting body signs to accredit `registrar`. The text names the app, chain, registry, signer, registrar, nonce and deadline. */
export function accreditText(registry: Address, signer: Address, registrar: Address, nonce: bigint, deadline: bigint): string {
  return approvalText(APP_VERSION, "accredit", [
    { kind: "address", value: registry },
    { kind: "address", value: signer },
    { kind: "address", value: registrar },
    { kind: "uint256", value: nonce },
    { kind: "uint256", value: deadline },
  ]);
}

/** What the accrediting body signs to end `registrar`'s accreditation. */
export function withdrawText(registry: Address, signer: Address, registrar: Address, nonce: bigint, deadline: bigint): string {
  return approvalText(APP_VERSION, "withdraw", [
    { kind: "address", value: registry },
    { kind: "address", value: signer },
    { kind: "address", value: registrar },
    { kind: "uint256", value: nonce },
    { kind: "uint256", value: deadline },
  ]);
}
