import { HttpRequestError } from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { encodeAuthorisation, envelopePathname } from "../src/features/issue/uploadEnvelope.js";

const simulate = vi.fn();
vi.mock("viem", async (importOriginal) => ({
  ...(await importOriginal<typeof import("viem")>()),
  createPublicClient: () => ({ simulateContract: simulate }),
}));

const { default: handler } = await import("../server/upload.js");

const auth = {
  registrar: "0x228bFAE0323574366FAa65bbD4BC7f860B3488E8",
  docHash: `0x${"ab".repeat(32)}`,
  recipient: "0xc6f31E6F3012bfEb958Bfd509d08376bF9DEa6Fc",
  envelopeHash: `0x${"cd".repeat(32)}`,
  nonce: 12345n,
  deadline: 1_900_000_000n,
  signature: "0x0102",
} as const;

const tokenRequest = (over: Partial<{ pathname: string; clientPayload: string | null }> = {}) =>
  new Request("http://localhost/api/upload", {
    method: "POST",
    body: JSON.stringify({
      type: "blob.generate-client-token",
      payload: { pathname: envelopePathname(auth.docHash), clientPayload: encodeAuthorisation(auth), multipart: false, ...over },
    }),
  });

beforeEach(() => {
  simulate.mockReset();
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_teststore_secret");
});

describe("the upload route", () => {
  it("hands out a token only when the registry would accept the signed issue", async () => {
    simulate.mockResolvedValue({});
    const res = await handler(tokenRequest());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ type: "blob.generate-client-token", clientToken: expect.any(String) });
    expect(simulate).toHaveBeenCalledWith(
      expect.objectContaining({
        functionName: "issue",
        account: auth.registrar,
        args: [auth.docHash, auth.recipient, "", auth.envelopeHash, auth.nonce, auth.deadline, auth.signature],
      }),
    );
  });

  it("refuses when the registry refuses, and when the registry can't be reached", async () => {
    simulate.mockRejectedValue(new Error("revert"));
    expect((await handler(tokenRequest())).status).toBe(400);
    simulate.mockRejectedValue(new HttpRequestError({ url: "https://evm-testnet.qore.host", status: 503 }));
    const res = await handler(tokenRequest());
    expect(res.status).toBe(400);
    expect(JSON.stringify(await res.json())).toMatch(/couldn't reach QoreChain/);
  });

  it("refuses a file name that isn't the transcript's, and a missing or malformed approval", async () => {
    simulate.mockResolvedValue({});
    expect((await handler(tokenRequest({ pathname: "sealed/other.qseal" }))).status).toBe(400);
    expect((await handler(tokenRequest({ clientPayload: null }))).status).toBe(400);
    expect((await handler(tokenRequest({ clientPayload: "{}" }))).status).toBe(400);
    expect(simulate).not.toHaveBeenCalled();
  });

  it("refuses a request body that is far larger than any approval, before parsing it", async () => {
    simulate.mockResolvedValue({});
    const huge = new Request("http://localhost/api/upload", { method: "POST", body: JSON.stringify({ filler: "x".repeat(200_000) }) });
    expect((await handler(huge)).status).toBe(413);
    expect(simulate).not.toHaveBeenCalled();
  });

  it("refuses anything but POST, and a forged upload-completed callback", async () => {
    expect((await handler(new Request("http://localhost/api/upload"))).status).toBe(405);
    const forged = new Request("http://localhost/api/upload", {
      method: "POST",
      body: JSON.stringify({ type: "blob.upload-completed", payload: { blob: { url: "https://evil.example" }, tokenPayload: "x" } }),
    });
    expect((await handler(forged)).status).toBe(400);
  });
});
