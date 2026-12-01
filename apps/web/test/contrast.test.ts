import { describe, expect, it } from "vitest";

// @ts-expect-error the Tailwind config is plain JavaScript
import { palette } from "../tailwind.config.js";
import { contrast } from "../src/ui/contrast.js";

const p = palette as Record<string, string>;

/** [foreground, background, needed ratio, what it is]. 4.5 for text, 3 for large text, controls and icons. */
const PAIRS: [string, string, number, string][] = [
  ["ink", "paper", 4.5, "body text on the page"],
  ["ink", "sheet", 4.5, "body text on a card"],
  ["ink", "mist", 4.5, "text on a grey panel"],
  ["ink", "lavender", 4.5, "text on a lavender card"],
  ["muted", "paper", 4.5, "secondary text on the page"],
  ["muted", "sheet", 4.5, "secondary text on a card"],
  ["muted", "mist", 4.5, "secondary text on a grey panel"],
  ["violet", "paper", 4.5, "accent text on the page"],
  ["violet", "sheet", 4.5, "accent text on a card"],
  ["on-ink", "violet", 4.5, "button text on the accent"],
  ["on-ink", "violet-deep", 4.5, "button text on the hovered accent"],
  ["violet-deep", "lavender", 4.5, "accent text on lavender"],
  ["violet-dark", "lavender", 4.5, "active menu item"],
  ["violet-deep", "sheet", 4.5, "links on a card"],
  ["violet-deep", "paper", 4.5, "links on the page"],
  ["on-ink", "ink", 4.5, "text on the footer"],
  ["on-ink-muted", "ink", 4.5, "secondary text on the footer"],
  ["on-ink", "ink2", 4.5, "button hover on ink"],
  ["genuine", "sheet", 4.5, "genuine text on a card"],
  ["genuine", "genuine-tint", 4.5, "genuine text on its tint"],
  ["bad", "sheet", 4.5, "not-genuine text on a card"],
  ["bad", "bad-tint", 4.5, "not-genuine text on its tint"],
  ["on-ink", "bad", 4.5, "danger button text"],
  ["warn", "sheet", 4.5, "needs-attention text on a card"],
  ["warn", "warn-tint", 4.5, "needs-attention text on its tint"],
  ["idle", "sheet", 4.5, "couldn't-check text on a card"],
  ["idle", "idle-tint", 4.5, "couldn't-check text on its tint"],
  ["checking", "sheet", 4.5, "checking text on a card"],
  ["checking", "checking-tint", 4.5, "checking text on its tint"],
  ["demo-ink", "demo-bg", 4.5, "demo chip"],
  // Boundaries of controls and meaningful graphics: 3:1.
  ["control", "paper", 3, "input border on the page"],
  ["control", "sheet", 3, "input border on a card"],
  ["control", "mist", 3, "input border on a grey panel"],
  ["violet", "sheet", 3, "focus ring on a card"],
  ["violet", "paper", 3, "focus ring on the page"],
  ["violet", "lavender", 3, "focus ring on lavender"],
  ["ring-on-ink", "ink", 3, "focus ring on ink"],
  ["genuine", "paper", 3, "genuine icon on the page"],
  ["bad", "paper", 3, "not-genuine icon on the page"],
  ["warn", "paper", 3, "needs-attention icon on the page"],
  ["idle", "paper", 3, "couldn't-check icon on the page"],
];

describe("palette contrast (WCAG 2.2 AA)", () => {
  for (const [fg, bg, needed, what] of PAIRS) {
    it(`${what}: ${fg} on ${bg} is at least ${needed}:1`, () => {
      expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(needed);
    });
  }

  it("keeps the decorative divider out of the control pairs", () => {
    expect(contrast(p.line, p.sheet)).toBeLessThan(3);
    expect(PAIRS.some(([fg]) => fg === "line")).toBe(false);
  });

  it("gives each status its own colour", () => {
    const colours = [p.genuine, p.bad, p.warn, p.idle, p.checking];
    expect(new Set(colours).size).toBe(colours.length);
  });
});
