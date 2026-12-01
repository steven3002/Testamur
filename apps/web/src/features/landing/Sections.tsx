import { ArrowRight, Ban, BadgeCheck, ExternalLink, KeyRound, Landmark, Lock, Mail, ShieldCheck, Stamp } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { CopyButton } from "../../ui/CopyButton.js";
import { EnvelopeCard } from "../../ui/EnvelopeCard.js";
import { TrustDiagram } from "../../ui/TrustDiagram.js";

export const REPOSITORY = "https://github.com/steven3002/Testamur";
export const EXPLORER = "https://explore.qore.network";
const SOURCE_FAKE_DEGREES = "https://myschoolgist.com/news/fake-degrees-from-togo-and-benin/";
const SOURCE_ASSESSMENT_TESTS = "https://nairametrics.com/2026/11/10/fg-moves-to-tackle-fake-foreign-degrees-considers-assessment-tests-for-holders/";

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-sm font-bold uppercase tracking-widest text-violet-deep">{children}</p>;
}

/** Why Testamur exists. Every figure carries its source. */
export function Why() {
  return (
    <section aria-labelledby="why" className="frame mt-20 sm:mt-28">
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
        <div>
          <Eyebrow>Why</Eyebrow>
          <h2 id="why" className="mt-2">
            A PDF alone proves nothing.
          </h2>
          <p className="mt-4 max-w-xl text-lg text-ink">
            Anyone can copy or edit a PDF. Testamur answers one question about a transcript: was this exact file issued through
            Testamur by an accredited registrar, and has it been revoked since?
          </p>
        </div>
        <div className="space-y-4">
          <figure className="card m-0">
            <blockquote className="m-0 text-lg font-semibold leading-snug">
              More than 22,700 Nigerians hold fake degree certificates from institutions in Benin Republic and Togo, the Federal
              Government said in August 2024.
            </blockquote>
            <figcaption className="mt-3 text-sm text-muted">
              Reported by{" "}
              <a href={SOURCE_FAKE_DEGREES} target="_blank" rel="noreferrer">
                MySchoolGist<ExternalLink className="ml-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              .
            </figcaption>
          </figure>
          <p className="card-tint text-base text-ink">
            On 9 November 2026 the Federal Ministry of Education said it is considering assessment tests for Nigerians who hold
            degrees from foreign universities, particularly in African countries (
            <a href={SOURCE_ASSESSMENT_TESTS} target="_blank" rel="noreferrer" className="text-violet-dark">
              Nairametrics<span className="sr-only"> (opens in a new tab)</span>
            </a>
            ).
          </p>
        </div>
      </div>
    </section>
  );
}

const STEPS: { icon: typeof Stamp; title: string; text: string; visibility: "Public" | "Private"; note: string }[] = [
  {
    icon: Landmark,
    title: "Accredited",
    text: "The accrediting body approves a registrar by signing with its post-quantum key (ML-DSA-87). The registry checks that signature on chain.",
    visibility: "Public",
    note: "Anyone can see which registrars are accredited.",
  },
  {
    icon: KeyRound,
    title: "Card published",
    text: "The receiving institution registers an encryption key (ML-KEM-1024) and publishes a card that binds it to its account.",
    visibility: "Public",
    note: "The card holds public keys only. The key file stays on the institution's device.",
  },
  {
    icon: Stamp,
    title: "Sealed and recorded",
    text: "The registrar seals the PDF in its browser to that one institution's key, stores only the sealed file, and records the PDF's fingerprint with its own signed approval on QoreChain.",
    visibility: "Public",
    note: "The chain shows the fingerprint, who issued it, who it's sealed to and where the sealed file is stored. It never holds the PDF.",
  },
  {
    icon: Lock,
    title: "Opened only with its key file",
    text: "The institution downloads the sealed file and opens it in its own browser with its key file, then checks it against the recorded fingerprints.",
    visibility: "Private",
    note: "Only the key file opens it, and the opened PDF never leaves the page.",
  },
  {
    icon: Ban,
    title: "Revoked, if ever",
    text: "The issuing registrar can revoke a transcript with a signed approval. If the accrediting body later withdraws a registrar, its earlier transcripts stay on record and show a warning with the date.",
    visibility: "Public",
    note: "Anyone who checks a revoked transcript sees Revoked and the date.",
  },
];

/** The lifecycle of one transcript, with what is public and what is not at each step. */
export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how" className="frame mt-20 scroll-mt-28 sm:mt-28">
      <Eyebrow>How it works</Eyebrow>
      <h2 id="how" className="mt-2 max-w-3xl">
        From accreditation to a check anyone can run
      </h2>
      <ol className="m-0 mt-8 grid list-none gap-4 p-0 md:grid-cols-2 lg:grid-cols-6">
        {STEPS.map((step, i) => (
          <li key={step.title} className={`card flex flex-col ${i < 3 ? "lg:col-span-2" : "lg:col-span-3"}`}>
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-lavender text-violet-dark">
                <step.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-3xl font-extrabold text-muted">{i + 1}</span>
            </div>
            <h3 className="mt-4">{step.title}</h3>
            <p className="mt-2 text-base text-ink">{step.text}</p>
            <p className="mt-auto pt-4 text-sm text-muted">
              <span className={`chip mr-2 ${step.visibility === "Public" ? "chip-checking" : "chip-idle"}`}>{step.visibility}</span>
              {step.note}
            </p>
          </li>
        ))}
      </ol>
      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        <div>
          <h3 className="mb-3 !text-2xl">Who can read a transcript</h3>
          <EnvelopeCard status="recorded" explain heading="A sealed transcript" />
        </div>
        <div>
          <h3 className="mb-3 !text-2xl">How trust works</h3>
          <TrustDiagram />
        </div>
      </div>
    </section>
  );
}

const ROLES = [
  { icon: Mail, who: "Registrars", text: "Seal a transcript to one institution and record it.", actions: [{ to: "/issue", label: "Issue a transcript" }] },
  {
    icon: ShieldCheck,
    who: "Receiving institutions",
    text: "Publish your encryption card, then open what was sealed to you.",
    actions: [
      { to: "/card", label: "Set up your institution" },
      { to: "/inbox", label: "Open your inbox" },
    ],
  },
  { icon: BadgeCheck, who: "The accrediting body", text: "Accredit registrars, or withdraw an accreditation.", actions: [{ to: "/accredit", label: "Accredit a registrar" }] },
];

/** One entry per role. These need QoreX; the checker above does not. */
export function Roles() {
  return (
    <section aria-labelledby="roles" className="frame mt-20 sm:mt-28">
      <Eyebrow>For each role</Eyebrow>
      <h2 id="roles" className="mt-2 max-w-3xl">
        Checking needs no account. The rest needs QoreX.
      </h2>
      <ul className="m-0 mt-8 grid list-none gap-4 p-0 md:grid-cols-3">
        {ROLES.map((role) => (
          <li key={role.who} className="card flex flex-col">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-ink text-on-ink">
              <role.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4">{role.who}</h3>
            <p className="mt-2 text-base text-ink">{role.text}</p>
            <div className="mt-auto flex flex-col gap-2 pt-5">
              {role.actions.map((action) => (
                <Link key={action.to} to={action.to} className="btn btn-quiet btn-sm justify-between no-underline">
                  {action.label}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What a judge can verify for themselves. */
export function Proof() {
  return (
    <section aria-labelledby="proof" className="frame mt-20 sm:mt-28">
      <div className="card-ink on-ink">
        <p className="text-sm font-bold uppercase tracking-widest text-ring-on-ink">Proof</p>
        <h2 id="proof" className="mt-2 !text-on-ink">
          Check it yourself
        </h2>
        <dl className="mt-6 grid gap-6 md:grid-cols-2">
          {REGISTRY_ADDRESS && (
            <div className="md:col-span-2">
              <dt className="text-sm font-semibold text-on-ink-muted">Registry contract (QoreChain testnet)</dt>
              <dd className="mono mt-1 break-all text-base text-on-ink">{REGISTRY_ADDRESS}</dd>
              <dd className="mt-2 flex flex-wrap gap-2">
                <CopyButton value={REGISTRY_ADDRESS} what="registry address" />
                <a
                  href={EXPLORER}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border-2 border-on-ink-muted px-3 text-xs font-semibold text-on-ink no-underline hover:bg-ink2"
                >
                  Open the QoreChain explorer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </dd>
            </div>
          )}
          <div>
            <dt className="text-sm font-semibold text-on-ink-muted">Sealing</dt>
            <dd className="mt-1 text-base">Hybrid ML-KEM-1024 + X25519 with QoreSeal. It stays sealed as long as either one holds.</dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-on-ink-muted">Signatures</dt>
            <dd className="mt-1 text-base">ML-DSA-87, checked on chain by QoreChain's pqcVerify precompile.</dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-on-ink-muted">Source</dt>
            <dd className="mt-1 text-base">
              <a href={REPOSITORY} target="_blank" rel="noreferrer" className="text-on-ink">
                github.com/steven3002/Testamur<span className="sr-only"> (opens in a new tab)</span>
              </a>
              , MIT licence.
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-on-ink-muted">What this demo is</dt>
            <dd className="mt-1 text-base">A testnet build. The demo transcripts are synthetic and say so on their face.</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
