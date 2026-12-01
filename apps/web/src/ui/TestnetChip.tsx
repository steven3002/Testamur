import { FlaskConical } from "lucide-react";

/** Every page says it is a testnet demo. The words are the signal, not the colour. */
export function TestnetChip({ className = "" }: { className?: string }) {
  return (
    <span className={`chip chip-demo whitespace-nowrap ${className}`}>
      <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
      Testnet demo
    </span>
  );
}

/** Marks sample data, as in "DEMO DATA · synthetic transcripts". */
export function DemoDataChip({ children = "Demo data · synthetic transcripts" }: { children?: string }) {
  return (
    <span className="chip chip-demo">
      <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </span>
  );
}
