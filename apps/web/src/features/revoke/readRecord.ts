import type { Address, Hex, PublicClient } from "viem";

import { REGISTRY_ABI } from "../../chain/generated/contracts.js";

export interface RecordSummary {
  recipient: Address;
  issuedAt: Date;
}

/** Reads who a recorded transcript was sealed to, so the confirmation can say exactly which one it revokes. */
export async function readRecord(client: Pick<PublicClient, "readContract">, registry: Address, docHash: Hex): Promise<RecordSummary> {
  const record = await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "recordOf", args: [docHash] });
  return { recipient: record.recipient, issuedAt: new Date(Number(record.issuedAt) * 1000) };
}
