import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { artifacts, network } from "hardhat";
import { PQC_KEY_STATUS_ADDRESS, PQC_VERIFY_ADDRESS } from "bowline";
import { createPreVerifiedSigner, installPqcMocks } from "bowline/testing";
import type { Hex } from "viem";

const DUMMY_SIGNATURE = `0x${"11".repeat(4627)}` as Hex;

describe("TranscriptRegistry fails closed when the PQC precompiles are inactive", async () => {
  it("refuses to deploy when pqcKeyStatus returns no data", async () => {
    const { viem } = await network.create();
    const [, body] = await viem.getWalletClients();
    await assert.rejects(
      viem.deployContract("TranscriptRegistry", [body.account.address]),
      (error: Error) => error.message.includes("PrecompileInactive") && error.message.toLowerCase().includes(PQC_KEY_STATUS_ADDRESS.toLowerCase().slice(2)),
    );
  });

  it("refuses an accreditation when pqcVerify returns no data", async () => {
    const { viem, provider } = await network.create();
    await installPqcMocks({ provider, artifacts });
    const [deployer, body, registrar] = await viem.getWalletClients();
    await createPreVerifiedSigner({ walletClient: deployer, signer: body.account.address });
    const registry = await viem.deployContract("TranscriptRegistry", [body.account.address]);
    await provider.request({ method: "hardhat_setCode", params: [PQC_VERIFY_ADDRESS, "0x"] });

    const deadline = (await (await viem.getPublicClient()).getBlock()).timestamp + 1800n;
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.accredit([registrar.account.address, 1n, deadline, DUMMY_SIGNATURE], { account: body.account }),
      registry,
      "PrecompileInactive",
      [PQC_VERIFY_ADDRESS],
    );
    assert.equal(await registry.read.usedNonce([body.account.address, 1n]), false);
  });
});
