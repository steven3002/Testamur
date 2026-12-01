import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type Tone = "info" | "ok" | "warn" | "bad";

const STYLE: Record<Tone, { box: string; Icon: LucideIcon; label: string }> = {
  info: { box: "border-checking bg-checking-tint", Icon: Info, label: "Note" },
  ok: { box: "border-genuine bg-genuine-tint", Icon: CircleCheck, label: "Done" },
  warn: { box: "border-warn bg-warn-tint", Icon: TriangleAlert, label: "Needs attention" },
  bad: { box: "border-bad bg-bad-tint", Icon: CircleAlert, label: "Problem" },
};

/** An in-page message with an icon and a word as well as a colour. Problems are announced at once. */
export function Notice({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  const { box, Icon, label } = STYLE[tone];
  return (
    <div className={`mt-3 flex items-start gap-3 rounded-2xl border-2 px-4 py-3 text-sm text-ink ${box}`} role={tone === "bad" ? "alert" : "status"}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <span className="sr-only">{label}: </span>
        {children}
      </div>
    </div>
  );
}
