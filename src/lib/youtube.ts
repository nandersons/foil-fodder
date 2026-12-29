import { XMLParser } from "fast-xml-parser";
import { fetchTranscript } from "youtube-transcript";

export type RssVideo = {
  id: string;
  title: string;
  publishedAt: string;
  url: string;
  description: string;
  durationSeconds?: number;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
});

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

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
  const response = await fetch(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`,
    {
      headers: {
        "user-agent":
          "FoilFodder/0.1 (+https://foilfodder.com; sealed Pokemon research desk)",
      },
    },
  );
  if (!response.ok) {
    throw new Error(`YouTube RSS failed for ${channelId}: ${response.status}`);
  }
  const xml = await response.text();
  const feed = parser.parse(xml);
  const entries = feed?.feed?.entry;
  const list = Array.isArray(entries) ? entries : entries ? [entries] : [];

  return list.map((entry: Record<string, unknown>) => {
    const id = String(entry["yt:videoId"] ?? "");
    const group = (entry["media:group"] ?? {}) as Record<string, unknown>;
    return {
      id,
      title: String(entry.title ?? ""),
      publishedAt: String(entry.published ?? ""),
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

export async function fetchChannelVideos(channelId: string, limit = 10): Promise<RssVideo[]> {
  const rss = await fetchRssVideos(channelId).catch(() => [] as RssVideo[]);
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
      publishedAt: exact?.publishedAt || video.publishedAt,
      description: exact?.description || video.description,
    };
  });

  if (!merged.length) {
    throw new Error(`No YouTube videos found for ${channelId}`);
  }
  return merged.slice(0, limit);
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
