import { approvalText } from "bowline";
import type { Address } from "viem";

import { APP_VERSION } from "../issue/issueText.js";

export function accreditText(registry: Address, registrar: Address, nonce: bigint): string {
  return approvalText(APP_VERSION, "accredit", [
    { kind: "address", value: registry },
    { kind: "address", value: registrar },
    { kind: "uint256", value: nonce },
  ]);
}
