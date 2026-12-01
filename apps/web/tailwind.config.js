/**
 * Design tokens. The test `test/contrast.test.ts` reads this file and checks every text and boundary pair
 * against WCAG 2.2 AA, so a change here that breaks a ratio fails the tests.
 *
 * Palette: warm off-white surfaces, near-black ink and a violet accent. Status colours have fixed meanings
 * and are always shown with an icon and a word.
 */
export const palette = {
  ink: "#0E0E12",
  ink2: "#18181D",
  paper: "#FAF9F6",
  sheet: "#FFFFFF",
  mist: "#F2F2F0",
  lavender: "#E5DDFD",
  // Decorative dividers only. Never the boundary of a control.
  line: "#E4E2DC",
  // Boundaries of inputs, drop zones and unselected controls (3:1 or more on paper, sheet and mist).
  control: "#85858F",
  muted: "#55555E",
  violet: "#7C3AED",
  "violet-deep": "#6D28D9",
  "violet-dark": "#5B21B6",
  // Light text and rings on ink surfaces.
  "on-ink": "#FFFFFF",
  "on-ink-muted": "#C9C9D1",
  "ring-on-ink": "#C4B5FD",
  // Fixed status colours: text and icon, with a tint to sit on.
  genuine: "#157347",
  "genuine-tint": "#E7F4EC",
  bad: "#B42318",
  "bad-tint": "#FDECEA",
  warn: "#8A4B00",
  "warn-tint": "#FDF1E0",
  idle: "#4B5468",
  "idle-tint": "#EEF0F4",
  checking: "#6D28D9",
  "checking-tint": "#F1ECFE",
  "demo-ink": "#5B3A00",
  "demo-bg": "#FDE7B0",
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: palette,
      fontFamily: {
        display: ['"Barlow Condensed"', '"Arial Narrow"', "sans-serif"],
        sans: ['"Inter Variable"', "Inter", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        float: "0 14px 35px rgba(14, 14, 18, 0.07)",
      },
      keyframes: {
        press: { "0%": { opacity: "0", transform: "scale(1.08)" }, "100%": { opacity: "1", transform: "scale(1)" } },
        rise: { "0%": { opacity: "0", transform: "translateY(6px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
      },
      animation: {
        press: "press 240ms cubic-bezier(0.2, 0, 0, 1) both",
        rise: "rise 180ms cubic-bezier(0.2, 0, 0, 1) both",
      },
    },
  },
  plugins: [],
};
