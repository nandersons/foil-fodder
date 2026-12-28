import { outlookLabel } from "@/lib/format";
import type { EraScore } from "@/lib/types";

export function EraList({
  title,
  items,
}: {
  title: string;
  items: EraScore[];
}) {
  const max = items[0]?.mentions ?? 1;
  return (
    <section className="panel rounded-3xl p-5">
      <h2 className="text-[11px] uppercase tracking-[0.22em] text-muted">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No eras mentioned yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((item) => (
            <li key={item.key}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span>
                  <span className="block">{item.label}</span>
                  <span className="text-xs text-muted">{item.videos} videos</span>
                </span>
                <span
                  className={`text-xs capitalize ${
                    !item.enough ? "text-muted" : item.stance === "bearish" ? "bear" : item.stance === "bullish" ? "bull" : "hold"
                  }`}
                >
                  {outlookLabel(item.stance, item.enough)}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-linear-to-r from-foil to-foil-2"
                  style={{ width: `${Math.max(8, (item.mentions / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
