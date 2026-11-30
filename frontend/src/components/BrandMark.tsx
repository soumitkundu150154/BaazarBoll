interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest shadow-sm">
        <svg
          width="24"
          height="24"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M16 30C16 24.4772 20.4772 20 26 20H38C43.5228 20 48 24.4772 48 30V37C48 44.732 41.732 51 34 51H30C22.268 51 16 44.732 16 37V30Z"
            fill="#FAF7F2"
          />
          <path
            d="M12 28H52"
            stroke="#E76F51"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M32 11C35.2 11 38 13.4 38 16.5C38 17.8 37.5 19 36.7 20H27.3C26.5 19 26 17.8 26 16.5C26 13.4 28.8 11 32 11Z"
            fill="#52B788"
          />
          <circle cx="32" cy="37" r="4.5" fill="#E76F51" />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-xl font-bold tracking-tight text-forest">
              BazaarBol
            </span>
            <span className="rounded-full bg-coral-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-coral">
              v0.1
            </span>
          </div>
          <p className="truncate text-xs text-[#5E6B63]">
            Plan together. Shop smarter.
          </p>
        </div>
      )}
    </div>
  );
}
