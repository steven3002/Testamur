import { describe, expect, it } from "vitest";

import type { TranscriptStatus } from "../src/features/checker/CheckerPage.js";
import { buildOpenVerdict } from "../src/features/inbox/inboxModel.js";
import { REFUSALS } from "../src/ui/refusals.js";

const issuer = "0x228bFAE0323574366FAa65bbD4BC7f860B3488E8" as const;
const genuine: TranscriptStatus = { state: "genuine", issuer, issuedAt: new Date("2026-12-01T13:05:00Z"), issuerAccredited: true };
const states = (v: ReturnType<typeof buildOpenVerdict>) => v.steps.map((s) => s.state);

describe("opening a transcript in the inbox", () => {
  it("is Genuine only after the file downloaded, opened and matched, and the chain agreed", () => {
    const v = buildOpenVerdict({ stage: "done", status: genuine });
    expect(v.kind).toBe("genuine");
    expect(states(v)).toEqual(["passed", "passed", "passed", "passed", "passed"]);
    expect(v.steps.map((s) => s.id)).toEqual(["download", "open", "found", "accredited", "not-revoked"]);
  });

  it("shows a revoked transcript as revoked after it opened", () => {
    const v = buildOpenVerdict({ stage: "done", status: { ...genuine, state: "revoked", revokedAt: new Date("2026-12-01T13:08:00Z") } });
    expect(v.kind).toBe("revoked");
    expect(states(v).slice(0, 2)).toEqual(["passed", "passed"]);
    expect(states(v).at(-1)).toBe("failed");
  });

  it("says Couldn't fetch when the download fails, and implies nothing about the transcript", () => {
    const v = buildOpenVerdict({ stage: "fetch-failed", message: "The sealed file couldn't be downloaded (HTTP 404)." });
    expect(v.kind).toBe("couldnt-fetch");
    expect(v.tone).toBe("idle");
    expect(v.sentence).toContain("says nothing about whether the transcript is genuine");
    expect(states(v)).toEqual(["unavailable", "waiting", "waiting", "waiting", "waiting"]);
    expect(v.steps[0].stateWord).toBe("Couldn't fetch");
  });

  it("says Can't open with the unchanged refusal when the file was changed or isn't for you", () => {
    const v = buildOpenVerdict({ stage: "cant-open", message: REFUSALS.notForYou });
    expect(v.kind).toBe("cant-open");
    expect(v.sentence).toBe("This file was changed or isn't for you.");
    expect(states(v)).toEqual(["passed", "failed", "skipped", "skipped", "skipped"]);
  });

  it("says Couldn't check, not genuine, when the file opened but the chain didn't answer", () => {
    const v = buildOpenVerdict({ stage: "status-failed", message: "We couldn't reach QoreChain." });
    expect(v.kind).toBe("couldnt-check");
    expect(v.word).not.toBe("Genuine");
    expect(states(v)).toEqual(["passed", "passed", "unavailable", "waiting", "waiting"]);
  });

  it("walks through the downloading and opening stages", () => {
    expect(states(buildOpenVerdict({ stage: "downloading" }))[0]).toBe("checking");
    expect(states(buildOpenVerdict({ stage: "opening" })).slice(0, 2)).toEqual(["passed", "checking"]);
  });
});
