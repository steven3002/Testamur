import { CircleCheck, CircleDashed, CircleHelp, CircleX, Loader, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { NETWORK, type CheckStep, type StepState, type Verdict } from "../features/checker/checkModel.js";
import { Seal, type SealMark } from "./Seal.js";
import { TONE_CLASSES, VERDICT_ICONS } from "./tone.js";

const STATE_ICON: Record<StepState, LucideIcon> = {
  passed: CircleCheck,
  failed: CircleX,
  attention: TriangleAlert,
  checking: Loader,
  waiting: CircleDashed,
  skipped: CircleDashed,
  unavailable: CircleHelp,
};

/** The word for each state. Colour and icon repeat it; they never replace it. */
export const STATE_WORD: Record<StepState, string> = {
  passed: "Passed",
  failed: "Failed",
  attention: "Needs attention",
  checking: "Checking…",
  waiting: "Waiting",
  skipped: "Skipped",
  unavailable: "Couldn't check",
};

const STATE_TEXT: Record<StepState, string> = {
  passed: "text-genuine",
  failed: "text-bad",
  attention: "text-warn",
  checking: "text-checking",
  waiting: "text-muted",
  skipped: "text-muted",
  unavailable: "text-idle",
};

/** The colour of the rail below a step: filled up to the last check that ran, dashed after a skipped one. */
const RAIL: Record<StepState, string> = {
  passed: "border-genuine",
  failed: "border-bad",
  attention: "border-warn",
  checking: "border-checking border-dashed",
  waiting: "border-control border-dashed",
  skipped: "border-control border-dashed",
  unavailable: "border-idle border-dashed",
};

const SEAL_MARK: Record<Verdict["kind"], SealMark> = {
  genuine: "check",
  revoked: "strike",
  "not-on-record": "cross",
  attention: "alert",
  "couldnt-check": "question",
  "not-a-pdf": "cross",
  checking: "none",
  "couldnt-fetch": "question",
  "cant-open": "cross",
};

/**
 * The checks, one under another. The rail on the left is the chain of trust read from your file upward, and each
 * dot is one check against one source. Words come first: every state has its word, an icon and a colour.
 */
export function StepList({ steps, label, muted = false }: { steps: CheckStep[]; label: string; muted?: boolean }) {
  return (
    <ol aria-label={label} className="m-0 list-none p-0">
      {steps.map((step, i) => {
        const Icon = STATE_ICON[step.state];
        const last = i === steps.length - 1;
        return (
          <li key={step.id} className="animate-rise relative flex gap-4 pb-5 last:pb-0" style={{ animationDelay: `${i * 120}ms` }}>
            {!last && <span aria-hidden="true" className={`absolute bottom-0 left-[15px] top-8 border-l-2 ${RAIL[step.state]}`} />}
            <span className={`relative z-10 mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sheet ${STATE_TEXT[step.state]}`}>
              <Icon className={`h-7 w-7 ${step.state === "checking" ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <p className={`font-semibold ${muted ? "text-muted" : "text-ink"}`}>{step.title}</p>
                <p className={`text-sm font-bold ${STATE_TEXT[step.state]}`}>
                  <span className="sr-only">Status: </span>
                  {step.stateWord ?? STATE_WORD[step.state]}
                </p>
              </div>
              {step.detail && <p className="mt-0.5 break-words text-sm text-muted">{step.detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Key visual A. The verdict is the biggest thing on it: a seal whose ring has one arc per check, the one big
 * word, the sentence, then the four checks that led to it.
 */
export function VerificationPath({ verdict, children }: { verdict: Verdict; children?: ReactNode }) {
  const tone = TONE_CLASSES[verdict.tone];
  const Icon = VERDICT_ICONS[verdict.kind];
  return (
    <section aria-labelledby="verdict" className={`rounded-3xl border-2 bg-sheet shadow-float ${tone.box.split(" ")[0]}`}>
      <div className={`flex flex-col gap-4 rounded-t-[22px] p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-7 ${tone.box.split(" ")[1]}`}>
        <div className="animate-press shrink-0">
          <Seal tone={verdict.tone} mark={SEAL_MARK[verdict.kind]} ring={verdict.steps.map((s) => s.state)} className="h-24 w-24 sm:h-28 sm:w-28" />
        </div>
        <div className="min-w-0">
          <p className="chip mb-2 bg-sheet text-ink">{NETWORK}</p>
          <h2 id="verdict" tabIndex={-1} className={`flex items-center gap-3 break-words outline-none ${tone.text}`}>
            <Icon className={`h-9 w-9 shrink-0 ${verdict.kind === "checking" ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            {verdict.word}
          </h2>
          <p className="mt-2 text-base text-ink">{verdict.sentence}</p>
        </div>
      </div>
      <div className="p-5 sm:p-7">
        <StepList steps={verdict.steps} label="The four checks" />
        {children}
      </div>
    </section>
  );
}
