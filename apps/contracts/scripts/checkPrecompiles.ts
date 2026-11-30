/**
 * Live check of QoreChain's PQC precompiles on testnet with plain eth_call
 * (never a state override: overrides make the precompiles return empty data).
 *
 * Usage: pnpm check:precompiles [0x-address]   (default: the testnet accrediting body)
 */
import {
  IQORE_PQC_ABI,
  ML_DSA_87_PUBLIC_KEY_LENGTH,
  ML_DSA_87_SIGNATURE_LENGTH,
  PQC_KEY_STATUS_ADDRESS,
  PQC_VERIFY_ADDRESS,
} from "bowline";
import { createPublicClient, decodeFunctionResult, encodeFunctionData, http, stringToHex, toHex, type Address, type Hex } from "viem";

const RPC_URL = "https://evm-testnet.qore.host";
const TESTNET_BODY: Address = "0x12dc9674212Db86EB4A3Ee9d6fF06d9Da914eF9b";

const client = createPublicClient({ transport: http(RPC_URL) });

async function call(to: Address, data: Hex): Promise<Hex | Error> {
  try {
    return (await client.call({ to, data })).data ?? "0x";
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

async function main(): Promise<void> {
  const target = (process.argv[2] ?? TESTNET_BODY) as Address;
  if (!/^0x[0-9a-fA-F]{40}$/.test(target)) throw new Error("Pass a 0x address.");
  console.log(`RPC ${RPC_URL}, chain ${await client.getChainId()}, block ${await client.getBlockNumber()}`);

  let inactive = false;
  const status = await call(PQC_KEY_STATUS_ADDRESS, encodeFunctionData({ abi: IQORE_PQC_ABI, functionName: "pqcKeyStatus", args: [target] }));
  if (status instanceof Error) {
    console.log(`pqcKeyStatus: reverted (${status.message.split("\n")[0]})`);
  } else if (status === "0x") {
    inactive = true;
    console.log("pqcKeyStatus: INACTIVE (empty return data)");
  } else {
    const [registered, algorithmId, pubkey, possessionProven] = decodeFunctionResult({ abi: IQORE_PQC_ABI, functionName: "pqcKeyStatus", data: status });
    console.log(`pqcKeyStatus(${target}): registered=${registered} algorithmId=${algorithmId} pubkeyBytes=${(pubkey.length - 2) / 2} possessionProven=${possessionProven}`);
  }

  const verify = await call(
    PQC_VERIFY_ADDRESS,
    encodeFunctionData({
      abi: IQORE_PQC_ABI,
      functionName: "pqcVerify",
      args: [toHex(new Uint8Array(ML_DSA_87_PUBLIC_KEY_LENGTH)), toHex(new Uint8Array(ML_DSA_87_SIGNATURE_LENGTH)), stringToHex("testamur-v1|probe")],
    }),
  );
  if (verify instanceof Error) {
    console.log(`pqcVerify(invalid signature): reverted (${verify.message.split("\n")[0]})`);
  } else if (verify === "0x") {
    inactive = true;
    console.log("pqcVerify: INACTIVE (empty return data)");
  } else {
    console.log(`pqcVerify(invalid signature): ${decodeFunctionResult({ abi: IQORE_PQC_ABI, functionName: "pqcVerify", data: verify })}`);
  }
  if (inactive) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
