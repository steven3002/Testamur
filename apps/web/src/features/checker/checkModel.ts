import { shortAddress } from "../../ui/format.js";
import { MESSAGES } from "../../ui/messages.js";
import { formatDate, revokedMessage, withdrawnMessage } from "../../ui/refusals.js";
import type { TranscriptStatus } from "./CheckerPage.js";

/** How one check ended. "attention" is a check that passed on the record but carries a warning. */
export type StepState = "passed" | "failed" | "attention" | "checking" | "waiting" | "skipped" | "unavailable";

export interface CheckStep {
  id: "fingerprint" | "found" | "accredited" | "not-revoked" | "download" | "open";
  title: string;
  state: StepState;
  /** One plain sentence about this step, shown under its title. */
  detail?: string;
  /** Replaces the state's usual word, for a step with a more exact one ("Couldn't fetch"). */
  stateWord?: string;
}

/** The verdict's meaning. Each kind has one fixed tone, an icon and a word, so colour is never the only signal. */
export type VerdictKind =
  | "checking"
  | "genuine"
  | "attention"
  | "revoked"
  | "not-on-record"
  | "couldnt-check"
  | "not-a-pdf"
  | "couldnt-fetch"
  | "cant-open";
export type Tone = "genuine" | "bad" | "warn" | "idle" | "checking";

export interface Verdict {
  kind: VerdictKind;
  tone: Tone;
  /** The one big word. */
  word: string;
  /** The sentence under it. */
  sentence: string;
  steps: CheckStep[];
  /** Bad and unclear results are announced at once; the rest politely. */
  assertive: boolean;
}

export const TITLES: Record<CheckStep["id"], string> = {
  download: "Sealed file downloaded",
  open: "Opened with your key file",
  fingerprint: "Fingerprint made in your browser",
  found: "Found on QoreChain",
  accredited: "Issued by an accredited registrar",
  "not-revoked": "Not revoked",
};

function steps(states: [StepState, StepState, StepState, StepState], details: Partial<Record<CheckStep["id"], string>> = {}): CheckStep[] {
  const ids: CheckStep["id"][] = ["fingerprint", "found", "accredited", "not-revoked"];
  return ids.map((id, i) => ({ id, title: TITLES[id], state: states[i], detail: details[id] }));
}

/** What the checker shows before anything is chosen: the four checks, waiting. */
export function waitingSteps(): CheckStep[] {
  return steps(["waiting", "waiting", "waiting", "waiting"]);
}

export type CheckStage =
  | { stage: "checking"; fileName: string }
  | { stage: "done"; status: TranscriptStatus }
  | { stage: "error"; message: string; hashed: boolean }
  | { stage: "refused"; message: string };

export const NETWORK = "QoreChain testnet";

const LOCAL = "The file never left this device.";

/**
 * Turns what the browser hashed and what the registry answered into a verdict. A verdict comes only from those two.
 * A failure to ask is never "genuine" and never "not genuine": it is "Couldn't check".
 */
export function buildVerdict(input: CheckStage): Verdict {
  if (input.stage === "checking") {
    return {
      kind: "checking",
      tone: "checking",
      word: "Checking…",
      sentence: `Checking ${input.fileName} against QoreChain.`,
      steps: steps(["passed", "checking", "waiting", "waiting"], { fingerprint: LOCAL }),
      assertive: false,
    };
  }
  if (input.stage === "refused") {
    const notPdf = input.message === MESSAGES.notAPdf;
    return {
      kind: "not-a-pdf",
      tone: "warn",
      word: notPdf ? "Not a PDF" : "Can't check this file",
      sentence: input.message,
      steps: waitingSteps(),
      assertive: true,
    };
  }
  if (input.stage === "error") {
    return {
      kind: "couldnt-check",
      tone: "idle",
      word: "Couldn't check",
      sentence: input.message,
      steps: steps([input.hashed ? "passed" : "waiting", "unavailable", "waiting", "waiting"], {
        fingerprint: input.hashed ? LOCAL : undefined,
        found: "Couldn't reach QoreChain, so this wasn't checked.",
      }),
      assertive: true,
    };
  }

  const status = input.status;
  if (status.state === "unknown") {
    return {
      kind: "not-on-record",
      tone: "bad",
      word: "Not on record",
      sentence: MESSAGES.notOnRecord,
      steps: steps(["passed", "failed", "skipped", "skipped"], { fingerprint: LOCAL, found: "No transcript with this fingerprint is on record." }),
      assertive: true,
    };
  }

  const issuer = shortAddress(status.issuer!);
  const recorded = `Recorded ${formatDate(status.issuedAt!)}.`;
  const accreditedNow = !!status.issuerAccredited;
  const withdrawn = status.accreditationWithdrawnAt;
  const accreditation: [StepState, string] = accreditedNow
    ? ["passed", `${issuer} is accredited.`]
    : withdrawn
      ? ["attention", `The accrediting body withdrew ${issuer}'s accreditation on ${formatDate(withdrawn)}.`]
      : ["attention", `${issuer} isn't accredited.`];

  if (status.state === "revoked") {
    return {
      kind: "revoked",
      tone: "bad",
      word: "Revoked",
      sentence: revokedMessage(status.revokedAt!),
      steps: steps(["passed", "passed", accreditation[0], "failed"], {
        fingerprint: LOCAL,
        found: recorded,
        accredited: accreditation[1],
        "not-revoked": revokedMessage(status.revokedAt!),
      }),
      assertive: true,
    };
  }

  if (accreditedNow) {
    return {
      kind: "genuine",
      tone: "genuine",
      word: "Genuine",
      sentence: `Genuine: issued by ${issuer}, accredited, on ${formatDate(status.issuedAt!)}.`,
      steps: steps(["passed", "passed", "passed", "passed"], {
        fingerprint: LOCAL,
        found: recorded,
        accredited: accreditation[1],
        "not-revoked": "The issuer hasn't revoked it.",
      }),
      assertive: false,
    };
  }

  // On record and not revoked, but the issuer isn't accredited now. Never shown as a plain success.
  return {
    kind: "attention",
    tone: "warn",
    word: "Needs attention",
    sentence: withdrawn
      ? withdrawnMessage(status.issuedAt!, withdrawn)
      : `Issued on ${formatDate(status.issuedAt!)} by ${issuer}, which isn't accredited. Check with the accrediting body before relying on it.`,
    steps: steps(["passed", "passed", "attention", "passed"], {
      fingerprint: LOCAL,
      found: recorded,
      accredited: accreditation[1],
      "not-revoked": "The issuer hasn't revoked it.",
    }),
    assertive: true,
  };
}

/** The plain-text version of a result, for "Copy result" and for people who read it aloud. */
export function verdictText(verdict: Verdict): string {
  const word: Record<StepState, string> = {
    passed: "passed",
    failed: "failed",
    attention: "needs attention",
    checking: "checking",
    waiting: "waiting",
    skipped: "skipped",
    unavailable: "couldn't be checked",
  };
  const lines = verdict.steps.map((s, i) => `${i + 1}. ${s.title}: ${word[s.state]}${s.detail ? ` (${s.detail})` : ""}`);
  return [`${verdict.word} (${NETWORK})`, verdict.sentence, ...lines].join("\n");
}
