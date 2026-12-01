import type { PublicClient } from "viem";

/** The newest block may be at most this old, by the device's clock, for an answer to count. */
export const MAX_BLOCK_AGE_SECONDS = 600;

/** How long a signed approval stays valid. The registry refuses anything valid for more than a day. */
export const SIGNING_WINDOW_SECONDS = 30 * 60;

export const STALE_CHAIN_MESSAGE =
  "QoreChain didn't return a recent block, so this couldn't be checked. Try again in a moment, and check your device's date and time.";

type BlockReader = Pick<PublicClient, "getBlock">;

async function freshBlock(client: BlockReader, nowMs: number) {
  const block = await client.getBlock();
  const ageSeconds = nowMs / 1000 - Number(block.timestamp);
  if (!Number.isFinite(ageSeconds) || ageSeconds > MAX_BLOCK_AGE_SECONDS) throw new Error(STALE_CHAIN_MESSAGE);
  return block;
}

/**
 * The number of the newest block, after checking that it is recent. A node that has fallen behind or stalled
 * would otherwise answer from old state: a transcript revoked since then would still read as genuine.
 */
export async function latestFreshBlock(client: BlockReader, nowMs: number = Date.now()): Promise<bigint> {
  return (await freshBlock(client, nowMs)).number;
}

/** The deadline to put in a signed text: chain time plus the signing window, so the device's clock doesn't matter. */
export async function signingDeadline(client: BlockReader, nowMs: number = Date.now()): Promise<bigint> {
  return (await freshBlock(client, nowMs)).timestamp + BigInt(SIGNING_WINDOW_SECONDS);
}
