import { QorexError } from "bowline";
import { describe, expect, it } from "vitest";
import { BaseError, ContractFunctionExecutionError, ContractFunctionRevertedError, encodeErrorResult } from "viem";

import { REGISTRY_ABI } from "../src/chain/generated/contracts.js";
import { REFUSALS, refusalFor, revertName, revokedMessage } from "../src/ui/refusals.js";

function reverted(errorName: string, args?: readonly unknown[]): Error {
  const data = encodeErrorResult({ abi: REGISTRY_ABI, errorName, args } as Parameters<typeof encodeErrorResult>[0]);
  const cause = new ContractFunctionRevertedError({ abi: REGISTRY_ABI, data, functionName: "issue" });
  return new ContractFunctionExecutionError(cause, { abi: REGISTRY_ABI, functionName: "issue", args: [] });
}

const ARGS: Record<string, readonly unknown[]> = {
  NonceUsed: [1n],
  BadSignatureLength: [1n],
  UnsupportedAlgorithm: [2],
  PrecompileInactive: ["0x0000000000000000000000000000000000000a02"],
  PrecompileCallFailed: ["0x0000000000000000000000000000000000000a01"],
  StringsInsufficientHexLength: [1n, 1n],
};

describe("refusals", () => {
  it("keeps flow section 5's messages word for word", () => {
    expect(REFUSALS).toEqual({
      noCard: "This institution hasn't published its encryption card yet.",
      cardMismatch: "This institution's card doesn't match its registered keys. It must publish a new card.",
      notAccredited: "This registrar isn't accredited, so the transcript wasn't recorded.",
      alreadyIssued: "This exact PDF has already been issued.",
      tooBig: "Transcripts can be up to 5 MB.",
      notForYou: "This file was changed or isn't for you.",
    });
    expect(revokedMessage(new Date(Date.UTC(2026, 11, 1, 9, 30)))).toBe("This transcript was revoked by its issuer on 1 December 2026 at 09:30 UTC.");
  });

  it("maps the registry's own refusals to the flow's messages", () => {
    expect(refusalFor(reverted("NoCard"))).toBe(REFUSALS.noCard);
    expect(refusalFor(reverted("NotAccredited"))).toBe(REFUSALS.notAccredited);
    expect(refusalFor(reverted("DocExists"))).toBe(REFUSALS.alreadyIssued);
  });

  it("gives every registry error a plain-English message", () => {
    const names = REGISTRY_ABI.filter((item) => item.type === "error").map((item) => item.name);
    for (const name of names.filter((n) => n !== "StringsInsufficientHexLength")) {
      const error = reverted(name, ARGS[name]);
      expect(revertName(error)).toBe(name);
      const message = refusalFor(error);
      expect(message, name).not.toMatch(/revert|0x|error/i);
      expect(message.endsWith("."), name).toBe(true);
    }
  });

  it("passes QoreX's plain-English errors through", () => {
    expect(refusalFor(new QorexError("You declined the signature in QoreX.", { code: 4001 }))).toBe("You declined the signature in QoreX.");
  });

  it("explains an EVM window refusal", () => {
    expect(refusalFor({ codespace: "pqc", code: 26 })).toMatch(/EVM window/);
  });

  it("explains a declined wallet request", () => {
    const declined = new BaseError("User rejected the request.", { cause: Object.assign(new Error("rejected"), { code: 4001 }) });
    expect(refusalFor(declined)).toBe("You declined the request in your wallet.");
  });
});
