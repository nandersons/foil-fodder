import type { Metadata } from "next";
import Link from "next/link";
import { CreatorThumb } from "@/components/CreatorThumb";
import { getDesk } from "@/lib/data";
import { formatPercent, formatSigned, outlookLabel } from "@/lib/format";

export const metadata: Metadata = {
  title: "Leaderboard",
};

export default function LeaderboardPage() {
  const { board, pulse } = getDesk();

  return (
    <div className="space-y-8">
      <section className="max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.28em] text-foil-2">Ranked creators</p>
        <h1 className="mt-3 font-serif text-5xl text-ink">Creator leaderboard</h1>
        <p className="mt-4 text-muted">
          Foil Score is about how much they talk about unopened product, how often they
          post price videos, how sure they sound, and how much recent video we have. It
          does not rank who is more optimistic. Outlook is a separate column. Average
          mood this update is{" "}
          <span className="text-ink">{formatSigned(pulse.sentiment)}</span>.
        </p>
      </section>

      <div className="panel overflow-hidden rounded-3xl">
        <div className="hidden grid-cols-[2.4fr_repeat(5,1fr)] gap-3 border-b border-line px-5 py-3 text-[11px] uppercase tracking-[0.18em] text-muted md:grid">
          <span>Creator</span>
          <span>Foil</span>
          <span>Outlook</span>
          <span>Unopened</span>
          <span>Confidence</span>
          <span>vs average</span>
        </div>
        <ol>
          {board.map((row, index) => (
            <li key={row.creator.slug} className="border-b border-line last:border-0">
              <Link
                href={`/creators/${row.creator.slug}`}
                className="grid items-center gap-3 px-5 py-4 hover:bg-white/5 md:grid-cols-[2.4fr_repeat(5,1fr)]"
              >
                <span className="flex items-center gap-3">
                  <span className="number w-6 text-muted">{index + 1}</span>
                  <CreatorThumb creator={row.creator} size={40} />
                  <span>
                    <span className="block">{row.creator.name}</span>
                    <span className="text-xs text-muted">@{row.creator.handle}</span>
                  </span>
                </span>
                <span className="number text-xl text-foil">{row.foilScore}</span>
                <span className={row.stance === "bearish" ? "bear" : row.stance === "bullish" ? "bull" : "hold"}>
                  {outlookLabel(row.stance)}
                </span>
                <span className="number">{formatPercent(row.sealedFocus)}</span>
                <span className="number">{formatPercent(row.conviction)}</span>
                <span className={`number ${row.vsConsensus >= 0 ? "bull" : "bear"}`}>
                  {formatSigned(row.vsConsensus)}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
