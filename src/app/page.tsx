import Link from "next/link";
import { CallList } from "@/components/CallList";
import { CreatorThumb } from "@/components/CreatorThumb";
import { EraList } from "@/components/EraList";
import { SentimentChart } from "@/components/SentimentChart";
import { SentimentMeter } from "@/components/SentimentMeter";
import { SetRankList } from "@/components/SetRankList";
import { getDesk } from "@/lib/data";
import { formatPercent, formatStamp, outlookLabel } from "@/lib/format";

export default function PulsePage() {
  const { pulse, board } = getDesk();

  return (
    <div className="space-y-8">
      <section className="max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.28em] text-foil-2">Unopened Pokémon videos</p>
        <h1 className="mt-3 font-serif text-5xl leading-tight text-ink sm:text-6xl">
          What creators are actually saying, not what the thumbnail claims.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
          Foil Fodder reads public YouTube captions from people who talk about unopened
          Pokémon product. We score whether they sound optimistic or pessimistic about
          sets and eras, and rank creators by how much they actually talk about that —
          not by who is more upbeat. A set or era only gets that label after enough
          videos have talked about it.
        </p>
        <p className="mt-3 text-xs text-muted">
          Last updated {pulse.generatedAt === "1970-01-01T00:00:00.000Z" ? "has not run yet" : formatStamp(pulse.generatedAt)}
          {" · "}
          {pulse.videoCount} videos · {formatPercent(pulse.transcriptShare)} from captions
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1.4fr]">
        <SentimentMeter value={pulse.sentiment} />
        <SentimentChart data={pulse.sparkline} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Creators tracked" value={String(pulse.creatorCount)} />
        <Stat label="Unopened product talk" value={formatPercent(pulse.sealedFocus)} />
        <Stat label="How sure they sound" value={formatPercent(pulse.conviction)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
        <SetRankList title="Sets they're talking about" items={pulse.setBoard} />
        <EraList title="Eras / blocks" items={pulse.eras} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <CallList
          title="Strongest buy and skip quotes"
          items={pulse.calls.slice(0, 4)}
          moreHref="/predictions"
          moreLabel="More quotes"
        />
        <section className="panel rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] uppercase tracking-[0.22em] text-muted">Leaderboard</h2>
            <Link href="/leaderboard" className="text-xs text-foil hover:underline">
              See all
            </Link>
          </div>
          <ol className="mt-4 space-y-3">
            {board.slice(0, 8).map((row, index) => (
              <li key={row.creator.slug}>
                <Link
                  href={`/creators/${row.creator.slug}`}
                  className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-white/5"
                >
                  <span className="number w-5 text-muted">{index + 1}</span>
                  <CreatorThumb creator={row.creator} size={36} />
                  <span className="flex-1">
                    <span className="block text-sm">{row.creator.name}</span>
                    <span className={`text-xs ${row.stance === "bearish" ? "bear" : row.stance === "bullish" ? "bull" : "hold"}`}>
                      {outlookLabel(row.stance)}
                    </span>
                  </span>
                  <span className="number text-foil">{row.foilScore}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel rounded-3xl p-5">
      <p className="text-[11px] uppercase tracking-[0.22em] text-muted">{label}</p>
      <p className="mt-3 font-serif text-4xl text-ink">{value}</p>
    </div>
  );
}
