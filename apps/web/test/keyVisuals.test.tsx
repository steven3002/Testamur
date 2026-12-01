import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

// @ts-expect-error the Tailwind config is plain JavaScript
import { palette } from "../tailwind.config.js";
import { demoLabel } from "../src/chain/demoLabels.js";
import { buildVerdict } from "../src/features/checker/checkModel.js";
import type { TranscriptStatus } from "../src/features/checker/CheckerPage.js";
import { EnvelopeCard } from "../src/ui/EnvelopeCard.js";
import { SEGMENT_COLOUR, TONE_COLOUR } from "../src/ui/Seal.js";
import { StepList, VerificationPath, STATE_WORD } from "../src/ui/VerificationPath.js";

const p = palette as Record<string, string>;
const issuer = "0x228bFAE0323574366FAa65bbD4BC7f860B3488E8" as const;
const base: TranscriptStatus = { state: "genuine", issuer, issuedAt: new Date("2026-12-01T13:05:00Z"), issuerAccredited: true };

describe("the seal's colours", () => {
  it("are the palette's status colours, so the drawing and the words agree", () => {
    expect(SEGMENT_COLOUR.passed.toLowerCase()).toBe(p.genuine.toLowerCase());
    expect(SEGMENT_COLOUR.failed.toLowerCase()).toBe(p.bad.toLowerCase());
    expect(SEGMENT_COLOUR.attention.toLowerCase()).toBe(p.warn.toLowerCase());
    expect(SEGMENT_COLOUR.unavailable.toLowerCase()).toBe(p.idle.toLowerCase());
    expect(SEGMENT_COLOUR.checking.toLowerCase()).toBe(p.checking.toLowerCase());
    expect(SEGMENT_COLOUR.waiting.toLowerCase()).toBe(p.control.toLowerCase());
    expect(TONE_COLOUR.genuine.toLowerCase()).toBe(p.genuine.toLowerCase());
    expect(TONE_COLOUR.bad.toLowerCase()).toBe(p.bad.toLowerCase());
    expect(TONE_COLOUR.warn.toLowerCase()).toBe(p.warn.toLowerCase());
    expect(TONE_COLOUR.idle.toLowerCase()).toBe(p.idle.toLowerCase());
  });
});

describe("the verification path", () => {
  const kinds: [string, ReturnType<typeof buildVerdict>][] = [
    ["genuine", buildVerdict({ stage: "done", status: base })],
    ["revoked", buildVerdict({ stage: "done", status: { ...base, state: "revoked", revokedAt: new Date("2026-12-01T13:08:00Z") } })],
    ["not on record", buildVerdict({ stage: "done", status: { state: "unknown" } })],
    ["needs attention", buildVerdict({ stage: "done", status: { ...base, issuerAccredited: false, accreditationWithdrawnAt: new Date("2026-12-01T13:07:00Z") } })],
    ["couldn't check", buildVerdict({ stage: "error", message: "x", hashed: true })],
  ];

  for (const [name, verdict] of kinds) {
    it(`says every step in words as well as colour: ${name}`, () => {
      const html = renderToStaticMarkup(<VerificationPath verdict={verdict} />).replace(/&#x27;/g, "'");
      for (const step of verdict.steps) {
        expect(html).toContain(step.title);
        expect(html).toContain(STATE_WORD[step.state].replace("…", "…"));
      }
      expect(html).toContain(verdict.word);
      expect(html).toContain("QoreChain testnet");
      expect(html).toContain('aria-hidden="true"');
      // The checks are a real ordered list, and the verdict is the page's heading for them.
      expect(html).toContain("<ol");
      expect(html).toContain('<h2 id="verdict"');
    });
  }

  it("never shows a pass after a failed check", () => {
    const html = renderToStaticMarkup(<StepList steps={kinds[2][1].steps} label="x" />);
    expect(html.indexOf("Failed")).toBeLessThan(html.indexOf("Skipped"));
    expect(html.split("Passed").length - 1).toBe(1);
  });
});

describe("the envelope card", () => {
  it("shows who can open, download and read it, and records no delivery or reading", () => {
    const html = renderToStaticMarkup(<EnvelopeCard status="recorded" to="0xc6f31E6F3012bfEb958Bfd509d08376bF9DEa6Fc" from={issuer} accredited cardPublished issuedAt={new Date("2026-12-01T13:05:00Z")} />);
    expect(html).toContain("Can open");
    expect(html).toContain("Can download");
    expect(html).toContain("Can read it without the key file");
    expect(html).toContain("Nobody.");
    expect(html).toContain("It records no delivery and no reading");
    expect(html.toLowerCase()).not.toMatch(/delivered|read receipt|opened by/);
    expect(html).toContain("label from this site, not on chain");
  });

  it("marks a revoked record with its date and keeps who can open it unchanged", () => {
    const html = renderToStaticMarkup(<EnvelopeCard status="revoked" revokedAt={new Date("2026-12-01T13:08:00Z")} to="0xc6f31E6F3012bfEb958Bfd509d08376bF9DEa6Fc" />);
    expect(html).toContain("Revoked, 1 December 2026");
    expect(html).toContain("Can open");
  });

  it("names no one in explanatory mode", () => {
    const html = renderToStaticMarkup(<EnvelopeCard status="recorded" explain />);
    expect(html).not.toContain("0x");
    expect(html).toContain("The receiving institution");
  });
});

describe("demo labels", () => {
  it("label only the listed demo accounts, and nothing else", () => {
    expect(demoLabel(issuer)).toBe("Demo registrar");
    expect(demoLabel(issuer.toLowerCase())).toBe("Demo registrar");
    expect(demoLabel("0x0000000000000000000000000000000000000001")).toBeUndefined();
    expect(demoLabel("not an address")).toBeUndefined();
    expect(demoLabel(undefined)).toBeUndefined();
  });
});
