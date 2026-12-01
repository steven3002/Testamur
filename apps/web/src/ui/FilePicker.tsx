import { FileUp } from "lucide-react";
import { forwardRef, useRef, useState, type DragEvent, type ChangeEvent } from "react";

import { readPdf, type DroppedPdf } from "../features/checker/CheckerPage.js";
import { formatSize } from "./format.js";
import { MESSAGES } from "./messages.js";
import { refusalFor } from "./refusals.js";

/** True when the bytes start with the PDF header, so a renamed file is caught before any lookup. */
export function hasPdfHeader(bytes: Uint8Array): boolean {
  return bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
}

/** True when the name or type says PDF. Some browsers leave the type empty, so the name counts too. */
export function looksLikePdf(file: Pick<File, "name" | "type">): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/**
 * Reads a chosen file into memory, hashes it and checks that it is a PDF. Nothing is uploaded.
 * Returns the PDF, or the plain sentence to show when it can't be used.
 */
export async function acceptPdf(file: File): Promise<{ pdf: DroppedPdf } | { refused: string }> {
  if (!looksLikePdf(file)) return { refused: MESSAGES.notAPdf };
  try {
    const pdf = await readPdf(file);
    return hasPdfHeader(pdf.bytes) ? { pdf } : { refused: MESSAGES.notAPdf };
  } catch (e) {
    return { refused: refusalFor(e) };
  }
}

interface FilePickerProps {
  onPdf: (pdf: DroppedPdf) => void;
  onRefused: (message: string) => void;
  /** The button's words. */
  label?: string;
  disabled?: boolean;
  /** The file chosen so far, shown with its size. */
  chosen?: { name: string; size: number };
  className?: string;
}

/**
 * A real "Choose a PDF" button, so the keyboard and screen readers can reach it, inside a drop target for
 * people with a mouse. The hidden input is only the way the button opens the system's file dialog.
 */
export const FilePicker = forwardRef<HTMLButtonElement, FilePickerProps>(function FilePicker(
  { onPdf, onRefused, label = "Choose a PDF", disabled = false, chosen, className = "" },
  ref,
) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const take = async (file: File | undefined) => {
    if (!file || disabled) return;
    const result = await acceptPdf(file);
    if ("pdf" in result) onPdf(result.pdf);
    else onRefused(result.refused);
  };

  return (
    <div
      onDragOver={(e: DragEvent) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        void take(e.dataTransfer.files[0]);
      }}
      className={`rounded-2xl border-2 border-dashed p-4 text-center transition-colors duration-100 ${
        over ? "border-violet bg-lavender" : "border-control bg-paper"
      } ${className}`}
    >
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void take(file);
        }}
      />
      <button ref={ref} type="button" disabled={disabled} onClick={() => input.current?.click()} className="btn btn-primary w-full">
        <FileUp className="h-5 w-5" aria-hidden="true" />
        {label}
      </button>
      <p className="mt-2 hidden text-sm text-muted md:block">{over ? "Drop to check" : "or drop it here"}</p>
      {chosen && (
        <p className="mt-2 break-all text-sm font-medium text-ink">
          {chosen.name} <span className="font-normal text-muted">· {formatSize(chosen.size)}</span>
        </p>
      )}
    </div>
  );
});
