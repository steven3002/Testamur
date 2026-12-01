import { QoreSealError, findCard, type FoundCard } from "bowline/seal";
import type { Address, PublicClient } from "viem";

import { REGISTRY_ABI } from "../../chain/generated/contracts.js";

/**
 * Reads an account's newest recipient card. The registry records the block of each account's newest card, so
 * the card's event is read from that one block: no search over a range of blocks that a busy chain could
 * outgrow. The card must still match the hash the registry stores, or it is refused.
 */
export async function readCard(client: PublicClient, registry: Address, account: Address): Promise<FoundCard> {
  const block = await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "cardBlock", args: [account] });
  if (block === 0n) {
    throw new QoreSealError("CARD_INVALID", `${account} has not published a card.`, { reason: "not-published" });
  }
  return findCard({ publicClient: client, contract: registry, account, fromBlock: block, toBlock: block });
}
