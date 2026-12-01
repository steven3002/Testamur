import type { ReactNode } from "react";

import type { Verdict } from "../features/checker/checkModel.js";
import { NETWORK } from "../features/checker/checkModel.js";
import { TONE_CLASSES, VERDICT_ICONS } from "./tone.js";

/** The verdict as the most prominent thing on the page: one big word, an icon, a colour and a sentence. */
export function VerdictBanner({ verdict, children }: { verdict: Verdict; children?: ReactNode }) {
  const tone = TONE_CLASSES[verdict.tone];
  const Icon = VERDICT_ICONS[verdict.kind];
  return (
    <div className={`rounded-3xl border-2 p-5 sm:p-7 ${tone.box} animate-press`}>
      <div className="flex items-start gap-4">
        <span className={`inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${tone.solid}`}>
          <Icon className={`h-8 w-8 ${verdict.kind === "checking" ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="chip mb-2 bg-sheet text-ink">{NETWORK}</p>
          <h2 id="verdict" tabIndex={-1} className={`break-words outline-none ${tone.text}`}>
            {verdict.word}
          </h2>
          <p className="mt-2 text-base text-ink">{verdict.sentence}</p>
        </div>
      </div>
      {children}
    </div>
  );
}
