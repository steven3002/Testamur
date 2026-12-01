import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";

import { accreditText, withdrawText } from "../src/features/accredit/accreditText.js";
import { fileHash, issueText, newNonce, revokeText } from "../src/features/issue/issueText.js";

const vectors = JSON.parse(readFileSync(new URL("../../contracts/test/vectors/texts.json", import.meta.url), "utf8")) as {
  registry: Address;
  signer: Address;
  accredit: { registrar: Address; nonce: string; deadline: string; text: string };
  withdraw: { registrar: Address; nonce: string; deadline: string; text: string };
  issue: { docHash: Hex; recipient: Address; envelopeHash: Hex; nonce: string; deadline: string; text: string };
  revoke: { docHash: Hex; nonce: string; deadline: string; text: string };
};

describe("signed texts", () => {
  const { registry, signer } = vectors;

  it("builds the accredit text of the shared vector", () => {
    const { registrar, nonce, deadline, text } = vectors.accredit;
    expect(accreditText(registry, signer, registrar, BigInt(nonce), BigInt(deadline))).toBe(text);
  });

  it("builds the withdraw text of the shared vector", () => {
    const { registrar, nonce, deadline, text } = vectors.withdraw;
    expect(withdrawText(registry, signer, registrar, BigInt(nonce), BigInt(deadline))).toBe(text);
  });

  it("builds the issue text of the shared vector, lowercasing hashes and addresses", () => {
    const { docHash, recipient, envelopeHash, nonce, deadline, text } = vectors.issue;
    expect(issueText(registry, signer, docHash, recipient, envelopeHash, BigInt(nonce), BigInt(deadline))).toBe(text);
  });

  it("builds the revoke text of the shared vector", () => {
    const { docHash, nonce, deadline, text } = vectors.revoke;
    expect(revokeText(registry, signer, docHash, BigInt(nonce), BigInt(deadline))).toBe(text);
  });

  it("names the app, action, chain, registry, signer, nonce and deadline in every text", () => {
    for (const { text } of [vectors.accredit, vectors.withdraw, vectors.issue, vectors.revoke]) {
      const fields = text.split("|");
      expect(fields.slice(0, 5)).toEqual(["testamur-v1", fields[1], "9800", registry.toLowerCase(), signer.toLowerCase()]);
      expect(fields.at(-1)).toBe("1733003600");
    }
  });

  it("changes the text when the signer, nonce or deadline changes", () => {
    const { registrar, nonce, deadline } = vectors.accredit;
    const base = accreditText(registry, signer, registrar, BigInt(nonce), BigInt(deadline));
    expect(accreditText(registry, registrar, registrar, BigInt(nonce), BigInt(deadline))).not.toBe(base);
    expect(accreditText(registry, signer, registrar, BigInt(nonce) + 1n, BigInt(deadline))).not.toBe(base);
    expect(accreditText(registry, signer, registrar, BigInt(nonce), BigInt(deadline) + 1n)).not.toBe(base);
  });

  it("refuses a malformed hash instead of signing it", () => {
    expect(() => revokeText(registry, signer, "0x1234" as Hex, 1n, 1n)).toThrow();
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
