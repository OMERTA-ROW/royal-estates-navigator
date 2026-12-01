import { cn } from "@/lib/utils";

export function CrownMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("h-10 w-14 drop-shadow-[0_0_16px_oklch(0.78_0.14_82/0.45)]", className)}
    >
      <defs>
        <linearGradient id="crownGold" x1="8" y1="6" x2="56" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8E29B" />
          <stop offset="50%" stopColor="#D4A646" />
          <stop offset="100%" stopColor="#9C7120" />
        </linearGradient>
      </defs>
      <path
        d="M8 34L4 13L19 22L32 6L45 22L60 13L56 34H8Z"
        fill="url(#crownGold)"
        stroke="#FCECB7"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="8" y="36" width="48" height="4.5" rx="2" fill="url(#crownGold)" />
      <circle cx="32" cy="5" r="2.5" fill="#FCECB7" />
      <circle cx="4" cy="11.5" r="2" fill="#FCECB7" />
      <circle cx="60" cy="11.5" r="2" fill="#FCECB7" />
    </svg>
  );
}

export function RoyaltyWordmark({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="flex items-center gap-2">
        <CrownMark className="h-5 w-7 shrink-0" />
        <span className="silver-wordmark text-sm font-semibold tracking-[0.14em]">
          ROYALTY ESTATES
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center text-center">
      <CrownMark className="mb-3 h-11 w-16" />
      <h1 className="silver-wordmark text-2xl font-semibold tracking-[0.18em] sm:text-3xl">
        ROYALTY ESTATES
      </h1>
      <p className="mt-1 text-xs uppercase tracking-[0.26em] text-muted-foreground">
        From List to Ownership
      </p>
    </div>
  );
}