import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";

import { accreditText } from "../src/features/accredit/accreditText.js";
import { fileHash, issueText, newNonce, revokeText } from "../src/features/issue/issueText.js";

const vectors = JSON.parse(readFileSync(new URL("../../contracts/test/vectors/texts.json", import.meta.url), "utf8")) as {
  registry: Address;
  accredit: { registrar: Address; nonce: string; text: string };
  issue: { docHash: Hex; recipient: Address; envelopeHash: Hex; nonce: string; text: string };
  revoke: { docHash: Hex; nonce: string; text: string };
};

describe("signed texts", () => {
  it("builds the accredit text of the shared vector", () => {
    const { registrar, nonce, text } = vectors.accredit;
    expect(accreditText(vectors.registry, registrar, BigInt(nonce))).toBe(text);
  });

  it("builds the issue text of the shared vector, lowercasing hashes and addresses", () => {
    const { docHash, recipient, envelopeHash, nonce, text } = vectors.issue;
    expect(issueText(vectors.registry, docHash, recipient, envelopeHash, BigInt(nonce))).toBe(text);
  });

  it("builds the revoke text of the shared vector", () => {
    const { docHash, nonce, text } = vectors.revoke;
    expect(revokeText(vectors.registry, docHash, BigInt(nonce))).toBe(text);
  });

  it("refuses a malformed hash instead of signing it", () => {
    expect(() => revokeText(vectors.registry, "0x1234" as Hex, 1n)).toThrow();
  });

  it("hashes bytes with keccak256", () => {
    expect(fileHash(new TextEncoder().encode("abc"))).toBe("0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45");
  });

  it("makes distinct 64-bit nonces", () => {
    const nonces = new Set(Array.from({ length: 50 }, newNonce));
    expect(nonces.size).toBe(50);
    for (const n of nonces) expect(n < 2n ** 64n && n >= 0n).toBe(true);
  });
});
