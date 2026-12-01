import { FileUp } from "lucide-react";
import { useRef, type ChangeEvent } from "react";

interface FileButtonProps {
  label: string;
  accept: string;
  onFile: (file: File) => void;
  disabled?: boolean;
  className?: string;
  variant?: "primary" | "quiet";
}

/** A real button that opens the system's file dialog, so the keyboard and screen readers can reach it. */
export function FileButton({ label, accept, onFile, disabled = false, className = "", variant = "quiet" }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
      <button type="button" disabled={disabled} onClick={() => input.current?.click()} className={`btn ${variant === "primary" ? "btn-primary" : "btn-quiet"} ${className}`}>
        <FileUp className="h-5 w-5" aria-hidden="true" />
        {label}
      </button>
    </>
  );
}
