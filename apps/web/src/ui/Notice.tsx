import type { ReactNode } from "react";

export type Tone = "info" | "ok" | "warn" | "bad";

export function Notice({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <p className={tone === "info" ? "notice" : `notice notice-${tone}`} role={tone === "bad" ? "alert" : "status"}>
      {children}
    </p>
  );
}
