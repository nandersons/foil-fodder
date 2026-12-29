import { XMLParser } from "fast-xml-parser";
import { fetchTranscript } from "youtube-transcript";
import type { DatePrecision } from "./types";

export type RssVideo = {
  id: string;
  title: string;
  publishedAt: string;
  datePrecision: DatePrecision;
  url: string;
  description: string;
  durationSeconds?: number;
};

export type VideoDate = { publishedAt: string; datePrecision: DatePrecision };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
});

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const REQUEST_TIMEOUT_MS = 20_000;
const MAX_RETRY_AFTER_MS = 30_000;
const FEED_RETRY_DELAYS_MS = [1_000, 2_000, 4_000, 8_000];
const DETAILS_RETRY_DELAYS_MS = [1_000, 3_000, 6_000];

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterMs: number,
  ) {
    super(`HTTP ${status}`);
  }
}

/** YouTube throttles with a passing 403 "Sorry..." page as well as with 429. */
const RETRYABLE_STATUSES = new Set([403, 408, 429]);

function isRetryable(error: unknown) {
  if (!(error instanceof HttpError)) return true;
  return RETRYABLE_STATUSES.has(error.status) || error.status >= 500;
}

/** Reads the body inside the retry loop so a dropped connection is retried too. */
async function requestText(url: string, init: RequestInit, retryDelaysMs: number[]): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        await response.body?.cancel();
        const retryAfter = Number(response.headers.get("retry-after"));
        throw new HttpError(response.status, retryAfter > 0 ? retryAfter * 1000 : 0);
      }
      return await response.text();
    } catch (error) {
      const delay = retryDelaysMs[attempt];
      if (delay === undefined || !isRetryable(error)) throw error;
      const retryAfter = error instanceof HttpError ? error.retryAfterMs : 0;
      const jitter = Math.random() * 0.25 * delay;
      await sleep(Math.max(delay + jitter, Math.min(retryAfter, MAX_RETRY_AFTER_MS)));
    }
  }
}

export async function fetchChannelAvatar(channelId: string): Promise<string | null> {
  try {
    const response = await fetch(`https://www.youtube.com/channel/${channelId}`, {
      headers: {
        "user-agent": BROWSER_UA,
        "accept-language": "en-US,en;q=0.9",
      },
    });
    if (!response.ok) return null;
    const html = await response.text();
    const og = html.match(/property="og:image" content="([^"]+)"/);
    return og?.[1] ?? null;
  } catch {
    return null;
  }
}

const INNERTUBE_CONTEXT = {
  client: { clientName: "WEB", clientVersion: "2.20241218.01.00", hl: "en", gl: "US" },
};

function walk(node: unknown, visit: (obj: Record<string, unknown>) => void) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit);
    return;
  }
  const obj = node as Record<string, unknown>;
  visit(obj);
  for (const value of Object.values(obj)) walk(value, visit);
}

function parseClock(text: string): number | undefined {
  const parts = text.split(":").map((part) => Number(part));
  if (!parts.length || parts.some((part) => !Number.isFinite(part))) return undefined;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return undefined;
}

function publishedFromRelative(text: string, nowMs = Date.now()): string {
  const lower = text.toLowerCase();
  const amount = Number(lower.match(/(\d+)/)?.[1] ?? 1);
  let ms = 0;
  if (lower.includes("second")) ms = amount * 1000;
  else if (lower.includes("minute")) ms = amount * 60_000;
  else if (lower.includes("hour")) ms = amount * 3_600_000;
  else if (lower.includes("day")) ms = amount * 86_400_000;
  else if (lower.includes("week")) ms = amount * 7 * 86_400_000;
  else if (lower.includes("month")) ms = amount * 30 * 86_400_000;
  else if (lower.includes("year")) ms = amount * 365 * 86_400_000;
  return new Date(nowMs - ms).toISOString();
}

/** Calendar dates are requested in this zone, YouTube's own default for US viewers. */
const YOUTUBE_TIME_ZONE = "America/Los_Angeles";

/** Midday Pacific, so the stored time falls on the same calendar day across the US and in UTC. */
function dayDate(day: string): VideoDate | null {
  const parsed = Date.parse(`${day}T20:00:00.000Z`);
  if (!Number.isFinite(parsed) || parsed > Date.now() + 86_400_000) return null;
  return {
    publishedAt: new Date(Math.min(parsed, Date.now())).toISOString(),
    datePrecision: "day",
  };
}

function parseVideoDate(text: string): VideoDate | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return dayDate(text);
  const parsed = Date.parse(text);
  if (!Number.isFinite(parsed) || parsed > Date.now()) return null;
  return { publishedAt: new Date(parsed).toISOString(), datePrecision: "time" };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Reads "Dec 1, 2025" and "Streamed live on Dec 1, 2025", but not upcoming videos. */
function parseWatchDate(text: string): VideoDate | null {
  if (/^(scheduled|premieres)\b/i.test(text)) return null;
  const match = text.match(/\b([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/);
  const month = MONTHS.indexOf(match?.[1] ?? "") + 1;
  if (!match || !month) return null;
  return dayDate(`${match[3]}-${String(month).padStart(2, "0")}-${match[2].padStart(2, "0")}`);
}

const PRECISION_RANK: Record<DatePrecision, number> = { estimated: 0, day: 1, time: 2 };

/** Keeps `current` unless `candidate` is more precise. */
export function betterDate(current: VideoDate, candidate?: VideoDate | null): VideoDate {
  const best =
    candidate && PRECISION_RANK[candidate.datePrecision] > PRECISION_RANK[current.datePrecision]
      ? candidate
      : current;
  return { publishedAt: best.publishedAt, datePrecision: best.datePrecision };
}

function lockupDuration(lockup: Record<string, unknown>): number | undefined {
  let duration: number | undefined;
  walk(lockup.contentImage, (obj) => {
    const badge = obj.thumbnailBadgeViewModel as { text?: string } | undefined;
    if (badge?.text && /^\d+:\d+/.test(badge.text)) duration = parseClock(badge.text);
  });
  return duration;
}

function lockupPublished(lockup: Record<string, unknown>): string {
  const metadata = lockup.metadata as Record<string, unknown> | undefined;
  const lockupMeta = metadata?.lockupMetadataViewModel as Record<string, unknown> | undefined;
  const contentMeta = lockupMeta?.metadata as Record<string, unknown> | undefined;
  const view = contentMeta?.contentMetadataViewModel as
    | { metadataRows?: { metadataParts?: { text?: { content?: string } }[] }[] }
    | undefined;
  for (const row of view?.metadataRows ?? []) {
    for (const part of row.metadataParts ?? []) {
      const text = part.text?.content ?? "";
      if (/\bago\b/i.test(text)) return publishedFromRelative(text);
    }
  }
  return new Date().toISOString();
}

function lockupTitle(lockup: Record<string, unknown>): string {
  const metadata = lockup.metadata as Record<string, unknown> | undefined;
  const lockupMeta = metadata?.lockupMetadataViewModel as
    | { title?: { content?: string } }
    | undefined;
  return lockupMeta?.title?.content ?? "";
}

function collectLockups(payload: unknown): RssVideo[] {
  const videos: RssVideo[] = [];
  const seen = new Set<string>();
  walk(payload, (obj) => {
    const lockup = obj.lockupViewModel as Record<string, unknown> | undefined;
    if (!lockup) return;
    if (lockup.contentType && lockup.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") return;
    const id = String(lockup.contentId ?? "");
    if (!/^[\w-]{11}$/.test(id) || seen.has(id)) return;
    seen.add(id);
    videos.push({
      id,
      title: lockupTitle(lockup),
      publishedAt: lockupPublished(lockup),
      datePrecision: "estimated",
      url: `https://www.youtube.com/watch?v=${id}`,
      description: "",
      durationSeconds: lockupDuration(lockup),
    });
  });
  return videos;
}

function continuationToken(payload: unknown): string {
  let token = "";
  walk(payload, (obj) => {
    if (token) return;
    const item = obj.continuationItemRenderer as
      | { continuationEndpoint?: { continuationCommand?: { token?: string } } }
      | undefined;
    const next = item?.continuationEndpoint?.continuationCommand?.token;
    if (next) token = next;
  });
  return token;
}

async function innertubeBrowse(body: Record<string, unknown>) {
  const response = await fetch("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": BROWSER_UA,
      "accept-language": "en-US,en;q=0.9",
    },
    body: JSON.stringify({ context: INNERTUBE_CONTEXT, ...body }),
  });
  if (!response.ok) {
    throw new Error(`YouTube browse failed: ${response.status}`);
  }
  return response.json();
}

async function fetchRssVideos(channelId: string): Promise<RssVideo[]> {
  const xml = await requestText(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`,
    {
      headers: {
        "user-agent":
          "FoilFodder/0.1 (+https://foilfodder.com; sealed Pokemon research desk)",
      },
    },
    FEED_RETRY_DELAYS_MS,
  );
  const feed = parser.parse(xml);
  const entries = feed?.feed?.entry;
  const list = Array.isArray(entries) ? entries : entries ? [entries] : [];

  return list.map((entry: Record<string, unknown>) => {
    const id = String(entry["yt:videoId"] ?? "");
    const group = (entry["media:group"] ?? {}) as Record<string, unknown>;
    const date = parseVideoDate(String(entry.published ?? ""));
    return {
      id,
      title: String(entry.title ?? ""),
      publishedAt: date?.publishedAt ?? new Date().toISOString(),
      datePrecision: date?.datePrecision ?? "estimated",
      url: `https://www.youtube.com/watch?v=${id}`,
      description: String(group["media:description"] ?? ""),
    };
  });
}

async function fetchInnertubeVideos(channelId: string, limit: number): Promise<RssVideo[]> {
  const videos: RssVideo[] = [];
  const seen = new Set<string>();
  let payload = await innertubeBrowse({
    browseId: channelId,
    params: "EgZ2aWRlb3PyBgQKAjoA",
  });

  while (videos.length < limit) {
    for (const video of collectLockups(payload)) {
      if (seen.has(video.id)) continue;
      seen.add(video.id);
      videos.push(video);
      if (videos.length >= limit) break;
    }
    const token = continuationToken(payload);
    if (!token || videos.length >= limit) break;
    await sleep(250);
    payload = await innertubeBrowse({ continuation: token });
  }

  return videos;
}

export type ChannelListing = {
  videos: RssVideo[];
  /** Set when the feed failed after every retry. */
  feedError?: string;
};

export async function fetchChannelVideos(channelId: string, limit = 10): Promise<ChannelListing> {
  let feedError: string | undefined;
  const rss = await fetchRssVideos(channelId).catch((error: Error) => {
    feedError = error.message;
    return [] as RssVideo[];
  });
  const rssById = new Map(rss.map((video) => [video.id, video]));

  let listed: RssVideo[] = [];
  try {
    listed = await fetchInnertubeVideos(channelId, Math.max(limit, rss.length));
  } catch {
    listed = [];
  }

  const merged = (listed.length ? listed : rss).map((video) => {
    const exact = rssById.get(video.id);
    return {
      ...video,
      title: video.title || exact?.title || "",
      ...betterDate(video, exact),
      description: exact?.description || video.description,
    };
  });

  if (!merged.length) {
    const reason = feedError ? ` (feed: ${feedError})` : "";
    throw new Error(`No YouTube videos found for ${channelId}${reason}`);
  }
  return { videos: merged.slice(0, limit), feedError };
}

export type VideoDetails = { date: VideoDate | null; description: string };

const PLAYER_MISS_LIMIT = 3;
const DETAILS_FAILURE_LIMIT = 5;
const DETAILS_PAUSE_MS = 250;

async function innertubeVideo(
  endpoint: "player" | "next",
  videoId: string,
): Promise<Record<string, unknown>> {
  const text = await requestText(
    `https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": BROWSER_UA,
        "accept-language": "en-US,en;q=0.9",
      },
      body: JSON.stringify({
        context: { client: { ...INNERTUBE_CONTEXT.client, timeZone: YOUTUBE_TIME_ZONE } },
        videoId,
      }),
    },
    DETAILS_RETRY_DELAYS_MS,
  );
  return JSON.parse(text);
}

async function fetchPlayerDetails(videoId: string): Promise<VideoDetails> {
  const payload = (await innertubeVideo("player", videoId)) as {
    videoDetails?: { shortDescription?: string };
    microformat?: { playerMicroformatRenderer?: { publishDate?: string } };
  };
  return {
    date: parseVideoDate(payload.microformat?.playerMicroformatRenderer?.publishDate ?? ""),
    description: payload.videoDetails?.shortDescription ?? "",
  };
}

async function fetchWatchDetails(videoId: string): Promise<VideoDetails> {
  const payload = await innertubeVideo("next", videoId);
  let date: VideoDate | null = null;
  let description = "";
  walk(payload, (obj) => {
    const primary = obj.videoPrimaryInfoRenderer as
      | { dateText?: { simpleText?: string } }
      | undefined;
    const header = obj.videoDescriptionHeaderRenderer as
      | { publishDate?: { simpleText?: string } }
      | undefined;
    const secondary = obj.videoSecondaryInfoRenderer as
      | { attributedDescription?: { content?: string } }
      | undefined;
    date ??= parseWatchDate(primary?.dateText?.simpleText ?? header?.publishDate?.simpleText ?? "");
    description ||= secondary?.attributedDescription?.content ?? "";
  });
  return { date, description };
}

/**
 * Looks up one video's date and description. The player response has an exact
 * timestamp but is often refused with a bot check; the watch-page data has only
 * the calendar date but is served more freely. Each stops being tried for the
 * rest of the run after repeated failures, so an outage cannot stall ingest.
 */
export function createDetailsFetcher() {
  let playerMisses = 0;
  let watchFailures = 0;

  return async function fetchVideoDetails(videoId: string): Promise<VideoDetails> {
    let description = "";

    if (playerMisses < PLAYER_MISS_LIMIT) {
      const player = await fetchPlayerDetails(videoId).catch(() => null);
      await sleep(DETAILS_PAUSE_MS);
      if (player?.date) {
        playerMisses = 0;
        return player;
      }
      playerMisses += 1;
      description = player?.description ?? "";
    }

    if (watchFailures < DETAILS_FAILURE_LIMIT) {
      const watch = await fetchWatchDetails(videoId).catch(() => null);
      await sleep(DETAILS_PAUSE_MS);
      watchFailures = watch ? 0 : watchFailures + 1;
      if (watch) return { date: watch.date, description: description || watch.description };
    }

    return { date: null, description };
  };
}

export type CaptionCue = {
  text: string;
  offset: number;
  duration: number;
};

function toCues(lines: { text: string; offset: number; duration: number }[]): CaptionCue[] {
  return lines
    .map((line) => ({
      text: line.text.replace(/\s+/g, " ").trim(),
      offset: line.offset,
      duration: line.duration,
    }))
    .filter((line) => line.text.length > 0);
}

export async function fetchVideoCues(videoId: string): Promise<CaptionCue[] | null> {
  try {
    const lines = await fetchTranscript(videoId, { lang: "en" });
    if (!lines.length) return null;
    return toCues(lines);
  } catch {
    try {
      const lines = await fetchTranscript(videoId);
      if (!lines.length) return null;
      return toCues(lines);
    } catch {
      return null;
    }
  }
}

export function joinCues(cues: CaptionCue[]): string {
  return cues
    .map((cue) => cue.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function fetchVideoTranscript(videoId: string): Promise<string | null> {
  const cues = await fetchVideoCues(videoId);
  return cues?.length ? joinCues(cues) : null;
}

/** youtube-transcript uses ms for InnerTube srv3, seconds for classic XML. */
export function cueStartSeconds(cue: CaptionCue): number {
  const asMs = cue.duration >= 20 || cue.offset >= 86_400;
  return Math.max(0, Math.floor(asMs ? cue.offset / 1000 : cue.offset));
}

export function quoteStartSeconds(cues: CaptionCue[] | undefined, quote: string): number | undefined {
  if (!cues?.length) return undefined;
  const norm = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
  const needle = norm(quote);
  if (needle.length < 12) return cueStartSeconds(cues[0]);
  const snippets = cues.map((cue) => norm(cue.text));
  const joined = snippets.join(" ");
  for (const probe of [needle.slice(0, 96), needle.slice(0, 48), needle.slice(0, 24)]) {
    if (probe.length < 12) continue;
    const idx = joined.indexOf(probe);
    if (idx < 0) continue;
    let pos = 0;
    for (let i = 0; i < cues.length; i++) {
      const length = snippets[i].length;
      if (idx < pos + length) return cueStartSeconds(cues[i]);
      pos += length + 1;
    }
  }
  return undefined;
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
