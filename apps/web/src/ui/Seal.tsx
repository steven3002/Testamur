import type { StepState, Tone } from "../features/checker/checkModel.js";

/** Stroke colour for one segment of the ring, by how its check ended. Colour repeats what the words say. */
export const SEGMENT_COLOUR: Record<StepState, string> = {
  passed: "#157347",
  failed: "#B42318",
  attention: "#8A4B00",
  checking: "#6D28D9",
  waiting: "#85858F",
  skipped: "#85858F",
  unavailable: "#4B5468",
};

export const TONE_COLOUR: Record<Tone, string> = {
  genuine: "#157347",
  bad: "#B42318",
  warn: "#8A4B00",
  idle: "#4B5468",
  checking: "#6D28D9",
};

export type SealMark = "check" | "strike" | "cross" | "alert" | "question" | "none";

interface SealProps {
  tone: Tone;
  mark: SealMark;
  /** One state per check: the ring is drawn as one arc for each. */
  ring?: StepState[];
  className?: string;
}

/** An arc of the circle of radius 29, from `from` to `to` degrees (0 at the top, clockwise). */
function arc(from: number, to: number): string {
  const point = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [32 + 29 * Math.cos(a), 32 + 29 * Math.sin(a)].map((n) => n.toFixed(2));
  };
  const [x1, y1] = point(from);
  const [x2, y2] = point(to);
  return `M${x1} ${y1} A29 29 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

/**
 * The lattice seal: a circle with the post-quantum lattice inside, a ring of one arc per check, and a mark for
 * the verdict. It is decoration: the verdict's word and icon beside it carry the meaning.
 */
export function Seal({ tone, mark, ring, className = "h-24 w-24" }: SealProps) {
  const colour = TONE_COLOUR[tone];
  const count = ring?.length ?? 0;
  const gap = 12;
  const span = count ? 360 / count - gap : 0;
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="25" fill="#FFFFFF" />
      {ring?.map((state, i) => (
        <path
          key={i}
          d={arc(i * (360 / count) + gap / 2, i * (360 / count) + gap / 2 + span)}
          stroke={SEGMENT_COLOUR[state]}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={state === "skipped" || state === "waiting" ? "1 7" : undefined}
        />
      ))}
      {!ring && <circle cx="32" cy="32" r="29" stroke={colour} strokeWidth="3" />}
      <g stroke="#0E0E12" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.9">
        <path d="M32 14 50 32 32 50 14 32Z" />
        <path d="M23 23 41 41M41 23 23 41" />
        <path d="M32 14V50M14 32H50" opacity="0.35" />
      </g>
      <circle cx="32" cy="32" r="3.2" fill="#7C3AED" />
      {mark !== "none" && (
        <g>
          <circle cx="49" cy="49" r="11" fill={colour} stroke="#FFFFFF" strokeWidth="2.5" />
          <g stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            {mark === "check" && <path d="m44 49.5 3.3 3.3L54 46" />}
            {mark === "cross" && <path d="m45 45 8 8M53 45l-8 8" />}
            {mark === "strike" && <path d="M43.5 54.5 54.5 43.5" />}
            {mark === "alert" && (
              <>
                <path d="M49 43.5v6.5" />
                <path d="M49 54.2h.01" />
              </>
            )}
            {mark === "question" && (
              <>
                <path d="M46.2 46.6a3 3 0 1 1 4.6 2.5c-1 .7-1.8 1.2-1.8 2.4" />
                <path d="M49 55h.01" />
              </>
            )}
          </g>
        </g>
      )}
      {mark === "strike" && <path d="M12 52 52 12" stroke={colour} strokeWidth="3" strokeLinecap="round" opacity="0.9" />}
    </svg>
  );
}
