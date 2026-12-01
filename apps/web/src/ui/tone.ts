import { Ban, CircleCheck, CircleHelp, FileX, Loader, Lock, ServerOff, TriangleAlert, type LucideIcon } from "lucide-react";

import type { Tone, VerdictKind } from "../features/checker/checkModel.js";

/** Fixed meaning for each status colour. Always shown with the icon and the word. */
export const TONE_CLASSES: Record<Tone, { box: string; text: string; solid: string }> = {
  genuine: { box: "border-genuine bg-genuine-tint", text: "text-genuine", solid: "bg-genuine text-on-ink" },
  bad: { box: "border-bad bg-bad-tint", text: "text-bad", solid: "bg-bad text-on-ink" },
  warn: { box: "border-warn bg-warn-tint", text: "text-warn", solid: "bg-warn text-on-ink" },
  idle: { box: "border-idle bg-idle-tint", text: "text-idle", solid: "bg-idle text-on-ink" },
  checking: { box: "border-checking bg-checking-tint", text: "text-checking", solid: "bg-checking text-on-ink" },
};

/** One distinct icon shape per kind of result, so colour is never the only signal. */
export const VERDICT_ICONS: Record<VerdictKind, LucideIcon> = {
  genuine: CircleCheck,
  revoked: Ban,
  "not-on-record": FileX,
  attention: TriangleAlert,
  "couldnt-check": CircleHelp,
  "not-a-pdf": FileX,
  checking: Loader,
  "couldnt-fetch": ServerOff,
  "cant-open": Lock,
};
