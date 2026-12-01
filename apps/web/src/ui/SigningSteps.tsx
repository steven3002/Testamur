import { CircleCheck, CircleDashed, CircleX, Loader } from "lucide-react";

import type { StepDef, StepStatus, StepperState } from "./stepper.js";

const ICON = { waiting: CircleDashed, active: Loader, done: CircleCheck, failed: CircleX };
const WORD: Record<StepStatus, string> = { waiting: "Waiting", active: "In progress", done: "Done", failed: "Failed" };
const TEXT: Record<StepStatus, string> = { waiting: "text-muted", active: "text-checking", done: "text-genuine", failed: "text-bad" };

interface SigningStepsProps {
  defs: StepDef[];
  state: StepperState;
  /** Say up front that QoreX asks twice. */
  twice?: boolean;
  /** Shown once every step is done. */
  doneNote?: string;
}

/**
 * Every step of a signed action, shown at once. A person can see where they are, that QoreX will ask twice, and, if
 * something fails, which step failed and that nothing was recorded.
 */
export function SigningSteps({ defs, state, twice = true, doneNote }: SigningStepsProps) {
  const active = defs.find((d) => state.status[d.id] === "active");
  const allDone = defs.every((d) => state.status[d.id] === "done");
  return (
    <div className="rounded-3xl border border-line bg-sheet p-5 sm:p-6">
      {twice && (
        <p className="mb-4 rounded-2xl bg-lavender px-4 py-3 text-sm text-ink">
          <strong>QoreX will ask you twice:</strong> first to sign a text, then to approve the transaction. If it asks again for the
          same transaction, approve again.
        </p>
      )}
      <ol aria-label="Steps" className="m-0 list-none p-0">
        {defs.map((def, i) => {
          const status = state.status[def.id];
          const Icon = ICON[status];
          return (
            <li key={def.id} className="flex gap-3 py-2">
              <Icon
                className={`mt-0.5 h-6 w-6 shrink-0 ${TEXT[status]} ${status === "active" ? "animate-spin motion-reduce:animate-none" : ""}`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className={`font-semibold ${status === "waiting" ? "text-muted" : "text-ink"}`}>
                    {i + 1}. {def.label}
                  </p>
                  <p className={`text-sm font-bold ${TEXT[status]}`}>
                    <span className="sr-only">Status: </span>
                    {WORD[status]}
                  </p>
                </div>
                {status === "active" && def.hint && <p className="text-sm text-muted">{def.hint}</p>}
                {status === "failed" && state.failure && (
                  <p className="mt-1 text-sm text-ink">
                    {state.failure.message} <strong>Nothing was recorded.</strong>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="sr-only" aria-live="polite" role="status">
        {active ? `${active.label}. ${active.hint ?? ""}` : allDone ? (doneNote ?? "All steps done.") : ""}
      </div>
      <div className="sr-only" role="alert">
        {state.failure ? `${state.failure.message} Nothing was recorded.` : ""}
      </div>
    </div>
  );
}
