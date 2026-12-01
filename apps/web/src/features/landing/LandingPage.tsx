import { FileSearch, Mail, Send } from "lucide-react";

import { CheckerCard } from "../checker/CheckerCard.js";
import { HowItWorks, Proof, Roles, Why } from "./Sections.js";

const ROLE_STRIP = [
  { icon: Send, verb: "Sends", who: "registrars" },
  { icon: Mail, verb: "Opens", who: "institutions" },
  { icon: FileSearch, verb: "Checks", who: "anyone, no account" },
];

/** `/`: the public checker is the landing page, with the explanation below it. */
export function LandingPage() {
  return (
    <>
      <CheckerCard
        intro={
          <>
            <h1 id="hero">Sealed transcripts that only the receiving institution can open, and anyone can check.</h1>
            <p className="mt-6 max-w-xl text-lg text-ink">
              Registrars seal each transcript to one institution's post-quantum key and record its fingerprint on QoreChain.
            </p>
            <ul className="m-0 mt-8 flex list-none flex-wrap gap-3 p-0">
              {ROLE_STRIP.map((item) => (
                <li key={item.verb} className="flex items-center gap-3 rounded-2xl border border-line bg-sheet px-4 py-3 shadow-float">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-violet-dark">
                    <item.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm leading-tight">
                    <span className="block font-bold">{item.verb}</span>
                    <span className="text-muted">{item.who}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        }
      />
      <Why />
      <HowItWorks />
      <Roles />
      <Proof />
    </>
  );
}
