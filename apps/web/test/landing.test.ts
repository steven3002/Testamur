import { readFileSync } from "node:fs";
import { keccak256 } from "viem";
import { describe, expect, it } from "vitest";

import { DEMOS } from "../src/features/landing/demoFiles.js";
import { acceptPdf, hasPdfHeader, looksLikePdf } from "../src/ui/FilePicker.js";
import { MESSAGES } from "../src/ui/messages.js";
import { REFUSALS } from "../src/ui/refusals.js";

const demo = (id: string) => new Uint8Array(readFileSync(new URL(`../public/demo/demo-${id}.dat`, import.meta.url)));

describe("the file picker", () => {
  it("recognises a PDF by its name or type, and by its header", () => {
    expect(looksLikePdf({ name: "a.pdf", type: "" })).toBe(true);
    expect(looksLikePdf({ name: "a", type: "application/pdf" })).toBe(true);
    expect(looksLikePdf({ name: "a.txt", type: "text/plain" })).toBe(false);
    expect(hasPdfHeader(new TextEncoder().encode("%PDF-1.4\n"))).toBe(true);
    expect(hasPdfHeader(new TextEncoder().encode("hello"))).toBe(false);
    expect(hasPdfHeader(new Uint8Array())).toBe(false);
  });

  it("refuses a wrong type before reading it, and a renamed non-PDF after", async () => {
    const text = new File(["hello"], "notes.txt", { type: "text/plain" });
    expect(await acceptPdf(text)).toEqual({ refused: MESSAGES.notAPdf });
    const renamed = new File(["not a pdf"], "fake.pdf", { type: "application/pdf" });
    expect(await acceptPdf(renamed)).toEqual({ refused: MESSAGES.notAPdf });
  });

  it("hashes a real PDF in memory and refuses one over 5 MB", async () => {
    const ok = await acceptPdf(new File([demo("revoked")], "demo-revoked.pdf", { type: "application/pdf" }));
    expect("pdf" in ok && ok.pdf.docHash).toBe(keccak256(demo("revoked")));
    const big = { name: "big.pdf", type: "application/pdf", size: 5 * 1024 * 1024 + 1, arrayBuffer: async () => new ArrayBuffer(0) } as unknown as File;
    expect(await acceptPdf(big)).toEqual({ refused: REFUSALS.tooBig });
  });
});

describe("the demo files", () => {
  // Fingerprints read from the v2 registry on 1 December 2026 (see the status of each in demoFiles.ts).
  const recorded = {
    genuine: "0x59b0d6d29eb7ae8b8aba55c415bc23128518a551b91563a9c134bfe905889fa5",
    revoked: "0x09e0c4cae2edccb4443d0470557daebe3201346dd15fa2ef9689430ca255a853",
    tampered: "0xaff3f12745aa2a441f7315c85574e3176f4df763a06ae7db30f2c6d33b7a4e0c",
  };

  it("are the files whose fingerprints were checked against the registry", () => {
    for (const d of DEMOS) expect(keccak256(demo(d.id)), d.id).toBe(recorded[d.id]);
  });

  it("have a tampered copy that differs from the revoked one by one byte", () => {
    const a = demo("revoked");
    const b = demo("tampered");
    expect(a.length).toBe(b.length);
    expect(a.filter((byte, i) => byte !== b[i]).length).toBe(1);
  });

  it("start with the PDF header, and say they are synthetic", () => {
    for (const d of DEMOS) {
      const bytes = demo(d.id);
      expect(hasPdfHeader(bytes), d.id).toBe(true);
      expect(Buffer.from(bytes.slice(0, 4000)).toString("latin1")).toContain("DEMO DATA - synthetic transcript");
    }
  });

  it("are served under names that don't end in .pdf, and saved as .pdf", () => {
    for (const d of DEMOS) {
      expect(d.url.endsWith(".dat")).toBe(true);
      expect(d.fileName.endsWith(".pdf")).toBe(true);
    }
  });
});
