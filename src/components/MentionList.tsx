import type { Mention } from "@/lib/types";

export function MentionList({
  title,
  items,
}: {
  title: string;
  items: Mention[];
}) {
  const max = items[0]?.mentions ?? 1;
  return (
    <section className="panel rounded-3xl p-5">
      <h2 className="text-[11px] uppercase tracking-[0.22em] text-muted">{title}</h2>
      <ul className="mt-4 space-y-3">
        {items.length === 0 ? (
          <li className="text-sm text-muted">Nothing mentioned yet.</li>
        ) : (
          items.map((item) => (
            <li key={item.key}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span>{item.label}</span>
                <span className="number text-muted">{item.mentions}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-linear-to-r from-foil to-foil-2"
                  style={{ width: `${Math.max(8, (item.mentions / max) * 100)}%` }}
                />
              </div>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
