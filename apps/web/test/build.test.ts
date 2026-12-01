import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { afterAll, describe, expect, it } from "vitest";

import { PREVIEW_MARKER } from "../src/features/preview/StatesPreview.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "testamur-build-"));
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("the production build", () => {
  it("leaves the development-only states page out", async () => {
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      await build({ root, logLevel: "silent", build: { outDir: out, emptyOutDir: true, reportCompressedSize: false } });
    } finally {
      if (before === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = before;
    }
    const files = readdirSync(join(out, "assets")).filter((f) => f.endsWith(".js") || f.endsWith(".css"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(join(out, "assets", file), "utf8");
      expect(text.includes(PREVIEW_MARKER), file).toBe(false);
      expect(text.includes("/dev/states"), file).toBe(false);
    }
    expect(files.some((f) => /StatesPreview/i.test(f))).toBe(false);
  }, 240_000);

  it("ships the demo files and no other transcript", () => {
    const demo = readdirSync(join(out, "demo")).sort();
    expect(demo).toEqual(["demo-genuine.dat", "demo-revoked.dat", "demo-tampered.dat"]);
  });
});
