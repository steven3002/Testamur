import { HttpRequestError, TimeoutError } from "viem";
import { QoreSealError } from "bowline/seal";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

import { readPdf, readStatus } from "../src/features/checker/CheckerPage.js";
import { downloadEnvelope, openTranscript } from "../src/features/inbox/openTranscript.js";
import { MAX_ENVELOPE_BYTES } from "../src/features/issue/uploadEnvelope.js";
import { REFUSALS, refusalFor } from "../src/ui/refusals.js";

const TRUSTED = "https://abc123.public.blob.vercel-storage.com/sealed/0xdoc-Ab12.qseal";
const MiB = 1024 * 1024;

afterEach(() => vi.unstubAllGlobals());

/** A response whose body is `chunks` chunks of 1 MiB; `pulled` counts how many the reader took. */
function endlessBody(chunks: number, headers: Record<string, string> = {}) {
  const state = { pulled: 0 };
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (state.pulled >= chunks) return controller.close();
        state.pulled++;
        controller.enqueue(new Uint8Array(MiB));
      },
    },
    { highWaterMark: 0 },
  );
  return { state, response: new Response(body, { status: 200, headers }) };
}

describe("downloading a sealed file", () => {
  it("refuses a storage address Testamur doesn't trust, without contacting it", async () => {
    const spy = vi.fn();
    vi.stubGlobal("fetch", spy);
    for (const url of [
      "https://evil.example/sealed.qseal",
      "http://abc123.public.blob.vercel-storage.com/sealed.qseal",
      "https://abc123.public.blob.vercel-storage.com.evil.example/sealed.qseal",
      "https://user:pw@abc123.public.blob.vercel-storage.com/sealed.qseal",
      "data:application/octet-stream;base64,AAAA",
      "javascript:alert(1)",
      "not a url",
    ]) {
      await expect(downloadEnvelope(url), url).rejects.toThrow(/storage address/);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it("stops reading a body larger than a sealed 5 MB transcript, even with no content-length", async () => {
    const { state, response } = endlessBody(40);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    await expect(downloadEnvelope(TRUSTED)).rejects.toThrow(REFUSALS.tooBig);
    expect(state.pulled * MiB).toBeLessThanOrEqual(MAX_ENVELOPE_BYTES + 2 * MiB);
  });

  it("refuses a body larger than it declared, and a declared size over the limit", async () => {
    const lying = endlessBody(10, { "content-length": "100" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(lying.response));
    await expect(downloadEnvelope(TRUSTED)).rejects.toThrow(REFUSALS.tooBig);
    const declared = endlessBody(1, { "content-length": String(MAX_ENVELOPE_BYTES + 1) });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(declared.response));
    await expect(downloadEnvelope(TRUSTED)).rejects.toThrow(REFUSALS.tooBig);
    expect(declared.state.pulled).toBe(0);
  });

  it("asks for the file without cookies or a referrer, and refuses redirects", async () => {
    const spy = vi.fn().mockResolvedValue(new Response(new Uint8Array(10)));
    vi.stubGlobal("fetch", spy);
    await downloadEnvelope(TRUSTED);
    expect(spy).toHaveBeenCalledWith(TRUSTED, expect.objectContaining({ redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" }));
  });

  it("downloads a file from a trusted store and from the local test store", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(new Uint8Array([1, 2, 3]))));
    expect((await downloadEnvelope(TRUSTED)).length).toBe(3);
    expect((await downloadEnvelope("http://127.0.0.1:8787/x.qseal")).length).toBe(3);
  });

  it("openTranscript checks the address even when a custom downloader is given", async () => {
    const downloader = vi.fn();
    const record = { docHash: `0x${"11".repeat(32)}` as const, envelopeHash: `0x${"22".repeat(32)}` as const, storageURI: "https://evil.example/x" };
    await expect(openTranscript(record, "{}", downloader)).rejects.toThrow(/storage address/);
    expect(downloader).not.toHaveBeenCalled();
  });

  it("openTranscript refuses an untrusted storage address before downloading anything", async () => {
    const spy = vi.fn();
    vi.stubGlobal("fetch", spy);
    const record = { docHash: `0x${"11".repeat(32)}` as const, envelopeHash: `0x${"22".repeat(32)}` as const, storageURI: "https://evil.example/x" };
    await expect(openTranscript(record, "{}")).rejects.toThrow(/storage address/);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("reading a transcript's status", () => {
  const unknown = [0, "0x0000000000000000000000000000000000000000", 0n, 0n] as const;
  const client = (blockAgeSeconds: number) => {
    const now = Math.floor(Date.now() / 1000);
    return {
      readContract: vi.fn().mockResolvedValue(unknown),
      getBlock: vi.fn().mockResolvedValue({ number: 777n, timestamp: BigInt(now - blockAgeSeconds) }),
    };
  };
  const docHash = `0x${"ab".repeat(32)}` as const;

  it("refuses to answer from a chain that stopped producing blocks", async () => {
    await expect(readStatus(client(3 * 3600) as never, docHash)).rejects.toThrow(/recent block/);
  });

  it("reports the block it checked at", async () => {
    const status = await readStatus(client(5) as never, docHash);
    expect(status).toMatchObject({ state: "unknown", checkedBlock: 777n });
  });

  it("passes a network failure on instead of answering", async () => {
    const down = { readContract: vi.fn().mockRejectedValue(new Error("boom")), getBlock: vi.fn().mockRejectedValue(new Error("boom")) };
    await expect(readStatus(down as never, docHash)).rejects.toThrow();
  });
});

describe("messages for failures", () => {
  it("says it couldn't check when QoreChain can't be reached, times out or rate-limits", () => {
    const unreachable = new HttpRequestError({ url: "https://evm-testnet.qore.host", status: 429 });
    const timeout = new TimeoutError({ body: {}, url: "https://evm-testnet.qore.host" });
    for (const error of [unreachable, timeout]) expect(refusalFor(error)).toMatch(/couldn't reach QoreChain, so this couldn't be checked/);
  });

  it("doesn't say a card is missing when the registry has its hash but the event couldn't be read", () => {
    const unread = new QoreSealError("CARD_INVALID", "No CardPublished event", { reason: "not-found" });
    expect(refusalFor(unread)).toMatch(/couldn't be read/);
    expect(refusalFor(unread)).not.toBe(REFUSALS.noCard);
    const missing = new QoreSealError("CARD_INVALID", "has not published a card", { reason: "not-published" });
    expect(refusalFor(missing)).toBe(REFUSALS.noCard);
  });
});

describe("dropped files", () => {
  const file = (size: number) => ({ name: "t.pdf", size, arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(size)) });

  it("refuses a file over 5 MB without reading or hashing it", async () => {
    const big = file(5 * MiB + 1);
    await expect(readPdf(big as never)).rejects.toThrow(REFUSALS.tooBig);
    expect(big.arrayBuffer).not.toHaveBeenCalled();
  });

  it("hashes a file at the limit", async () => {
    const edge = file(5 * MiB);
    expect((await readPdf(edge as never)).bytes.length).toBe(5 * MiB);
  });
});

describe("response headers", () => {
  it("vercel.json sends nosniff, no-referrer and a frame ban on every route", () => {
    const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
      headers?: { source: string; headers: { key: string; value: string }[] }[];
    };
    const all = config.headers?.find((h) => h.source === "/(.*)")?.headers ?? [];
    const value = (key: string) => all.find((h) => h.key === key)?.value;
    expect(value("X-Content-Type-Options")).toBe("nosniff");
    expect(value("Referrer-Policy")).toBe("no-referrer");
    expect(value("X-Frame-Options")).toBe("DENY");
  });
});
