import type { Metadata } from "next";
import { CreatorThumb } from "@/components/CreatorThumb";
import { CREATORS } from "@/lib/creators";

export const metadata: Metadata = {
  title: "How it works",
};

export default function MethodologyPage() {
  return (
    <div className="max-w-3xl space-y-8">
      <section>
        <p className="text-[11px] uppercase tracking-[0.28em] text-foil-2">How scoring works</p>
        <h1 className="mt-3 font-serif text-5xl text-ink">Methodology</h1>
        <p className="mt-4 text-lg leading-8 text-muted">
          Foil Fodder watches YouTube videos from people who talk about unopened Pokémon
          product, then scores what they say. It is not a store, and it is not financial
          advice.
        </p>
      </section>

      <section className="space-y-4 text-[17px] leading-8 text-ink/85">
        <p>
          Each update walks each channel’s public video list, not just the latest handful
          from a feed, then tries to fetch English captions. We keep dozens of recent
          price videos per creator so set and era reads are not based on a few clips.
          If captions are missing, we still keep the video on the site, but outlook
          comes from captions.
        </p>
        <p>
          Outlook comes from captions, not titles. In this space a thumbnail is often
          clickbait, and sometimes the opposite of the take — Nomics will name a video
          “the market is cooked” or “the bull market is back,” then say in the first
          minute that he picked the title for clicks. We read what they actually said:
          “hold off,” “overly valued,” “performing much better,” “drying up.” Everyday
          words like buy, sell, hold, reprint, and restock do not count on their own.
          A nearby set name is not enough either: “hold on a second” next to Evolving
          Skies is not a hold call, and “people are buying Lost Origin” is not the
          speaker buying it. We check who is speaking, whether they mean it now, and
          which set the buy, hold, or sell is actually about. Shop talk, singles, raw
          cards, and a shop’s buy list are not sealed-product calls. Off-topic card talk
          is ignored, and live pack openings and Shorts stay on the site without driving
          outlook. Newer price videos count more than a clip from three weeks ago.
        </p>
        <p>
          The site highlights sets and eras — Prismatic Evolutions in Scarlet & Violet,
          Evolving Skies in Sword & Shield, and so on. Most videos jump between several
          sets, so we do not pick a “main set” for the whole clip. We walk the captions
          second by second, keep track of which set they are actually on, and score that
          stretch on its own. Product types like Elite Trainer Boxes and booster boxes
          still help us read those moments, but they stay in the background. Foil Score
          is about how useful their videos are for unopened product, not how optimistic
          they are. Outlook sits in its own column, so someone who is pessimistic can
          still rank high if they talk about sets a lot. Confidence is how sure they
          sound on those set takes — hedges like “I don’t know” on a reprint call count,
          saying “definitely” while chatting about something else does not. Set and era
          outlook uses only mentions that include an outlook take. A mention with no take
          still counts as talk, but it does not pull the average toward mixed. We only call
          a set or era optimistic or pessimistic after enough videos have talked about it
          and at least three takes contribute. If talk is enough but fewer than three takes
          land, the site says mixed. Until there is enough talk, the site says there is too
          little talk.
        </p>
        <p>
          We do not republish full transcripts. The public site keeps short excerpts that
          support a scored quote. Full captions stay in a local cache on the machine that
          runs the update.
        </p>
        <p>
          Nothing here is financial advice. Pokémon print runs, restocks, and hype can
          break any of these reads overnight.
        </p>
      </section>

      <section className="panel rounded-3xl p-5">
        <h2 className="text-[11px] uppercase tracking-[0.22em] text-muted">Creators we track</h2>
        <ul className="mt-4 divide-y divide-line">
          {CREATORS.map((creator) => (
            <li key={creator.slug} className="flex items-start gap-3 py-3">
              <CreatorThumb slug={creator.slug} name={creator.name} size={40} />
              <div>
                <p>{creator.name}</p>
                <p className="text-sm text-muted">{creator.blurb}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-sm text-muted">
        Refresh the videos with <code className="text-foil">npm run ingest</code>. Add a
        channel in <code className="text-foil">src/lib/creators.ts</code>.
      </p>
    </div>
  );
}
