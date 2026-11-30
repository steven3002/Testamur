import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { artifacts, network } from "hardhat";
import { approvalText } from "bowline";
import { createPreVerifiedSigner, installPqcMocks } from "bowline/testing";
import { getAddress, keccak256, stringToHex, toHex, type Address, type Hex } from "viem";

type StatusTuple = readonly [number, Address, bigint, bigint];

const vectors = JSON.parse(readFileSync(new URL("../vectors/texts.json", import.meta.url), "utf8")) as {
  registry: Address;
  accredit: { registrar: Address; nonce: string; text: string };
  issue: { docHash: Hex; recipient: Address; envelopeHash: Hex; nonce: string; text: string };
  revoke: { docHash: Hex; nonce: string; text: string };
};

const CHAIN = "qorechain-diana";
const CARD = stringToHex("QoreSeal recipient card v1 (test)");
const seed = (byte: number) => new Uint8Array(32).fill(byte);
const docOf = (label: string) => keccak256(stringToHex(`demo transcript ${label}`));
const envOf = (label: string) => keccak256(stringToHex(`envelope ${label}`));

const texts = {
  accredit: (registry: Address, registrar: Address, nonce: bigint) =>
    approvalText("testamur-v1", "accredit", [registry, registrar, nonce]),
  issue: (registry: Address, doc: Hex, recipient: Address, env: Hex, nonce: bigint) =>
    approvalText("testamur-v1", "issue", [registry, doc, recipient, env, nonce]),
  revoke: (registry: Address, doc: Hex, nonce: bigint) => approvalText("testamur-v1", "revoke", [registry, doc, nonce]),
};

async function setup() {
  const { viem, provider } = await network.create();
  await installPqcMocks({ provider, artifacts });
  const [deployer, body, registrar, otherRegistrar, institution] = await viem.getWalletClients();
  const signerFor = (wallet: typeof body, byte: number) =>
    createPreVerifiedSigner({ walletClient: deployer, signer: wallet.account.address, seed: seed(byte) });
  const bodyKey = await signerFor(body, 1);
  const registrarKey = await signerFor(registrar, 2);
  const otherKey = await signerFor(otherRegistrar, 3);
  const registry = await viem.deployContract("TranscriptRegistry", [body.account.address]);
  const at = registry.address;

  const accredit = async (who: typeof registrar, nonce = 1n) => {
    const sig = await bodyKey.sign(CHAIN, texts.accredit(at, who.account.address, nonce));
    return registry.write.accredit([who.account.address, nonce, sig.signatureHex], { account: body.account });
  };
  const issue = async (doc: Hex, nonce = 10n, who = registrar, key = registrarKey) => {
    const sig = await key.sign(CHAIN, texts.issue(at, doc, institution.account.address, envOf(doc), nonce));
    return registry.write.issue([doc, institution.account.address, `https://store.test/${doc}`, envOf(doc), nonce, sig.signatureHex], {
      account: who.account,
    });
  };
  return { viem, registry, at, body, bodyKey, registrar, registrarKey, otherRegistrar, otherKey, institution, accredit, issue };
}

describe("TranscriptRegistry", async () => {
  it("builds the shared text vectors in TypeScript and in the contract", async () => {
    const { registry, at } = await setup();
    const local = (text: string) => text.replace(vectors.registry, at.toLowerCase());
    const { accredit: a, issue: i, revoke: r } = vectors;
    assert.equal(texts.accredit(vectors.registry as Address, a.registrar as Address, BigInt(a.nonce)), a.text);
    assert.equal(texts.issue(vectors.registry as Address, i.docHash as Hex, i.recipient as Address, i.envelopeHash as Hex, BigInt(i.nonce)), i.text);
    assert.equal(texts.revoke(vectors.registry as Address, r.docHash as Hex, BigInt(r.nonce)), r.text);
    assert.equal(await registry.read.accreditText([a.registrar as Address, BigInt(a.nonce)]), local(a.text));
    assert.equal(
      await registry.read.issueText([i.docHash as Hex, i.recipient as Address, i.envelopeHash as Hex, BigInt(i.nonce)]),
      local(i.text),
    );
    assert.equal(await registry.read.revokeText([r.docHash as Hex, BigInt(r.nonce)]), local(r.text));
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
    const { viem, registry, at, body, bodyKey, registrar, registrarKey } = await setup();
    const text = texts.accredit(at, registrar.account.address, 1n);
    const byRegistrar = await registrarKey.sign(CHAIN, text);
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, byRegistrar.signatureHex], { account: registrar.account }),
      registry,
      "NotBody",
    );
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, byRegistrar.signatureHex], { account: body.account }),
      registry,
      "BadSignature",
    );
    const sameKey = await createPreVerifiedSigner({ walletClient: body, signer: registrar.account.address, seed: seed(1) });
    const fromOtherAccount = await sameKey.sign(CHAIN, text);
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, fromOtherAccount.signatureHex], { account: registrar.account }),
      registry,
      "NotBody",
    );
    const otherText = await bodyKey.sign(CHAIN, texts.accredit(at, registrar.account.address, 2n));
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, otherText.signatureHex], { account: body.account }),
      registry,
      "BadSignature",
    );
  });

  it("refuses an accreditation after the body's key changes", async () => {
    const { viem, registry, at, body, registrar } = await setup();
    const rotated = await createPreVerifiedSigner({ walletClient: body, signer: body.account.address, seed: seed(9) });
    const sig = await rotated.sign(CHAIN, texts.accredit(at, registrar.account.address, 1n));
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, sig.signatureHex], { account: body.account }),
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
    assert.equal(await registry.read.cardHash([institution.account.address]), keccak256(CARD));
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
    const { viem, registry, at, registrar, registrarKey, institution, accredit, issue } = await setup();
    const doc = docOf("b");
    await viem.assertions.revertWithCustomError(issue(doc), registry, "NotAccredited");
    await accredit(registrar);
    await viem.assertions.revertWithCustomError(issue(doc), registry, "NoCard");
    await registry.write.publishCard([CARD], { account: institution.account });
    await issue(doc);
    await viem.assertions.revertWithCustomError(issue(doc, 11n), registry, "DocExists");
    const other = docOf("c");
    const sig = await registrarKey.sign(CHAIN, texts.issue(at, other, institution.account.address, envOf(other), 12n));
    await viem.assertions.revertWithCustomError(
      registry.write.issue([other, institution.account.address, "x", envOf("tampered"), 12n, sig.signatureHex], {
        account: registrar.account,
      }),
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
    const { viem, registry, at, registrar, registrarKey, otherRegistrar, otherKey, institution, accredit, issue } = await setup();
    await accredit(registrar, 1n);
    await accredit(otherRegistrar, 2n);
    await registry.write.publishCard([CARD], { account: institution.account });
    const doc = docOf("f");
    await issue(doc);
    const byOther = await otherKey.sign(CHAIN, texts.revoke(at, doc, 30n));
    await viem.assertions.revertWithCustomError(
      registry.write.revoke([doc, 30n, byOther.signatureHex], { account: otherRegistrar.account }),
      registry,
      "NotIssuer",
    );
    const unknown = await registrarKey.sign(CHAIN, texts.revoke(at, docOf("none"), 31n));
    await viem.assertions.revertWithCustomError(
      registry.write.revoke([docOf("none"), 31n, unknown.signatureHex], { account: registrar.account }),
      registry,
      "UnknownDoc",
    );
    const sig = await registrarKey.sign(CHAIN, texts.revoke(at, doc, 32n));
    await viem.assertions.emitWithArgs(
      registry.write.revoke([doc, 32n, sig.signatureHex], { account: registrar.account }),
      registry,
      "Revoked",
      [doc],
    );
    const [state, , , revokedAt] = (await registry.read.status([doc])) as StatusTuple;
    assert.equal(state, 2);
    assert.ok(revokedAt > 0n);
    const again = await registrarKey.sign(CHAIN, texts.revoke(at, doc, 33n));
    await viem.assertions.revertWithCustomError(
      registry.write.revoke([doc, 33n, again.signatureHex], { account: registrar.account }),
      registry,
      "AlreadyRevoked",
    );
  });

  it("reports unknown documents", async () => {
    const { registry } = await setup();
    const [state, issuer] = (await registry.read.status([toHex(0, { size: 32 })])) as StatusTuple;
    assert.deepEqual([state, issuer], [0, "0x0000000000000000000000000000000000000000"]);
  });
});
