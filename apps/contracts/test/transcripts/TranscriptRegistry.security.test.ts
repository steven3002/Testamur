import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPreVerifiedSigner } from "bowline/testing";
import { getAddress, stringToHex, type Hex } from "viem";
import { CARD, CHAIN, docOf, envOf, seed, setup, texts } from "./helpers.js";

const advance = async (provider: { request: (a: { method: string; params: unknown[] }) => Promise<unknown> }, seconds: number) => {
  await provider.request({ method: "evm_increaseTime", params: [seconds] });
  await provider.request({ method: "evm_mine", params: [] });
};

describe("TranscriptRegistry: accreditation can end", async () => {
  it("lets the body withdraw a registrar, who then can't issue", async () => {
    const { viem, registry, registrar, institution, accredit, withdraw, issue } = await setup();
    await accredit(registrar);
    await registry.write.publishCard([CARD], { account: institution.account });
    await issue(docOf("before"), 1n);
    await viem.assertions.emitWithArgs(withdraw(registrar), registry, "Withdrawn", [getAddress(registrar.account.address)]);
    assert.equal(await registry.read.accredited([registrar.account.address]), false);
    assert.ok(((await registry.read.withdrawnAt([registrar.account.address])) as bigint) > 0n);
    await viem.assertions.revertWithCustomError(issue(docOf("after"), 2n), registry, "NotAccredited");
  });

  it("keeps earlier transcripts readable and lets the withdrawn registrar still revoke them", async () => {
    const { registry, registrar, institution, accredit, withdraw, issue, revoke } = await setup();
    await accredit(registrar);
    await registry.write.publishCard([CARD], { account: institution.account });
    const doc = docOf("kept");
    await issue(doc, 1n);
    await withdraw(registrar);
    const [state] = (await registry.read.status([doc])) as readonly [number];
    assert.equal(state, 1);
    await revoke(doc, 3n);
    const [after] = (await registry.read.status([doc])) as readonly [number];
    assert.equal(after, 2);
  });

  it("refuses a withdrawal from anyone but the body, with the body's key", async () => {
    const { viem, registry, at, body, registrar, outsider, bodyKey, registrarKey, accredit, deadline } = await setup();
    await accredit(registrar);
    const dl = await deadline();
    const text = texts.withdraw(at, body.account.address, registrar.account.address, 60n, dl);
    const forged = await registrarKey.sign(CHAIN, text);
    await viem.assertions.revertWithCustomError(
      registry.write.withdraw([registrar.account.address, 60n, dl, forged.signatureHex], { account: outsider.account }),
      registry,
      "NotBody",
    );
    await viem.assertions.revertWithCustomError(
      registry.write.withdraw([registrar.account.address, 60n, dl, forged.signatureHex], { account: body.account }),
      registry,
      "BadSignature",
    );
    const real = await bodyKey.sign(CHAIN, text);
    await registry.write.withdraw([registrar.account.address, 60n, dl, real.signatureHex], { account: body.account });
    assert.equal(await registry.read.accredited([registrar.account.address]), false);
  });

  it("refuses to withdraw a registrar who isn't accredited, and clears the mark on re-accreditation", async () => {
    const { viem, registry, registrar, accredit, withdraw } = await setup();
    await viem.assertions.revertWithCustomError(withdraw(registrar), registry, "NotAccredited");
    await accredit(registrar, 1n);
    await withdraw(registrar, 2n);
    assert.ok(((await registry.read.withdrawnAt([registrar.account.address])) as bigint) > 0n);
    await accredit(registrar, 3n);
    assert.equal(await registry.read.accredited([registrar.account.address]), true);
    assert.equal(await registry.read.withdrawnAt([registrar.account.address]), 0n);
  });
});

describe("TranscriptRegistry: approvals expire and name their signer", async () => {
  it("refuses an approval after its deadline, without using the nonce", async () => {
    const { viem, registry, provider, body, bodyKey, at, registrar, deadline } = await setup();
    const dl = await deadline(600);
    const sig = await bodyKey.sign(CHAIN, texts.accredit(at, body.account.address, registrar.account.address, 1n, dl));
    await advance(provider, 601);
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.accredit([registrar.account.address, 1n, dl, sig.signatureHex], { account: body.account }),
      registry,
      "Expired",
      [dl],
    );
    assert.equal(await registry.read.usedNonce([body.account.address, 1n]), false);
  });

  it("refuses an expired issue, revoke and withdrawal too", async () => {
    const { viem, registry, provider, at, body, bodyKey, registrar, registrarKey, institution, accredit, issue, deadline } = await setup();
    await accredit(registrar);
    await registry.write.publishCard([CARD], { account: institution.account });
    const doc = docOf("late");
    await issue(doc, 1n);
    const dl = await deadline(600);
    const issueSig = await registrarKey.sign(CHAIN, texts.issue(at, registrar.account.address, docOf("late2"), institution.account.address, envOf("late2"), 2n, dl));
    const revokeSig = await registrarKey.sign(CHAIN, texts.revoke(at, registrar.account.address, doc, 3n, dl));
    const withdrawSig = await bodyKey.sign(CHAIN, texts.withdraw(at, body.account.address, registrar.account.address, 4n, dl));
    await advance(provider, 601);
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.issue([docOf("late2"), institution.account.address, "u", envOf("late2"), 2n, dl, issueSig.signatureHex], { account: registrar.account }),
      registry,
      "Expired",
      [dl],
    );
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.revoke([doc, 3n, dl, revokeSig.signatureHex], { account: registrar.account }),
      registry,
      "Expired",
      [dl],
    );
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.withdraw([registrar.account.address, 4n, dl, withdrawSig.signatureHex], { account: body.account }),
      registry,
      "Expired",
      [dl],
    );
  });

  it("refuses a deadline more than a day away, which would defeat expiry", async () => {
    const { viem, registry, at, body, bodyKey, registrar, deadline } = await setup();
    const far = await deadline(24 * 3600 + 120);
    const sig = await bodyKey.sign(CHAIN, texts.accredit(at, body.account.address, registrar.account.address, 1n, far));
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, far, sig.signatureHex], { account: body.account }),
      registry,
      "DeadlineTooFar",
    );
    const ok = await deadline(24 * 3600 - 120);
    const good = await bodyKey.sign(CHAIN, texts.accredit(at, body.account.address, registrar.account.address, 1n, ok));
    await registry.write.accredit([registrar.account.address, 1n, ok, good.signatureHex], { account: body.account });
  });

  it("binds the deadline: a signature for one deadline doesn't verify with another", async () => {
    const { viem, registry, at, body, bodyKey, registrar, deadline } = await setup();
    const dl = await deadline();
    const sig = await bodyKey.sign(CHAIN, texts.accredit(at, body.account.address, registrar.account.address, 1n, dl));
    await viem.assertions.revertWithCustomError(
      registry.write.accredit([registrar.account.address, 1n, dl + 60n, sig.signatureHex], { account: body.account }),
      registry,
      "BadSignature",
    );
  });

  it("names the signer: a registrar's signature can't be reused by another account holding the same key", async () => {
    const { viem, registry, at, deployer, registrar, otherRegistrar, institution, accredit, deadline } = await setup();
    await accredit(registrar, 1n);
    await accredit(otherRegistrar, 2n);
    await registry.write.publishCard([CARD], { account: institution.account });
    const shared = await createPreVerifiedSigner({ walletClient: deployer, signer: registrar.account.address, seed: seed(7) });
    await createPreVerifiedSigner({ walletClient: deployer, signer: otherRegistrar.account.address, seed: seed(7) });
    const doc = docOf("shared");
    const dl = await deadline();
    const sig = await shared.sign(CHAIN, texts.issue(at, registrar.account.address, doc, institution.account.address, envOf(doc), 9n, dl));
    await viem.assertions.revertWithCustomError(
      registry.write.issue([doc, institution.account.address, "u", envOf(doc), 9n, dl, sig.signatureHex], { account: otherRegistrar.account }),
      registry,
      "BadSignature",
    );
    await registry.write.issue([doc, institution.account.address, "u", envOf(doc), 9n, dl, sig.signatureHex], { account: registrar.account });
  });

  it("refuses a signature made for another deployment of the registry", async () => {
    const { viem, registry, at, body, bodyKey, registrar, deadline } = await setup();
    const second = await viem.deployContract("TranscriptRegistry", [body.account.address]);
    const dl = await deadline();
    const sig = await bodyKey.sign(CHAIN, texts.accredit(at, body.account.address, registrar.account.address, 1n, dl));
    await viem.assertions.revertWithCustomError(
      second.write.accredit([registrar.account.address, 1n, dl, sig.signatureHex], { account: body.account }),
      second,
      "BadSignature",
    );
    await registry.write.accredit([registrar.account.address, 1n, dl, sig.signatureHex], { account: body.account });
  });
});

describe("TranscriptRegistry: bounded data and exact lookups", async () => {
  it("caps a card at 16 KiB and a storage URI at 512 bytes", async () => {
    const { viem, registry, at, registrar, registrarKey, institution, accredit, deadline } = await setup();
    await viem.assertions.revertWithCustomError(
      registry.write.publishCard([stringToHex("c".repeat(16385))], { account: institution.account }),
      registry,
      "CardTooLarge",
    );
    await registry.write.publishCard([stringToHex("c".repeat(16384))], { account: institution.account });
    await accredit(registrar);
    const doc = docOf("uri");
    const dl = await deadline();
    const sig = await registrarKey.sign(CHAIN, texts.issue(at, registrar.account.address, doc, institution.account.address, envOf(doc), 1n, dl));
    await viem.assertions.revertWithCustomError(
      registry.write.issue([doc, institution.account.address, "u".repeat(513), envOf(doc), 1n, dl, sig.signatureHex], { account: registrar.account }),
      registry,
      "UriTooLong",
    );
    await registry.write.issue([doc, institution.account.address, "u".repeat(512), envOf(doc), 1n, dl, sig.signatureHex], { account: registrar.account });
  });

  it("records the block of each account's newest card", async () => {
    const { registry, publicClient, institution } = await setup();
    assert.equal(await registry.read.cardBlock([institution.account.address]), 0n);
    const first = await registry.write.publishCard([CARD], { account: institution.account });
    assert.equal(await registry.read.cardBlock([institution.account.address]), (await publicClient.getTransactionReceipt({ hash: first })).blockNumber);
    const second = await registry.write.publishCard([stringToHex("newer card")], { account: institution.account });
    assert.equal(await registry.read.cardBlock([institution.account.address]), (await publicClient.getTransactionReceipt({ hash: second })).blockNumber);
  });

  it("lists a recipient's transcripts newest first, in pages, without scanning events", async () => {
    const { registry, registrar, institution, outsider, accredit, issue } = await setup();
    await accredit(registrar);
    await registry.write.publishCard([CARD], { account: institution.account });
    const docs = ["i0", "i1", "i2", "i3", "i4"].map(docOf);
    for (const [n, doc] of docs.entries()) await issue(doc, BigInt(100 + n));
    assert.equal(await registry.read.inboxCount([institution.account.address]), 5n);
    const newestFirst = [...docs].reverse() as Hex[];
    assert.deepEqual(await registry.read.inboxPage([institution.account.address, 0n, 2n]), newestFirst.slice(0, 2));
    assert.deepEqual(await registry.read.inboxPage([institution.account.address, 2n, 10n]), newestFirst.slice(2));
    assert.deepEqual(await registry.read.inboxPage([institution.account.address, 5n, 10n]), []);
    assert.equal(await registry.read.inboxCount([outsider.account.address]), 0n);
    assert.deepEqual(await registry.read.inboxPage([outsider.account.address, 0n, 10n]), []);
  });

  it("clamps a page to 100 entries so a read can't be made to run out of gas", async () => {
    const { registry, registrar, institution, accredit, issue } = await setup();
    await accredit(registrar);
    await registry.write.publishCard([CARD], { account: institution.account });
    for (let n = 0; n < 101; n++) await issue(docOf(`bulk${n}`), BigInt(1000 + n));
    assert.equal(await registry.read.inboxCount([institution.account.address]), 101n);
    assert.equal(((await registry.read.inboxPage([institution.account.address, 0n, 1_000_000_000n])) as Hex[]).length, 100);
    assert.equal(((await registry.read.inboxPage([institution.account.address, 100n, 1_000_000_000n])) as Hex[]).length, 1);
    assert.equal(await registry.read.MAX_INBOX_PAGE(), 100n);
  });

  it("never lets a revoked document be issued again", async () => {
    const { viem, registry, registrar, institution, accredit, issue, revoke } = await setup();
    await accredit(registrar);
    await registry.write.publishCard([CARD], { account: institution.account });
    const doc = docOf("once");
    await issue(doc, 1n);
    await revoke(doc, 2n);
    await viem.assertions.revertWithCustomError(issue(doc, 3n), registry, "DocExists");
  });
});
