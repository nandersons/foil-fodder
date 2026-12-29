# Foil Fodder

Foil Fodder reads public YouTube captions from creators who talk about unopened Pokémon boxes and packs, scores whether they sound optimistic or pessimistic, and ranks them on a leaderboard.

## Run it

```bash
npm install
npm run ingest
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`npm run ingest` pulls each creator’s latest videos from YouTube RSS, fetches English captions when they exist, and writes `src/data/snapshot.json`. Full captions stay in `data/transcripts/` and are not committed.

The feed only covers a channel’s newest videos, so ingest looks up each older video’s publish date once and reuses it on later runs, from the snapshot and from `data/video-dates.json` (not committed). Each video’s `datePrecision` in the snapshot is `time` (exact), `day` (the calendar date YouTube shows), or `estimated` (from text like “3 weeks ago”, used only when every lookup fails). Ingest ends with a count of each and a list of channels whose feed failed.

## Pages

- `/` Home — overall mood, products, and quotes
- `/leaderboard` ranked creators
- `/creators/[slug]` one creator’s recent videos
- `/predictions` buy / hold / skip language by product
- `/methodology` how the scores work

This is not financial advice.
