import { ArrowDown } from "lucide-react";

const Box = ({ title, note }: { title: string; note: string }) => (
  <div className="rounded-2xl border border-line bg-sheet px-4 py-3 text-center shadow-float">
    <p className="font-semibold">{title}</p>
    <p className="text-sm text-muted">{note}</p>
  </div>
);

const Arrow = ({ children }: { children: string }) => (
  <div className="flex items-center justify-center gap-2 py-2 text-center text-sm text-muted" aria-hidden="true">
    <ArrowDown className="h-4 w-4 shrink-0" />
    {children}
  </div>
);

/** The chain of trust, drawn once. The caption below it says the same in words. */
export function TrustDiagram() {
  return (
    <figure className="m-0">
      <div className="mx-auto max-w-xl">
        <Box title="Accrediting body" note="its key is pinned in the registry" />
        <Arrow>signs “accredit” (ML-DSA-87, checked by pqcVerify)</Arrow>
        <Box title="Registrar" note="accredited, until withdrawn" />
        <Arrow>signs “issue” for each transcript</Arrow>
        <div className="grid gap-3 sm:grid-cols-2">
          <Box title="Transcript A" note="sealed to one institution" />
          <Box title="Transcript B" note="sealed to another institution" />
        </div>
        <p className="mt-2 text-center text-sm text-muted" aria-hidden="true">
          Each one's fingerprint is recorded on QoreChain
        </p>
      </div>
      <figcaption className="mx-auto mt-4 max-w-xl text-sm text-muted">
        In words: the accrediting body accredits registrars with a post-quantum signature that the registry checks. An accredited
        registrar signs each transcript it issues. Each transcript is sealed to one institution, and its fingerprint is recorded on
        QoreChain. The accrediting body can withdraw an accreditation later.
      </figcaption>
    </figure>
  );
}
