/** The Testamur mark: a seal whose lattice stands for the post-quantum keys. Our own drawing. */
export function SealMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="15" fill="currentColor" />
      <g stroke="#E5DDFD" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 6.5 25.5 16 16 25.5 6.5 16Z" />
        <path d="M11.2 11.2 20.8 20.8M20.8 11.2 11.2 20.8" />
      </g>
      <circle cx="16" cy="16" r="2.2" fill="#A78BFA" />
    </svg>
  );
}

export function Logo({ onInk = false }: { onInk?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <SealMark className={`h-8 w-8 ${onInk ? "text-ink2" : "text-ink"}`} />
      <span className={`text-xl font-bold tracking-tight ${onInk ? "text-on-ink" : "text-ink"}`}>Testamur</span>
    </span>
  );
}
