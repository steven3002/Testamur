import { describe, expect, it } from "vitest";

import { buildVerdict, verdictText, waitingSteps } from "../src/features/checker/checkModel.js";
import type { TranscriptStatus } from "../src/features/checker/CheckerPage.js";
import { MESSAGES } from "../src/ui/messages.js";
import { formatDate, revokedMessage, withdrawnMessage } from "../src/ui/refusals.js";

const issuer = "0x228bFAE0323574366FAa65bbD4BC7f860B3488E8" as const;
const issuedAt = new Date("2026-12-01T03:25:41Z");
const revokedAt = new Date("2026-12-01T03:28:59Z");
const withdrawnAt = new Date("2026-12-01T03:27:00Z");

const genuine: TranscriptStatus = { state: "genuine", issuer, issuedAt, issuerAccredited: true, checkedBlock: 5n };
const states = (v: ReturnType<typeof buildVerdict>) => v.steps.map((s) => s.state);

describe("the verdict", () => {
  it("is Genuine only when the record exists, isn't revoked and the issuer is accredited", () => {
    const v = buildVerdict({ stage: "done", status: genuine });
    expect(v.kind).toBe("genuine");
    expect(v.tone).toBe("genuine");
    expect(states(v)).toEqual(["passed", "passed", "passed", "passed"]);
    expect(v.sentence).toBe(`Genuine: issued by 0x228b…88E8, accredited, on ${formatDate(issuedAt)}.`);
    expect(v.assertive).toBe(false);
  });

  it("is Not on record for a fingerprint the registry doesn't hold: step 2 fails, the rest are skipped", () => {
    const v = buildVerdict({ stage: "done", status: { state: "unknown", checkedBlock: 5n } });
    expect(v.kind).toBe("not-on-record");
    expect(v.tone).toBe("bad");
    expect(states(v)).toEqual(["passed", "failed", "skipped", "skipped"]);
    expect(v.sentence).toBe(MESSAGES.notOnRecord);
    expect(v.assertive).toBe(true);
  });

  it("is Revoked with the registry's own date: step 4 fails after three passes", () => {
    const v = buildVerdict({ stage: "done", status: { ...genuine, state: "revoked", revokedAt } });
    expect(v.kind).toBe("revoked");
    expect(v.sentence).toBe(revokedMessage(revokedAt));
    expect(states(v)).toEqual(["passed", "passed", "passed", "failed"]);
    expect(v.assertive).toBe(true);
  });

  it("is never green when the issuer's accreditation was withdrawn", () => {
    const status: TranscriptStatus = { ...genuine, issuerAccredited: false, accreditationWithdrawnAt: withdrawnAt };
    const v = buildVerdict({ stage: "done", status });
    expect(v.kind).toBe("attention");
    expect(v.tone).toBe("warn");
    expect(v.sentence).toBe(withdrawnMessage(issuedAt, withdrawnAt));
    expect(states(v)).toEqual(["passed", "passed", "attention", "passed"]);
  });

  it("is never green for an issuer that isn't accredited, even with no withdrawal on record", () => {
    const v = buildVerdict({ stage: "done", status: { ...genuine, issuerAccredited: false } });
    expect(v.kind).toBe("attention");
    expect(v.tone).not.toBe("genuine");
  });

  it("shows a revoked transcript as revoked even when its issuer was withdrawn too", () => {
    const status: TranscriptStatus = { ...genuine, state: "revoked", revokedAt, issuerAccredited: false, accreditationWithdrawnAt: withdrawnAt };
    const v = buildVerdict({ stage: "done", status });
    expect(v.kind).toBe("revoked");
    expect(states(v)).toEqual(["passed", "passed", "attention", "failed"]);
  });

  it("says Couldn't check when the answer couldn't be had: neither genuine nor not genuine", () => {
    const v = buildVerdict({ stage: "error", message: MESSAGES.couldNotCheck, hashed: true });
    expect(v.kind).toBe("couldnt-check");
    expect(v.tone).toBe("idle");
    expect(v.word).toBe("Couldn't check");
    expect(states(v)).toEqual(["passed", "unavailable", "waiting", "waiting"]);
    expect(v.steps.some((s) => s.state === "passed" && s.id !== "fingerprint")).toBe(false);
  });

  it("refuses a file that isn't a PDF before any lookup", () => {
    const v = buildVerdict({ stage: "refused", message: MESSAGES.notAPdf });
    expect(v.word).toBe("Not a PDF");
    expect(v.sentence).toBe("This isn't a PDF. Choose the transcript PDF you were given.");
    expect(states(v)).toEqual(["waiting", "waiting", "waiting", "waiting"]);
  });

  it("passes only the fingerprint step while the registry is being asked", () => {
    const v = buildVerdict({ stage: "checking", fileName: "transcript.pdf" });
    expect(states(v)).toEqual(["passed", "checking", "waiting", "waiting"]);
    expect(v.tone).toBe("checking");
  });

  it("gives every kind of result a different tone or word, so none can be mistaken for another", () => {
    const results = [
      buildVerdict({ stage: "done", status: genuine }),
      buildVerdict({ stage: "done", status: { state: "unknown" } }),
      buildVerdict({ stage: "done", status: { ...genuine, state: "revoked", revokedAt } }),
      buildVerdict({ stage: "done", status: { ...genuine, issuerAccredited: false } }),
      buildVerdict({ stage: "error", message: "x", hashed: true }),
    ];
    expect(new Set(results.map((r) => r.word)).size).toBe(results.length);
  });

  it("starts with four waiting checks", () => {
    expect(waitingSteps().map((s) => s.state)).toEqual(["waiting", "waiting", "waiting", "waiting"]);
  });

  it("writes the result as plain text", () => {
    const text = verdictText(buildVerdict({ stage: "done", status: genuine }));
    expect(text).toContain("Genuine (QoreChain testnet)");
    expect(text).toContain("1. Fingerprint made in your browser: passed");
    expect(text).toContain("4. Not revoked: passed");
  });
});
