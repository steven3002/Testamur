import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Copies text to the clipboard and says so, in words. The value is never sent anywhere. */
export function CopyButton({ value, label = "Copy", what }: { value: string; label?: string; what: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
      aria-label={copied ? `${what} copied` : `${label} ${what}`}
      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border-2 border-control bg-sheet px-3 text-xs font-semibold text-ink hover:bg-mist"
    >
      {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      {copied ? "Copied" : label}
    </button>
  );
}
