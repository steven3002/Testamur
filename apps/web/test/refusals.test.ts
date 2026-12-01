import { QorexError } from "bowline";
import { NOT_FOR_YOU_MESSAGE, QoreSealError } from "bowline/seal";
import { describe, expect, it } from "vitest";
import { BaseError, ContractFunctionExecutionError, ContractFunctionRevertedError, encodeErrorResult } from "viem";

import { REGISTRY_ABI } from "../src/chain/generated/contracts.js";
import { MAX_ENVELOPE_BYTES, decodeAuthorisation, encodeAuthorisation, envelopePathname } from "../src/features/issue/uploadEnvelope.js";
import { CARD_UNREAD, REFUSALS, refusalFor, revertName, revokedMessage } from "../src/ui/refusals.js";

function reverted(errorName: string, args?: readonly unknown[]): Error {
  const data = encodeErrorResult({ abi: REGISTRY_ABI, errorName, args } as Parameters<typeof encodeErrorResult>[0]);
  const cause = new ContractFunctionRevertedError({ abi: REGISTRY_ABI, data, functionName: "issue" });
  return new ContractFunctionExecutionError(cause, { abi: REGISTRY_ABI, functionName: "issue", args: [] });
}

const ARGS: Record<string, readonly unknown[]> = {
  NonceUsed: [1n],
  Expired: [1733003600n],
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

  it("maps card and sealing errors to the flow's messages", () => {
    const card = (reason: string) => new QoreSealError("CARD_INVALID", "card", { reason });
    expect(refusalFor(card("not-published"))).toBe(REFUSALS.noCard);
    expect(refusalFor(card("not-found"))).toBe(CARD_UNREAD);
    expect(refusalFor(new QoreSealError("KEM_KEY_NOT_REGISTERED", "no key"))).toBe(REFUSALS.noCard);
    expect(refusalFor(card("hash-mismatch"))).toBe(REFUSALS.cardMismatch);
    expect(refusalFor(card("other-account"))).toBe(REFUSALS.cardMismatch);
    expect(refusalFor(new QoreSealError("CARD_INVALID", "the card signature does not verify"))).toBe(REFUSALS.cardMismatch);
    for (const code of ["NOT_A_RECIPIENT", "DECRYPTION_FAILED", "MALFORMED_ENVELOPE"] as const) {
      expect(refusalFor(new QoreSealError(code, "x")), code).toBe(REFUSALS.notForYou);
    }
    expect(NOT_FOR_YOU_MESSAGE).toBe(REFUSALS.notForYou);
  });
});

describe("upload approval", () => {
  const auth = {
    registrar: "0x228bFAE0323574366FAa65bbD4BC7f860B3488E8",
    docHash: `0x${"ab".repeat(32)}`,
    recipient: "0xc6f31E6F3012bfEb958Bfd509d08376bF9DEa6Fc",
    envelopeHash: `0x${"cd".repeat(32)}`,
    nonce: 18446744073709551615n,
    deadline: 1733003600n,
    signature: "0x0102",
  } as const;

  it("round-trips the registrar's signed issue approval", () => {
    expect(decodeAuthorisation(encodeAuthorisation(auth))).toEqual(auth);
    expect(envelopePathname(auth.docHash)).toBe(`sealed/0x${"ab".repeat(32)}.qseal`);
  });

  it("refuses a missing, malformed or incomplete approval", () => {
    const refused = /doesn't carry a valid issue approval/;
    expect(() => decodeAuthorisation(null)).toThrow(refused);
    expect(() => decodeAuthorisation("not json")).toThrow(refused);
    const wire = { ...auth, nonce: "1", deadline: "1733003600" };
    expect(() => decodeAuthorisation(JSON.stringify({ ...wire, docHash: "0x12" }))).toThrow(refused);
    expect(() => decodeAuthorisation(JSON.stringify({ ...wire, nonce: "-1" }))).toThrow(refused);
    expect(() => decodeAuthorisation(JSON.stringify({ ...wire, registrar: "qor1…" }))).toThrow(refused);
    expect(() => decodeAuthorisation(JSON.stringify({ ...wire, deadline: undefined }))).toThrow(refused);
    expect(() => decodeAuthorisation(JSON.stringify({ ...wire, deadline: "-5" }))).toThrow(refused);
  });

  it("caps the store at a 5 MB transcript sealed to one recipient", () => {
    expect(MAX_ENVELOPE_BYTES).toBe(5 * 1024 * 1024 + 56 + 1664);
  });
});
