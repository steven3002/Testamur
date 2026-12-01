import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { getAddress, toHex, type Address, type Hex } from "viem";
import { CARD, docOf, envOf, setup, texts } from "./helpers.js";

type StatusTuple = readonly [number, Address, bigint, bigint];

const vectors = JSON.parse(readFileSync(new URL("../vectors/texts.json", import.meta.url), "utf8")) as {
  registry: Address;
  signer: Address;
  accredit: { registrar: Address; nonce: string; deadline: string; text: string };
  withdraw: { registrar: Address; nonce: string; deadline: string; text: string };
  issue: { docHash: Hex; recipient: Address; envelopeHash: Hex; nonce: string; deadline: string; text: string };
  revoke: { docHash: Hex; nonce: string; deadline: string; text: string };
};

describe("TranscriptRegistry", async () => {
  it("builds the shared text vectors in TypeScript and in the contract", async () => {
    const { registry, at } = await setup();
    const local = (text: string) => text.replace(vectors.registry, at.toLowerCase());
    const { signer: s, registry: r } = vectors;
    const { accredit: a, withdraw: w, issue: i, revoke: v } = vectors;
    assert.equal(texts.accredit(r, s, a.registrar, BigInt(a.nonce), BigInt(a.deadline)), a.text);
    assert.equal(texts.withdraw(r, s, w.registrar, BigInt(w.nonce), BigInt(w.deadline)), w.text);
    assert.equal(texts.issue(r, s, i.docHash, i.recipient, i.envelopeHash, BigInt(i.nonce), BigInt(i.deadline)), i.text);
    assert.equal(texts.revoke(r, s, v.docHash, BigInt(v.nonce), BigInt(v.deadline)), v.text);
    // The contract builds the same text for the signer it is asked about, with its own address.
    assert.equal(await registry.read.accreditText([s, a.registrar, BigInt(a.nonce), BigInt(a.deadline)]), local(a.text));
    assert.equal(await registry.read.withdrawText([s, w.registrar, BigInt(w.nonce), BigInt(w.deadline)]), local(w.text));
    assert.equal(
      await registry.read.issueText([s, i.docHash, i.recipient, i.envelopeHash, BigInt(i.nonce), BigInt(i.deadline)]),
      local(i.text),
    );
    assert.equal(await registry.read.revokeText([s, v.docHash, BigInt(v.nonce), BigInt(v.deadline)]), local(v.text));
  });

  it("pins the body's possession-proven key at deployment", async () => {
    const { registry, body, bodyKey } = await setup();
    assert.equal(await registry.read.body(), getAddress(body.account.address));
    assert.equal(await registry.read.bodyKeyHash(), bodyKey.keyHash);
  });

  it("refuses to deploy for a body whose key lacks proof of possession", async () => {
    const { viem, body, bodyKey } = await setup();
    await bodyKey.setStatus({ possessionProven: false });
    await assert.rejects(viem.deployContract("TranscriptRegistry", [body.account.address]), /PossessionNotProven/);
  });

  it("accredits a registrar with the body's signature", async () => {
    const { viem, registry, registrar, accredit } = await setup();
    await viem.assertions.emitWithArgs(accredit(registrar), registry, "Accredited", [getAddress(registrar.account.address)]);
    assert.equal(await registry.read.accredited([registrar.account.address]), true);
  });

  it("refuses a forged accreditation", async () => {
    const { viem, registry, at, body, bodyKey, registrar, registrarKey, deadline } = await setup();
    const dl = await deadline();
    const text = texts.accredit(at, body.account.address, registrar.account.address, 1n, dl);
    const byRegistrar = await registrarKey.sign("qorechain-diana", text);
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, dl, byRegistrar.signatureHex], { account: registrar.account }),
      registry,
      "NotBody",
    );
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, dl, byRegistrar.signatureHex], { account: body.account }),
      registry,
      "BadSignature",
    );
    const other = await bodyKey.sign("qorechain-diana", texts.accredit(at, body.account.address, registrar.account.address, 2n, dl));
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, dl, other.signatureHex], { account: body.account }),
      registry,
      "BadSignature",
    );
  });

  it("refuses an accreditation after the body's key changes", async () => {
    const { viem, registry, at, body, registrar, deadline, deployer } = await setup();
    const { createPreVerifiedSigner } = await import("bowline/testing");
    const rotated = await createPreVerifiedSigner({ walletClient: deployer, signer: body.account.address, seed: new Uint8Array(32).fill(9) });
    const dl = await deadline();
    const sig = await rotated.sign("qorechain-diana", texts.accredit(at, body.account.address, registrar.account.address, 1n, dl));
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, dl, sig.signatureHex], { account: body.account }),
      registry,
      "NotBody",
    );
  });

  it("publishes a recipient card", async () => {
    const { viem, registry, institution } = await setup();
    await viem.assertions.emitWithArgs(
      registry.write.publishCard([CARD], { account: institution.account }),
      registry,
      "CardPublished",
      [getAddress(institution.account.address), CARD],
    );
    assert.equal(await registry.read.cardHash([institution.account.address]), (await import("viem")).keccak256(CARD));
    await viem.assertions.revertWithCustomError(registry.write.publishCard(["0x"], { account: institution.account }), registry, "NoCard");
  });

  it("records a transcript from an accredited registrar", async () => {
    const { viem, registry, registrar, institution, accredit, issue } = await setup();
    await accredit(registrar);
    await registry.write.publishCard([CARD], { account: institution.account });
    const doc = docOf("a");
    await viem.assertions.emitWithArgs(issue(doc), registry, "Issued", [
      doc,
      getAddress(registrar.account.address),
      getAddress(institution.account.address),
      `https://store.test/${doc}`,
      envOf(doc),
    ]);
    const [state, issuer, issuedAt, revokedAt] = (await registry.read.status([doc])) as StatusTuple;
    assert.deepEqual([state, issuer, revokedAt], [1, getAddress(registrar.account.address), 0n]);
    assert.ok(issuedAt > 0n);
    const record = (await registry.read.recordOf([doc])) as { envelopeHash: Hex };
    assert.equal(record.envelopeHash, envOf(doc));
  });

  it("refuses an unaccredited registrar, a missing card, a duplicate and a changed envelope", async () => {
    const { viem, registry, at, registrar, registrarKey, institution, accredit, issue, deadline } = await setup();
    const doc = docOf("b");
    await viem.assertions.revertWithCustomError(issue(doc), registry, "NotAccredited");
    await accredit(registrar);
    await viem.assertions.revertWithCustomError(issue(doc), registry, "NoCard");
    await registry.write.publishCard([CARD], { account: institution.account });
    await issue(doc);
    await viem.assertions.revertWithCustomError(issue(doc, 11n), registry, "DocExists");
    const other = docOf("c");
    const dl = await deadline();
    const sig = await registrarKey.sign("qorechain-diana", texts.issue(at, registrar.account.address, other, institution.account.address, envOf(other), 12n, dl));
    await viem.assertions.revertWithCustomError(
      registry.write.issue([other, institution.account.address, "x", envOf("tampered"), 12n, dl, sig.signatureHex], { account: registrar.account }),
      registry,
      "BadSignature",
    );
  });

  it("rejects a replayed nonce", async () => {
    const { viem, registry, registrar, institution, accredit, issue } = await setup();
    await accredit(registrar, 5n);
    await viem.assertions.revertWithCustomErrorWithArgs(accredit(registrar, 5n), registry, "NonceUsed", [5n]);
    await registry.write.publishCard([CARD], { account: institution.account });
    await issue(docOf("d"), 20n);
    await viem.assertions.revertWithCustomErrorWithArgs(issue(docOf("e"), 20n), registry, "NonceUsed", [20n]);
  });

  it("lets only the issuer revoke, once", async () => {
    const { viem, registry, registrar, otherRegistrar, otherKey, institution, accredit, issue, revoke } = await setup();
    await accredit(registrar, 1n);
    await accredit(otherRegistrar, 2n);
    await registry.write.publishCard([CARD], { account: institution.account });
    const doc = docOf("f");
    await issue(doc);
    await viem.assertions.revertWithCustomError(revoke(doc, 30n, otherRegistrar, otherKey), registry, "NotIssuer");
    await viem.assertions.revertWithCustomError(revoke(docOf("none"), 31n), registry, "UnknownDoc");
    await viem.assertions.emitWithArgs(revoke(doc, 32n), registry, "Revoked", [doc]);
    const [state, , , revokedAt] = (await registry.read.status([doc])) as StatusTuple;
    assert.equal(state, 2);
    assert.ok(revokedAt > 0n);
    await viem.assertions.revertWithCustomError(revoke(doc, 33n), registry, "AlreadyRevoked");
  });

  it("reports unknown documents", async () => {
    const { registry } = await setup();
    const [state, issuer] = (await registry.read.status([toHex(0, { size: 32 })])) as StatusTuple;
    assert.deepEqual([state, issuer], [0, "0x0000000000000000000000000000000000000000"]);
  });
});
