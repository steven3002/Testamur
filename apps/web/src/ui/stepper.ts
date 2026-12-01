import { useCallback, useState } from "react";

export type StepStatus = "waiting" | "active" | "done" | "failed";

export interface StepDef {
  id: string;
  label: string;
  /** What is happening, in a few words, shown while the step is active. */
  hint?: string;
}

export interface StepperState {
  status: Record<string, StepStatus>;
  /** The step that failed and the plain sentence for it. Nothing after it ran. */
  failure?: { id: string; message: string };
}

export function initialStepper(ids: string[]): StepperState {
  return { status: Object.fromEntries(ids.map((id) => [id, "waiting" as StepStatus])) };
}

/** Starts a step. Whichever step was running is done, and every step before the new one is too. */
export function startStep(state: StepperState, ids: string[], id: string): StepperState {
  const at = ids.indexOf(id);
  const status = { ...state.status };
  ids.forEach((other, i) => {
    if (i < at && status[other] !== "failed") status[other] = "done";
    if (i === at) status[other] = "active";
  });
  return { status };
}

/** Every step that was running is done. */
export function finishSteps(state: StepperState): StepperState {
  const status = { ...state.status };
  for (const id of Object.keys(status)) if (status[id] === "active") status[id] = "done";
  return { ...state, status };
}

/** The running step failed. If none was running, the first one that hasn't run is the one that failed. */
export function failStep(state: StepperState, ids: string[], message: string): StepperState {
  const status = { ...state.status };
  const id = ids.find((x) => status[x] === "active") ?? ids.find((x) => status[x] === "waiting") ?? ids[ids.length - 1];
  status[id] = "failed";
  return { status, failure: { id, message } };
}

export function useStepper(defs: StepDef[]) {
  const ids = defs.map((d) => d.id);
  const [state, setState] = useState<StepperState>(() => initialStepper(ids));
  const key = ids.join("|");
  const start = useCallback((id: string) => setState((s) => startStep(s, key.split("|"), id)), [key]);
  const finish = useCallback(() => setState((s) => finishSteps(s)), []);
  const fail = useCallback((message: string) => setState((s) => failStep(s, key.split("|"), message)), [key]);
  const reset = useCallback(() => setState(initialStepper(key.split("|"))), [key]);
  const running = Object.values(state.status).includes("active");
  const started = Object.values(state.status).some((s) => s !== "waiting");
  return { state, start, finish, fail, reset, running, started };
}
