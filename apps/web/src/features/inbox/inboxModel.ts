import { TITLES, buildVerdict, type CheckStep, type StepState, type Verdict } from "../checker/checkModel.js";
import type { TranscriptStatus } from "../checker/CheckerPage.js";

/**
 * The opening path for one transcript in the inbox. The browser can tell apart only what its code separates: the
 * download, then the opening and both fingerprint matches (one function, one answer), then the chain checks.
 */
export type OpenStage =
  | { stage: "downloading" }
  | { stage: "opening" }
  | { stage: "fetch-failed"; message: string }
  | { stage: "cant-open"; message: string }
  | { stage: "done"; status: TranscriptStatus }
  | { stage: "status-failed"; message: string };

function step(id: CheckStep["id"], state: StepState, detail?: string, stateWord?: string, title?: string): CheckStep {
  return { id, title: title ?? TITLES[id], state, detail, stateWord };
}

const OPENED_TITLE = "Opened with your key file and matched to the record";
const FETCH_TITLE = "Sealed file downloaded";
const WAITING = (): CheckStep[] => [step("found", "waiting"), step("accredited", "waiting"), step("not-revoked", "waiting")];
const SKIPPED = (): CheckStep[] => [step("found", "skipped"), step("accredited", "skipped"), step("not-revoked", "skipped")];

export function buildOpenVerdict(input: OpenStage): Verdict {
  switch (input.stage) {
    case "downloading":
      return {
        kind: "checking",
        tone: "checking",
        word: "Opening…",
        sentence: "Downloading the sealed file. It stays sealed until your key file opens it here.",
        steps: [step("download", "checking", undefined, undefined, FETCH_TITLE), step("open", "waiting", undefined, undefined, OPENED_TITLE), ...WAITING()],
        assertive: false,
      };
    case "opening":
      return {
        kind: "checking",
        tone: "checking",
        word: "Opening…",
        sentence: "Opening it in this browser with your key file.",
        steps: [step("download", "passed", undefined, undefined, FETCH_TITLE), step("open", "checking", undefined, undefined, OPENED_TITLE), ...WAITING()],
        assertive: false,
      };
    case "fetch-failed":
      return {
        kind: "couldnt-fetch",
        tone: "idle",
        word: "Couldn't fetch",
        sentence: `${input.message} Nothing was opened, and this says nothing about whether the transcript is genuine.`,
        steps: [step("download", "unavailable", input.message, "Couldn't fetch", FETCH_TITLE), step("open", "waiting", undefined, undefined, OPENED_TITLE), ...WAITING()],
        assertive: true,
      };
    case "cant-open":
      return {
        kind: "cant-open",
        tone: "bad",
        word: "Can't open",
        sentence: input.message,
        steps: [step("download", "passed", undefined, undefined, FETCH_TITLE), step("open", "failed", input.message, undefined, OPENED_TITLE), ...SKIPPED()],
        assertive: true,
      };
    case "status-failed": {
      return {
        kind: "couldnt-check",
        tone: "idle",
        word: "Couldn't check",
        sentence: `${input.message} The file opened, but QoreChain couldn't be asked about it.`,
        steps: [
          step("download", "passed", undefined, undefined, FETCH_TITLE),
          step("open", "passed", "Opened with your key file; both fingerprints match the record.", undefined, OPENED_TITLE),
          step("found", "unavailable", "Couldn't reach QoreChain, so this wasn't checked."),
          step("accredited", "waiting"),
          step("not-revoked", "waiting"),
        ],
        assertive: true,
      };
    }
    case "done": {
      const chain = buildVerdict({ stage: "done", status: input.status });
      return {
        ...chain,
        steps: [
          step("download", "passed", undefined, undefined, FETCH_TITLE),
          step("open", "passed", "Opened with your key file; both fingerprints match the record.", undefined, OPENED_TITLE),
          ...chain.steps.slice(1),
        ],
      };
    }
  }
}
