import { approvalText } from "bowline";
import { createPreVerifiedSigner, installPqcMocks } from "bowline/testing";
import { artifacts, network } from "hardhat";
import { keccak256, stringToHex, type Address, type Hex } from "viem";

export const CHAIN = "qorechain-diana";
export const CARD = stringToHex("QoreSeal recipient card v1 (test)");
export const seed = (byte: number) => new Uint8Array(32).fill(byte);
export const docOf = (label: string) => keccak256(stringToHex(`demo transcript ${label}`));
export const envOf = (label: string) => keccak256(stringToHex(`envelope ${label}`));

/** The signed texts, built in TypeScript exactly as the web app builds them. */
export const texts = {
  accredit: (registry: Address, signer: Address, registrar: Address, nonce: bigint, deadline: bigint) =>
    approvalText("testamur-v1", "accredit", [registry, signer, registrar, nonce, deadline]),
  withdraw: (registry: Address, signer: Address, registrar: Address, nonce: bigint, deadline: bigint) =>
    approvalText("testamur-v1", "withdraw", [registry, signer, registrar, nonce, deadline]),
  issue: (registry: Address, signer: Address, doc: Hex, recipient: Address, env: Hex, nonce: bigint, deadline: bigint) =>
    approvalText("testamur-v1", "issue", [registry, signer, doc, recipient, env, nonce, deadline]),
  revoke: (registry: Address, signer: Address, doc: Hex, nonce: bigint, deadline: bigint) =>
    approvalText("testamur-v1", "revoke", [registry, signer, doc, nonce, deadline]),
};

/** A registry with an accrediting body, two registrars and an institution, all with mocked PQC keys. */
export async function setup() {
  const { viem, provider } = await network.create();
  await installPqcMocks({ provider, artifacts });
  const [deployer, body, registrar, otherRegistrar, institution, outsider] = await viem.getWalletClients();
  const publicClient = await viem.getPublicClient();
  const signerFor = (wallet: typeof body, byte: number) =>
    createPreVerifiedSigner({ walletClient: deployer, signer: wallet.account.address, seed: seed(byte) });
  const bodyKey = await signerFor(body, 1);
  const registrarKey = await signerFor(registrar, 2);
  const otherKey = await signerFor(otherRegistrar, 3);
  const registry = await viem.deployContract("TranscriptRegistry", [body.account.address]);
  const at = registry.address;

  /** Chain time plus `seconds`: what the web app puts in a signed text. */
  const deadline = async (seconds = 1800) => (await publicClient.getBlock()).timestamp + BigInt(seconds);

  const accredit = async (who: typeof registrar, nonce = 1n) => {
    const dl = await deadline();
    const sig = await bodyKey.sign(CHAIN, texts.accredit(at, body.account.address, who.account.address, nonce, dl));
    return registry.write.accredit([who.account.address, nonce, dl, sig.signatureHex], { account: body.account });
  };
  const withdraw = async (who: typeof registrar, nonce = 50n) => {
    const dl = await deadline();
    const sig = await bodyKey.sign(CHAIN, texts.withdraw(at, body.account.address, who.account.address, nonce, dl));
    return registry.write.withdraw([who.account.address, nonce, dl, sig.signatureHex], { account: body.account });
  };
  const issue = async (doc: Hex, nonce = 10n, who = registrar, key = registrarKey) => {
    const dl = await deadline();
    const sig = await key.sign(CHAIN, texts.issue(at, who.account.address, doc, institution.account.address, envOf(doc), nonce, dl));
    return registry.write.issue(
      [doc, institution.account.address, `https://store.test/${doc}`, envOf(doc), nonce, dl, sig.signatureHex],
      { account: who.account },
    );
  };
  const revoke = async (doc: Hex, nonce: bigint, who = registrar, key = registrarKey) => {
    const dl = await deadline();
    const sig = await key.sign(CHAIN, texts.revoke(at, who.account.address, doc, nonce, dl));
    return registry.write.revoke([doc, nonce, dl, sig.signatureHex], { account: who.account });
  };
  return {
    viem, provider, publicClient, registry, at, deployer, body, bodyKey, registrar, registrarKey, otherRegistrar, otherKey,
    institution, outsider, deadline, accredit, withdraw, issue, revoke, signerFor,
  };
}
