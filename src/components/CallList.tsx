import Link from "next/link";
import { CreatorThumb } from "@/components/CreatorThumb";
import { creatorBySlug } from "@/lib/creators";
import { callLabel, formatClock, formatDate, youtubeAt } from "@/lib/format";
import type { AnalyzedVideo, Call } from "@/lib/types";

export function QuoteSource({
  video,
  startSeconds,
}: {
  video: AnalyzedVideo;
  startSeconds?: number;
}) {
  const stamp = formatClock(startSeconds);
  return (
    <a
      href={youtubeAt(video.url, startSeconds)}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs text-muted hover:text-foil"
    >
      {video.title}
      {stamp ? ` · ${stamp}` : ""}
    </a>
  );
}

export function CallList({
  title,
  items,
  moreHref,
  moreLabel = "See more",
}: {
  title: string;
  items: (Call & { video?: AnalyzedVideo })[];
  moreHref?: string;
  moreLabel?: string;
}) {
  return (
    <section className="panel rounded-3xl p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[11px] uppercase tracking-[0.22em] text-muted">{title}</h2>
        {moreHref ? (
          <Link href={moreHref} className="text-xs text-foil hover:underline">
            {moreLabel}
          </Link>
        ) : null}
      </div>
      <ul className="mt-4 divide-y divide-line">
        {items.length === 0 ? (
          <li className="py-6 text-sm text-muted">No buy or skip quotes yet.</li>
        ) : (
          items.map((item, index) => {
            const tone =
              item.stance === "buy" ? "bull" : item.stance === "hold" ? "hold" : "bear";
            const creator = item.video ? creatorBySlug(item.video.creatorSlug) : undefined;
            return (
              <li key={`${item.quote}-${index}`} className="py-3">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em]">
                  <span className={tone}>{callLabel(item.stance)}</span>
                  <span className="text-muted">{item.subject.split(" · ")[0]}</span>
                  {item.video ? (
                    <span className="ml-auto text-muted">{formatDate(item.video.publishedAt)}</span>
                  ) : null}
                </div>
                <p className="mt-2 font-serif text-[17px] leading-snug text-ink/90">
                  “{item.quote}”
                </p>
                {item.video ? (
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    {creator ? (
                      <Link
                        href={`/creators/${item.video.creatorSlug}`}
                        className="flex items-center gap-2 hover:text-foil"
                      >
                        <CreatorThumb slug={creator.slug} name={creator.name} size={20} />
                        {creator.name}
                      </Link>
                    ) : null}
                    {creator ? <span aria-hidden>·</span> : null}
                    <QuoteSource video={item.video} startSeconds={item.startSeconds} />
                  </div>
                ) : null}
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}
