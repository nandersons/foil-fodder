import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CallList } from "@/components/CallList";
import { CreatorThumb } from "@/components/CreatorThumb";
import { EraList } from "@/components/EraList";
import { SentimentChart } from "@/components/SentimentChart";
import { SentimentMeter } from "@/components/SentimentMeter";
import { SetRankList } from "@/components/SetRankList";
import { CREATORS } from "@/lib/creators";
import { getDesk } from "@/lib/data";
import { formatDate, formatPercent, formatSigned, kindLabel, outlookLabel } from "@/lib/format";

export function generateStaticParams() {
  return CREATORS.map((creator) => ({ slug: creator.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/creators/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const creator = CREATORS.find((item) => item.slug === slug);
  return { title: creator?.name ?? "Creator" };
}

export default function CreatorPage({ params }: PageProps<"/creators/[slug]">) {
  return (
    <Suspense fallback={<div className="panel rounded-3xl p-8 text-muted">Loading this creator…</div>}>
      <CreatorBody params={params} />
    </Suspense>
  );
}

async function CreatorBody({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { board } = getDesk();
  const row = board.find((item) => item.creator.slug === slug);
  if (!row) notFound();

  return (
    <div className="space-y-8">
      <Link href="/leaderboard" className="text-xs uppercase tracking-[0.2em] text-muted hover:text-foil">
        ← Leaderboard
      </Link>
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-4">
          <CreatorThumb creator={row.creator} size={72} />
          <div>
            <p className="text-[11px] uppercase tracking-[0.28em] text-foil-2">@{row.creator.handle}</p>
            <h1 className="mt-2 font-serif text-5xl text-ink">{row.creator.name}</h1>
            <p className="mt-3 max-w-2xl text-muted">{row.creator.blurb}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted">Foil Score</p>
          <p className="font-serif text-5xl text-foil">{row.foilScore}</p>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-4">
        <Mini label="Outlook" value={outlookLabel(row.stance)} tone={row.stance} />
        <Mini label="Mood" value={formatSigned(row.sentiment)} />
        <Mini label="Unopened talk" value={formatPercent(row.sealedFocus)} />
        <Mini label="vs average" value={formatSigned(row.vsConsensus)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1.4fr]">
        <SentimentMeter value={row.sentiment} label="How they sound" />
        <SentimentChart data={row.sparkline} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
        <SetRankList title="Sets they talk about" items={row.setBoard} />
        <EraList title="Eras / blocks" items={row.eraBoard} />
      </div>

      <CallList
        title="Quotes we pulled"
        items={row.videos
          .flatMap((video) => video.calls.map((call) => ({ ...call, video })))
          .sort((a, b) => Math.abs(b.score) * b.video.weight - Math.abs(a.score) * a.video.weight)
          .slice(0, 12)}
      />

      <section className="panel overflow-hidden rounded-3xl">
        <h2 className="border-b border-line px-5 py-4 text-[11px] uppercase tracking-[0.22em] text-muted">
          Recent videos
        </h2>
        <ul>
          {row.videos.slice(0, 20).map((video) => (
            <li key={video.id} className="border-b border-line px-5 py-4 last:border-0">
              <a href={video.url} target="_blank" rel="noreferrer" className="hover:text-foil">
                {video.title}
              </a>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
                <span>{formatDate(video.publishedAt)}</span>
                <span>{kindLabel(video.kind)}</span>
                <span className={video.sentiment >= 0 ? "bull" : "bear"}>
                  {formatSigned(video.sentiment)}
                </span>
                <span>{video.source === "transcript" ? "caption" : "title/rss"}</span>
              </div>
              <p className="mt-2 max-w-3xl text-sm text-muted">{video.excerpt}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Mini({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "bullish" | "bearish" | "neutral";
}) {
  const color =
    tone === "bearish" ? "bear" : tone === "bullish" ? "bull" : tone === "neutral" ? "hold" : "";
  return (
    <div className="panel rounded-3xl p-5">
      <p className="text-[11px] uppercase tracking-[0.22em] text-muted">{label}</p>
      <p className={`mt-2 font-serif text-3xl capitalize ${color}`}>{value}</p>
    </div>
  );
}
