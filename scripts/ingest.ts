import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { analyzeText, classifyKind } from "../src/lib/analyze";
import { CREATORS } from "../src/lib/creators";
import type { AnalyzedVideo, DatePrecision, Snapshot } from "../src/lib/types";
import {
  type CaptionCue,
  type RssVideo,
  type VideoDate,
  betterDate,
  createDetailsFetcher,
  fetchChannelAvatar,
  fetchChannelVideos,
  fetchVideoCues,
  joinCues,
  sleep,
} from "../src/lib/youtube";

const ROOT = path.resolve(import.meta.dirname, "..");
const SNAPSHOT_PATH = path.join(ROOT, "src", "data", "snapshot.json");
const TRANSCRIPT_DIR = path.join(ROOT, "data", "transcripts");
const DATES_PATH = path.join(ROOT, "data", "video-dates.json");
const AVATAR_DIR = path.join(ROOT, "public", "avatars");
const PER_CHANNEL = Number(process.env.FOIL_FUND_VIDEOS ?? 40);
const LIST_LIMIT = Math.max(PER_CHANNEL * 2, 80);

function pickVideos(listed: RssVideo[], limit: number) {
  const usable = listed.filter((video) => {
    if ((video.durationSeconds ?? 999) < 75) return false;
    return classifyKind(video.title) !== "short";
  });
  const market = usable.filter((video) => classifyKind(video.title) === "market");
  const other = usable.filter((video) => classifyKind(video.title) === "other");
  const rip = usable.filter((video) => classifyKind(video.title) === "rip");
  return [...market, ...other, ...rip].slice(0, limit);
}

async function loadCachedCues(videoId: string): Promise<CaptionCue[] | null> {
  const jsonPath = path.join(TRANSCRIPT_DIR, `${videoId}.json`);
  try {
    const raw = await readFile(jsonPath, "utf8");
    const parsed = JSON.parse(raw) as { cues?: CaptionCue[] };
    if (Array.isArray(parsed.cues) && parsed.cues.length) return parsed.cues;
  } catch {
    /* miss */
  }
  return null;
}

async function loadCachedText(videoId: string): Promise<string | null> {
  const txtPath = path.join(TRANSCRIPT_DIR, `${videoId}.txt`);
  try {
    const text = await readFile(txtPath, "utf8");
    return text.trim() || null;
  } catch {
    return null;
  }
}

type KnownDates = Map<string, VideoDate>;

/**
 * Real dates from earlier runs. The snapshot carries them between machines; the
 * local file also covers videos the last snapshot left out. Entries without a
 * recorded precision come from older snapshots and may be estimates.
 */
async function loadKnownDates(): Promise<KnownDates> {
  const known: KnownDates = new Map();
  const add = (id: string, date: { publishedAt: string; datePrecision?: DatePrecision }) => {
    const { publishedAt, datePrecision } = date;
    if (datePrecision !== "time" && datePrecision !== "day") return;
    if (!Number.isFinite(Date.parse(publishedAt))) return;
    const candidate = { publishedAt, datePrecision };
    known.set(id, betterDate(known.get(id) ?? candidate, candidate));
  };
  try {
    const snapshot = JSON.parse(await readFile(SNAPSHOT_PATH, "utf8")) as Snapshot;
    for (const video of snapshot.videos) add(video.id, video);
  } catch {
    /* no usable snapshot */
  }
  try {
    const saved = JSON.parse(await readFile(DATES_PATH, "utf8")) as Record<string, VideoDate>;
    for (const [id, date] of Object.entries(saved)) add(id, date);
  } catch {
    /* no usable file */
  }
  return known;
}

async function saveKnownDates(known: KnownDates) {
  await mkdir(path.dirname(DATES_PATH), { recursive: true });
  await writeFile(DATES_PATH, `${JSON.stringify(Object.fromEntries(known), null, 2)}\n`, "utf8");
}

async function ingestCreator(
  slug: string,
  channelId: string,
  knownDates: KnownDates,
  fetchVideoDetails: ReturnType<typeof createDetailsFetcher>,
) {
  const { videos: listed, feedError } = await fetchChannelVideos(channelId, LIST_LIMIT);
  if (feedError) process.stderr.write(`  feed failed after retries: ${feedError}\n`);
  const videos = pickVideos(listed, PER_CHANNEL);
  process.stdout.write(`  listed ${listed.length}, keeping ${videos.length}\n`);
  const analyzed: AnalyzedVideo[] = [];

  for (const video of videos) {
    if (!video.id) continue;
    process.stdout.write(`  ${video.id}  ${video.title.slice(0, 72)}\n`);
    let cues = await loadCachedCues(video.id);
    let transcript: string | null = cues?.length ? joinCues(cues) : null;

    if (!transcript) {
      cues = await fetchVideoCues(video.id);
      if (cues?.length) {
        transcript = joinCues(cues);
        await mkdir(TRANSCRIPT_DIR, { recursive: true });
        await writeFile(
          path.join(TRANSCRIPT_DIR, `${video.id}.json`),
          `${JSON.stringify({ cues })}\n`,
          "utf8",
        );
      } else {
        transcript = await loadCachedText(video.id);
        cues = null;
      }
      await sleep(550);
    }

    let date = betterDate(knownDates.get(video.id) ?? video, video);
    let description = video.description;
    if (date.datePrecision === "estimated" || (!transcript && !description)) {
      const details = await fetchVideoDetails(video.id);
      date = betterDate(date, details.date);
      description ||= details.description;
    }
    if (date.datePrecision !== "estimated") knownDates.set(video.id, date);

    const text = transcript || description || video.title;
    const source = transcript ? "transcript" : "rss";
    analyzed.push({
      ...analyzeText({
        id: video.id,
        creatorSlug: slug,
        title: video.title,
        publishedAt: date.publishedAt,
        url: video.url,
        source,
        text,
        cues: cues ?? undefined,
      }),
      datePrecision: date.datePrecision,
    });
  }

  return { analyzed, feedError };
}

async function saveChannelAvatar(slug: string, channelId: string): Promise<string | null> {
  const dest = path.join(AVATAR_DIR, `${slug}.jpg`);
  try {
    await readFile(dest);
    return `/avatars/${slug}.jpg`;
  } catch {
    /* fetch */
  }
  const url = await fetchChannelAvatar(channelId);
  if (!url) return null;
  const response = await fetch(url, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    },
  });
  if (!response.ok) return null;
  await mkdir(AVATAR_DIR, { recursive: true });
  await writeFile(dest, Buffer.from(await response.arrayBuffer()));
  return `/avatars/${slug}.jpg`;
}

function printDateSummary(videos: AnalyzedVideo[], feedFailures: string[], skipped: string[]) {
  const count = (precision: DatePrecision) =>
    videos.filter((video) => video.datePrecision === precision).length;
  const exact = count("time");
  const day = count("day");
  const names = (list: string[]) => (list.length ? list.join(", ") : "none");
  process.stdout.write(
    [
      "",
      "Publish dates",
      `  real       ${exact + day} (${exact} exact time, ${day} calendar day)`,
      `  estimated  ${count("estimated")}`,
      `  feed failures     ${names(feedFailures)}`,
      `  channels skipped  ${names(skipped)}`,
      "",
    ].join("\n"),
  );
}

async function main() {
  const videos: AnalyzedVideo[] = [];
  const feedFailures: string[] = [];
  const skipped: string[] = [];
  const knownDates = await loadKnownDates();
  const fetchVideoDetails = createDetailsFetcher();
  for (const creator of CREATORS) {
    process.stdout.write(`\n${creator.name}\n`);
    try {
      const { analyzed, feedError } = await ingestCreator(
        creator.slug,
        creator.channelId,
        knownDates,
        fetchVideoDetails,
      );
      videos.push(...analyzed);
      if (feedError) feedFailures.push(`${creator.name} (${feedError})`);
      await saveKnownDates(knownDates);
    } catch (error) {
      skipped.push(creator.name);
      process.stderr.write(`  failed: ${(error as Error).message}\n`);
    }
  }

  const avatars: Record<string, string> = {};
  process.stdout.write("\nChannel thumbnails\n");
  await Promise.all(
    CREATORS.map(async (creator) => {
      const url = await saveChannelAvatar(creator.slug, creator.channelId);
      if (url) {
        avatars[creator.slug] = url;
        process.stdout.write(`  ${creator.name}  ${url}\n`);
      } else {
        process.stderr.write(`  ${creator.name}  no thumbnail\n`);
      }
    }),
  );

  const snapshot: Snapshot = {
    generatedAt: new Date().toISOString(),
    videos,
    avatars,
  };
  await mkdir(path.dirname(SNAPSHOT_PATH), { recursive: true });
  await writeFile(SNAPSHOT_PATH, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  const withTranscripts = videos.filter((video) => video.source === "transcript").length;
  const withTimes = videos.filter((video) => video.calls.some((call) => call.startSeconds != null)).length;
  process.stdout.write(
    `\nWrote ${videos.length} videos (${withTranscripts} with transcripts, ${withTimes} with timed quotes, ${Object.keys(avatars).length} thumbnails) to src/data/snapshot.json\n`,
  );
  printDateSummary(videos, feedFailures, skipped);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
