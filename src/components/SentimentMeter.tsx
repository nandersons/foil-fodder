import { formatSigned, stanceLabel } from "@/lib/format";

export function SentimentMeter({
  value,
  label = "Overall mood",
}: {
  value: number;
  label?: string;
}) {
  const clamped = Math.max(-1, Math.min(1, value));
  const angle = clamped * 90;
  const tone = clamped >= 0.12 ? "bull" : clamped <= -0.12 ? "bear" : "hold";

  return (
    <div className="panel rounded-3xl p-6">
      <p className="text-[11px] uppercase tracking-[0.22em] text-muted">{label}</p>
      <div className="mt-4 flex items-end justify-between gap-6">
        <div>
          <div className={`font-serif text-6xl leading-none ${tone}`}>{formatSigned(value)}</div>
          <div className={`mt-2 text-sm ${tone}`}>{stanceLabel(value)} on unopened product</div>
        </div>
        <svg viewBox="0 0 160 90" className="h-24 w-44 shrink-0">
          <path
            d="M12 80 A68 68 0 0 1 148 80"
            fill="none"
            stroke="rgba(232,214,170,0.16)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M12 80 A68 68 0 0 1 148 80"
            fill="none"
            stroke="url(#foilArc)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray="214"
            strokeDashoffset={107 - clamped * 90}
          />
          <defs>
            <linearGradient id="foilArc" x1="12" y1="80" x2="148" y2="80">
              <stop stopColor="#e08a7a" />
              <stop offset="0.5" stopColor="#d6c07a" />
              <stop offset="1" stopColor="#7dcc9b" />
            </linearGradient>
          </defs>
          <g transform={`rotate(${angle} 80 80)`}>
            <line x1="80" y1="80" x2="80" y2="28" stroke="#f4efe4" strokeWidth="2" />
            <circle cx="80" cy="80" r="4" fill="#e8d6aa" />
          </g>
        </svg>
      </div>
    </div>
  );
}
