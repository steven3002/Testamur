import { isAddressEqual, zeroAddress, type Address, type PublicClient } from "viem";

import { latestFreshBlock } from "../../chain/freshness.js";
import { REGISTRY_ABI } from "../../chain/generated/contracts.js";
import type { IssuedRecord } from "./openTranscript.js";

export const INBOX_PAGE_SIZE = 20;
export const INBOX_UNREADABLE = "QoreChain's list of transcripts for this account didn't read back completely, so it couldn't be checked. Try again in a moment.";

export interface InboxPage {
  /** How many transcripts the registry holds for the account. */
  total: number;
  /** Up to one page of them, newest first, starting `offset` from the newest. */
  records: IssuedRecord[];
  /** The block the list was read at. */
  checkedBlock: bigint;
}

type Reader = Pick<PublicClient, "getBlock" | "readContract">;

/**
 * Lists the transcripts issued to `recipient` from the registry's own per-recipient list, in pages. There is no
 * event scan, so a long or busy chain can't push a record out of view, and the page length is checked against
 * the count the registry reports: a short or empty answer is an error, never "nothing here".
 */
export async function listInbox(
  client: Reader,
  registry: Address,
  recipient: Address,
  offset = 0,
  limit = 20,
): Promise<InboxPage> {
  const checkedBlock = await latestFreshBlock(client);
  const total = Number(await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "inboxCount", args: [recipient] }));
  const hashes = await client.readContract({
    address: registry,
    abi: REGISTRY_ABI,
    functionName: "inboxPage",
    args: [recipient, BigInt(offset), BigInt(limit)],
  });
  if (hashes.length !== Math.max(0, Math.min(limit, total - offset))) throw new Error(INBOX_UNREADABLE);
  const records = await Promise.all(
    hashes.map(async (docHash): Promise<IssuedRecord> => {
      const record = await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "recordOf", args: [docHash] });
      if (isAddressEqual(record.issuer, zeroAddress) || !isAddressEqual(record.recipient, recipient)) throw new Error(INBOX_UNREADABLE);
      return {
        docHash,
        issuer: record.issuer,
        recipient: record.recipient,
        storageURI: record.storageURI,
        envelopeHash: record.envelopeHash,
        issuedAt: new Date(Number(record.issuedAt) * 1000),
      };
    }),
  );
  return { total, records, checkedBlock };
}
