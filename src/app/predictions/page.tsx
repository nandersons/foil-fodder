import type { Metadata } from "next";
import Link from "next/link";
import { getDesk } from "@/lib/data";
import { QuoteSource } from "@/components/CallList";
import { CreatorThumb } from "@/components/CreatorThumb";
import { EraList } from "@/components/EraList";
import { callLabel, formatDate, formatSigned, outlookLabel } from "@/lib/format";
import { matchSetLabel } from "@/lib/sets";
import type { Stance } from "@/lib/types";

export const metadata: Metadata = {
  title: "Buy or skip",
};

const STANCE_ORDER: Stance[] = ["buy", "hold", "avoid", "sell"];

export default function PredictionsPage() {
  const { pulse, board } = getDesk();

  const grouped = new Map<
    string,
    {
      label: string;
      era: string;
      buy: number;
      sell: number;
      hold: number;
      avoid: number;
      quotes: typeof pulse.calls;
    }
  >();

  for (const call of pulse.calls) {
    const blob = `${call.subject} ${call.quote}`;
    const matched = matchSetLabel(call.subject) ?? matchSetLabel(blob);
    if (!matched) continue;
    const current = grouped.get(matched.key) ?? {
      label: matched.label,
      era: pulse.setBoard.find((item) => item.key === matched.key)?.era ?? "",
      buy: 0,
      sell: 0,
      hold: 0,
      avoid: 0,
      quotes: [],
    };
    current[call.stance] += 1;
    current.quotes.push(call);
    grouped.set(matched.key, current);
  }

  const rows = pulse.setBoard
    .map((set) => {
      const data = grouped.get(set.key) ?? {
        label: set.label,
        era: set.era,
        buy: 0,
        sell: 0,
        hold: 0,
        avoid: 0,
        quotes: [] as typeof pulse.calls,
      };
      return {
        ...data,
        key: set.key,
        label: set.label,
        era: set.era,
        stance: set.stance,
        sentiment: set.sentiment,
        mentions: set.mentions,
        videos: set.videos,
        enough: set.enough,
        net: data.buy + data.hold - data.sell - data.avoid,
      };
    })
    .filter((row) => row.quotes.length > 0 || row.mentions > 0);

  return (
    <div className="space-y-8">
      <section className="max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.28em] text-foil-2">Which sets they like</p>
        <h1 className="mt-3 font-serif text-5xl text-ink">Sets and eras</h1>
        <p className="mt-4 text-muted">
          Ranked by how much creators are talking about each set, plus whether they sound
          optimistic or pessimistic. A set only gets that label after enough videos have
          talked about it. Quotes are grouped by set. This is what they said — not a
          price forecast.
        </p>
      </section>

      <EraList title="Eras / blocks" items={pulse.eras} />

      <div className="grid gap-4">
        {rows.length === 0 ? (
          <div className="panel rounded-3xl p-8 text-muted">
            No set talk yet. Update the videos, then refresh.
          </div>
        ) : (
          rows.map((row) => {
            const total = Math.max(1, row.buy + row.sell + row.hold + row.avoid);
            return (
              <article key={row.key} className="panel rounded-3xl p-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl">{row.label}</h2>
                    <p className="mt-1 text-sm text-muted">
                      {row.era}
                      {" · "}
                      <span
                        className={
                          !row.enough
                            ? "text-muted"
                            : row.stance === "bearish"
                              ? "bear"
                              : row.stance === "bullish"
                                ? "bull"
                                : "hold"
                        }
                      >
                        {outlookLabel(row.stance, row.enough)}
                      </span>
                      {` · ${row.videos} videos`}
                      {row.quotes.length
                        ? ` · ${row.net > 0 ? "More people said buy" : row.net < 0 ? "More people said skip" : "Split"}`
                        : ""}
                    </p>
                  </div>
                  {row.quotes.length > 0 ? (
                    <div className="flex gap-2 text-[11px] uppercase tracking-[0.16em]">
                      {STANCE_ORDER.map((stance) => (
                        <span
                          key={stance}
                          className={
                            stance === "buy" ? "bull" : stance === "hold" ? "hold" : "bear"
                          }
                        >
                          {callLabel(stance)} {row[stance]}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
                {row.quotes.length > 0 ? (
                  <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-white/5">
                    {STANCE_ORDER.map((stance) => (
                      <div
                        key={stance}
                        className={
                          stance === "buy"
                            ? "bg-bull"
                            : stance === "hold"
                              ? "bg-hold"
                              : stance === "avoid"
                                ? "bg-bear/70"
                                : "bg-bear"
                        }
                        style={{ width: `${(row[stance] / total) * 100}%` }}
                      />
                    ))}
                  </div>
                ) : null}
                <ul className="mt-4 space-y-3">
                  {row.quotes.slice(0, 4).map((call, index) => (
                    <li key={`${call.quote}-${index}`} className="text-sm">
                      <span
                        className={`mr-2 text-[11px] uppercase tracking-[0.16em] ${
                          call.stance === "buy"
                            ? "bull"
                            : call.stance === "hold"
                              ? "hold"
                              : "bear"
                        }`}
                      >
                        {callLabel(call.stance)}
                      </span>
                      <span className="text-ink/90">“{call.quote}”</span>
                      {call.video ? (
                        <span className="mt-1 block text-xs text-muted">
                          {formatDate(call.video.publishedAt)} ·{" "}
                          <QuoteSource video={call.video} startSeconds={call.startSeconds} />
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })
        )}
      </div>

      <section className="panel rounded-3xl p-5">
        <h2 className="text-[11px] uppercase tracking-[0.22em] text-muted">Who disagrees with the group</h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {board.map((row) => (
            <li key={row.creator.slug}>
              <Link
                href={`/creators/${row.creator.slug}`}
                className="flex items-center justify-between rounded-2xl px-3 py-3 hover:bg-white/5"
              >
                <span className="flex items-center gap-3">
                  <CreatorThumb creator={row.creator} size={36} />
                  <span>
                    <span className="block">{row.creator.name}</span>
                    <span className="text-xs text-muted">{row.creator.style}</span>
                  </span>
                </span>
                <span className={`number ${row.vsConsensus >= 0 ? "bull" : "bear"}`}>
                  {formatSigned(row.vsConsensus)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
