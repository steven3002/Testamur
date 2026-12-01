import { QoreSealError, cardBytes, type RecipientCard } from "bowline/seal";
import { bytesToHex, keccak256, zeroAddress, type Address, type Hex } from "viem";
import { describe, expect, it, vi } from "vitest";

import { SIGNING_WINDOW_SECONDS, STALE_CHAIN_MESSAGE, signingDeadline } from "../src/chain/freshness.js";
import { readCard } from "../src/features/cards/readCard.js";
import { readStatus } from "../src/features/checker/CheckerPage.js";
import { INBOX_PAGE_SIZE, INBOX_UNREADABLE, listInbox } from "../src/features/inbox/listInbox.js";
import { CARD_UNREAD, formatDate, refusalFor, withdrawnMessage } from "../src/ui/refusals.js";

const REGISTRY = "0xE93521215aAcAB71edEf85B8232d7cC94a7F36d9" as Address;
const INSTITUTION = "0xc6f31E6F3012bfEb958Bfd509d08376bF9DEa6Fc" as Address;
const REGISTRAR = "0x228bFAE0323574366FAa65bbD4BC7f860B3488E8" as Address;
const doc = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as Hex;
const nowSeconds = () => Math.floor(Date.now() / 1000);
const freshBlock = () => vi.fn().mockResolvedValue({ number: 900n, timestamp: BigInt(nowSeconds() - 3) });

const record = (n: number, recipient: Address = INSTITUTION) => ({
  issuer: REGISTRAR,
  recipient,
  storageURI: `https://s.public.blob.vercel-storage.com/sealed/${n}.qseal`,
  envelopeHash: doc(1000 + n),
  issuedAt: 1_733_000_000n + BigInt(n),
  revoked: false,
  revokedAt: 0n,
});

/** A registry holding `total` transcripts for the institution; each page read returns what `pageOf` says. */
function registry(total: number, pageOf?: (offset: number, limit: number) => Hex[], recordFor = (n: number) => record(n)) {
  const all = Array.from({ length: total }, (_, i) => total - 1 - i); // newest first
  return {
    getBlock: freshBlock(),
    readContract: vi.fn(async ({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
      if (functionName === "inboxCount") return BigInt(total);
      if (functionName === "inboxPage") {
        const [, offset, limit] = args as [Address, bigint, bigint];
        return pageOf ? pageOf(Number(offset), Number(limit)) : all.slice(Number(offset), Number(offset) + Number(limit)).map(doc);
      }
      if (functionName === "recordOf") return recordFor(Number(BigInt(args[0] as Hex)));
      throw new Error(`unexpected read ${functionName}`);
    }),
  };
}

describe("the inbox list", () => {
  it("reads one page, newest first, from the registry's own list", async () => {
    const client = registry(45);
    const page = await listInbox(client as never, REGISTRY, INSTITUTION, 0, INBOX_PAGE_SIZE);
    expect(page.total).toBe(45);
    expect(page.records.map((r) => r.docHash)).toEqual(Array.from({ length: 20 }, (_, i) => doc(44 - i)));
    expect(page.checkedBlock).toBe(900n);
    expect(client.readContract).toHaveBeenCalledWith(expect.objectContaining({ functionName: "inboxPage", args: [INSTITUTION, 0n, 20n] }));
    const next = await listInbox(client as never, REGISTRY, INSTITUTION, 40, 20);
    expect(next.records).toHaveLength(5);
  });

  it("says an empty inbox is empty only when the registry's count is zero", async () => {
    const page = await listInbox(registry(0) as never, REGISTRY, INSTITUTION);
    expect(page).toMatchObject({ total: 0, records: [] });
  });

  it("refuses a short or empty page when the registry says there are transcripts", async () => {
    await expect(listInbox(registry(5, () => []) as never, REGISTRY, INSTITUTION)).rejects.toThrow(INBOX_UNREADABLE);
    await expect(listInbox(registry(5, () => [doc(4), doc(3)]) as never, REGISTRY, INSTITUTION)).rejects.toThrow(INBOX_UNREADABLE);
  });

  it("refuses an entry that isn't a record for this recipient", async () => {
    const other = "0xe10E694f98f7afA79dFec249C2B49bF3CacE9409" as Address;
    await expect(listInbox(registry(2, undefined, (n) => record(n, other)) as never, REGISTRY, INSTITUTION)).rejects.toThrow(INBOX_UNREADABLE);
    await expect(listInbox(registry(2, undefined, () => ({ ...record(1), issuer: zeroAddress })) as never, REGISTRY, INSTITUTION)).rejects.toThrow(INBOX_UNREADABLE);
  });

  it("refuses to list from a chain that stopped producing blocks", async () => {
    const stale = { ...registry(1), getBlock: vi.fn().mockResolvedValue({ number: 5n, timestamp: BigInt(nowSeconds() - 7200) }) };
    await expect(listInbox(stale as never, REGISTRY, INSTITUTION)).rejects.toThrow(/recent block/);
  });

  it("passes a failed read on instead of showing an empty inbox", async () => {
    const down = { getBlock: freshBlock(), readContract: vi.fn().mockRejectedValue(new Error("rate limited")) };
    await expect(listInbox(down as never, REGISTRY, INSTITUTION)).rejects.toThrow("rate limited");
  });
});

describe("a registrar whose accreditation was withdrawn", () => {
  const withdrawnAt = 1_733_100_000n;
  const status = (accredited: boolean, withdrawn: bigint) => ({
    getBlock: freshBlock(),
    readContract: vi.fn(async ({ functionName }: { functionName: string }) => {
      if (functionName === "status") return [1, REGISTRAR, 1_733_000_000n, 0n];
      if (functionName === "accredited") return accredited;
      if (functionName === "withdrawnAt") return withdrawn;
      throw new Error(functionName);
    }),
  });

  it("is reported with the date, so a transcript isn't shown as plainly genuine", async () => {
    const result = await readStatus(status(false, withdrawnAt) as never, doc(1));
    expect(result).toMatchObject({ state: "genuine", issuerAccredited: false, accreditationWithdrawnAt: new Date(1_733_100_000_000) });
    expect(withdrawnMessage(result.issuedAt!, result.accreditationWithdrawnAt!)).toBe(
      `Issued on ${formatDate(new Date(1_733_000_000_000))}, but the accrediting body withdrew this registrar's accreditation on ${formatDate(new Date(1_733_100_000_000))}. Check with the accrediting body before relying on it.`,
    );
  });

  it("has no withdrawal date while the registrar is accredited", async () => {
    const result = await readStatus(status(true, 0n) as never, doc(1));
    expect(result).toMatchObject({ issuerAccredited: true, accreditationWithdrawnAt: undefined });
  });
});

describe("reading a recipient card", () => {
  const card = { version: 1, chainId: "qorechain-diana", address: "qor1cme3umesz2l7h9vtl4gf6zphd0uaafhuvl952q", signature: { alg: "x" } } as unknown as RecipientCard;
  const bytes = bytesToHex(cardBytes(card));
  const client = (over: { block?: bigint; stored?: Hex; logs?: unknown[] } = {}) => ({
    getBlockNumber: vi.fn().mockResolvedValue(900n),
    readContract: vi.fn(async ({ functionName }: { functionName: string }) => {
      if (functionName === "cardBlock") return over.block ?? 700n;
      if (functionName === "cardHash") return over.stored ?? keccak256(bytes);
      throw new Error(functionName);
    }),
    getLogs: vi.fn().mockResolvedValue(over.logs ?? [{ args: { account: INSTITUTION, card: bytes }, blockNumber: 700n, logIndex: 0 }]),
  });

  it("reads the card from the one block the registry recorded, not from a range", async () => {
    const reader = client();
    const found = await readCard(reader as never, REGISTRY, INSTITUTION);
    expect(found.card.address).toBe(card.address);
    expect(reader.getLogs).toHaveBeenCalledTimes(1);
    expect(reader.getLogs).toHaveBeenCalledWith(expect.objectContaining({ fromBlock: 700n, toBlock: 700n }));
  });

  it("says no card was published when the registry holds none", async () => {
    await expect(readCard(client({ block: 0n }) as never, REGISTRY, INSTITUTION)).rejects.toMatchObject({ code: "CARD_INVALID", details: { reason: "not-published" } });
  });

  it("refuses a card that doesn't match the hash the registry stores", async () => {
    const error = await readCard(client({ stored: keccak256("0x01") }) as never, REGISTRY, INSTITUTION).catch((e) => e);
    expect(error).toBeInstanceOf(QoreSealError);
    expect(error.details.reason).toBe("hash-mismatch");
  });

  it("says the card couldn't be read, not that it is missing, when the block's event isn't returned", async () => {
    const error = await readCard(client({ logs: [] }) as never, REGISTRY, INSTITUTION).catch((e) => e);
    expect(refusalFor(error)).toBe(CARD_UNREAD);
  });
});

describe("approval deadlines", () => {
  it("are chain time plus the signing window, never the device's clock", async () => {
    const client = { getBlock: vi.fn().mockResolvedValue({ number: 1n, timestamp: BigInt(nowSeconds() - 4) }) };
    expect(await signingDeadline(client as never)).toBe(BigInt(nowSeconds() - 4) + BigInt(SIGNING_WINDOW_SECONDS));
    expect(SIGNING_WINDOW_SECONDS).toBeLessThan(24 * 3600);
  });

  it("aren't made from a stale chain", async () => {
    const client = { getBlock: vi.fn().mockResolvedValue({ number: 1n, timestamp: BigInt(nowSeconds() - 86_400) }) };
    await expect(signingDeadline(client as never)).rejects.toThrow(STALE_CHAIN_MESSAGE);
  });
});
