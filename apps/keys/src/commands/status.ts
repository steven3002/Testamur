import { evmAddress, nativeAddress } from "bowline";
import { findCard, isQoreSealError } from "bowline/seal";
import { createPublicClient, http, type Address } from "viem";

import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../../web/src/chain/generated/contracts.js";
import type { Network } from "../cli.js";

interface KemResponse {
  found?: boolean;
  key?: { algorithm_id?: number | string; algorithm_name?: string; public_key?: string; registered_height?: string } | null;
}

/** Prints the account's registered ML-KEM key and the recipient card it published to the registry. */
export async function status(account: string, network: Network): Promise<void> {
  let qor: string;
  let evm: Address;
  try {
    qor = nativeAddress(account);
    evm = evmAddress(account) as Address;
  } catch {
    throw new Error("Give the account's address, as qor1… or 0x….");
  }
  console.log(`Account:         ${qor}  (${evm})`);

  const res = await fetch(`${network.rest}/qorechain/pqc/v1/kem/${qor}`);
  const kem = (await res.json().catch(() => ({}))) as KemResponse;
  if (kem.found === true && kem.key?.public_key) {
    const bytes = Buffer.from(kem.key.public_key, "base64").length;
    console.log(`ML-KEM key:      ${kem.key.algorithm_name ?? `algorithm ${kem.key.algorithm_id}`}, ${bytes} bytes, registered at height ${kem.key.registered_height}`);
  } else if (kem.found === false) {
    console.log("ML-KEM key:      none registered (run: register)");
  } else {
    throw new Error(`QoreChain's key registry didn't answer (HTTP ${res.status}).`);
  }

  if (!REGISTRY_ADDRESS) {
    console.log("Recipient card:  the registry isn't deployed yet");
    return;
  }
  const publicClient = createPublicClient({ transport: http(network.evmRpc) });
  try {
    // The registry records the block of each account's newest card, so the card is read from that one block.
    const block = await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "cardBlock", args: [evm] });
    if (block === 0n) {
      console.log("Recipient card:  not published yet");
      return;
    }
    const found = await findCard({ publicClient, contract: REGISTRY_ADDRESS, account: qor, fromBlock: block, toBlock: block });
    console.log(`Recipient card:  published in block ${found.blockNumber}, dated ${found.card.issuedAt}, hash ${found.hash}`);
    console.log("                 It matches the hash the registry stores; registrars check it against the keys above when they seal.");
  } catch (error) {
    if (!isQoreSealError(error, "CARD_INVALID")) throw error;
    console.log(`Recipient card:  ${error.message}`);
  }
}
