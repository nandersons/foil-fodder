import { CREATORS } from "./creators";
import { eraByKey, eraLabelForSet, setByKey } from "./sets";
import type { AnalyzedVideo, CreatorScore, EraScore, Mention, SetScore, Snapshot } from "./types";

const SET_MIN_VIDEOS = 4;
const SET_MIN_MENTIONS = 10;
const ERA_MIN_VIDEOS = 5;
const ERA_MIN_MENTIONS = 16;
const MIN_OUTLOOK_TAKES = 3;
const RECENCY_HALF_LIFE_DAYS = 21;
const COVERAGE_VIDEOS = 24;

function mergeMentions(videos: AnalyzedVideo[], field: "products" | "sets" | "eras"): Mention[] {
  const map = new Map<string, Mention>();
  for (const video of videos) {
    for (const mention of video[field] ?? []) {
      const current = map.get(mention.key);
      const weighted = mention.mentions * video.weight;
      if (current) current.mentions += weighted;
      else map.set(mention.key, { ...mention, mentions: weighted });
    }
  }
  return [...map.values()]
    .map((item) => ({ ...item, mentions: Number(item.mentions.toFixed(1)) }))
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, 8);
}

function isTape(video: AnalyzedVideo) {
  return video.kind !== "rip" && video.kind !== "short";
}

function recencyWeight(iso: string, nowMs: number) {
  const ageDays = Math.max(0, (nowMs - new Date(iso).getTime()) / 86_400_000);
  return Math.exp(-ageDays / RECENCY_HALF_LIFE_DAYS);
}

function tapeWeight(nowMs: number) {
  return (video: AnalyzedVideo) => {
    if (!isTape(video)) return 0;
    return video.weight * recencyWeight(video.publishedAt, nowMs);
  };
}

function ingestTime(snapshot: Snapshot) {
  const parsed = Date.parse(snapshot.generatedAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

function weightedAverage(
  videos: AnalyzedVideo[],
  pick: (video: AnalyzedVideo) => number,
  weightOf: (video: AnalyzedVideo) => number = (video) => video.weight,
) {
  const totalWeight = videos.reduce((sum, video) => sum + weightOf(video), 0);
  if (!totalWeight) return 0;
  return videos.reduce((sum, video) => sum + pick(video) * weightOf(video), 0) / totalWeight;
}

function sparkline(videos: AnalyzedVideo[], nowMs: number) {
  const weightOf = tapeWeight(nowMs);
  const byDay = new Map<string, { sum: number; weight: number }>();
  for (const video of videos) {
    const weight = weightOf(video);
    if (!weight) continue;
    const date = video.publishedAt.slice(0, 10);
    const current = byDay.get(date) ?? { sum: 0, weight: 0 };
    current.sum += video.sentiment * weight;
    current.weight += weight;
    byDay.set(date, current);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({
      date,
      sentiment: Number((value.sum / value.weight).toFixed(3)),
    }));
}

function stanceFromSentiment(sentiment: number): CreatorScore["stance"] {
  if (sentiment >= 0.1) return "bullish";
  if (sentiment <= -0.1) return "bearish";
  return "neutral";
}

function enoughTalk(videos: number, mentions: number, minVideos: number, minMentions: number) {
  return videos >= minVideos && mentions >= minMentions;
}

function isOutlookTake(sentiment: number) {
  return sentiment !== 0;
}

function setOrEraStance(sentiment: number, enough: boolean, takes: number): CreatorScore["stance"] {
  if (!enough || takes < MIN_OUTLOOK_TAKES) return "neutral";
  return stanceFromSentiment(sentiment);
}

export function scoreSets(
  videos: AnalyzedVideo[],
  nowMs: number,
  limit = 16,
): SetScore[] {
  const weightOf = tapeWeight(nowMs);
  const map = new Map<
    string,
    {
      label: string;
      era: string;
      mentions: number;
      videos: Set<string>;
      sentimentSum: number;
      weight: number;
      takes: number;
    }
  >();

  for (const video of videos) {
    const weight = weightOf(video);
    if (!weight) continue;
    for (const set of video.sets) {
      const current = map.get(set.key) ?? {
        label: set.label,
        era: eraLabelForSet(set.key) ?? "Other",
        mentions: 0,
        videos: new Set<string>(),
        sentimentSum: 0,
        weight: 0,
        takes: 0,
      };
      if (typeof set.sentiment !== "number") continue;
      const talk = set.talkSeconds ?? set.mentions;
      const setWeight = weight * Math.log1p(Math.max(0, talk));
      current.mentions += set.mentions * video.weight;
      current.videos.add(video.id);
      if (isOutlookTake(set.sentiment)) {
        current.sentimentSum += set.sentiment * setWeight;
        current.weight += setWeight;
        current.takes += 1;
      }
      map.set(set.key, current);
    }
  }

  return [...map.entries()]
    .map(([key, value]) => {
      const sentiment = value.weight ? value.sentimentSum / value.weight : 0;
      const mentions = Number(value.mentions.toFixed(1));
      const enough = enoughTalk(value.videos.size, mentions, SET_MIN_VIDEOS, SET_MIN_MENTIONS);
      return {
        key,
        label: value.label,
        era: value.era,
        mentions,
        videos: value.videos.size,
        sentiment: Number(sentiment.toFixed(3)),
        stance: setOrEraStance(sentiment, enough, value.takes),
        enough,
      } satisfies SetScore;
    })
    .sort((a, b) => b.mentions - a.mentions || Math.abs(b.sentiment) - Math.abs(a.sentiment))
    .slice(0, limit);
}

export function scoreEras(videos: AnalyzedVideo[], nowMs: number): EraScore[] {
  const weightOf = tapeWeight(nowMs);
  const map = new Map<
    string,
    {
      label: string;
      mentions: number;
      videos: Set<string>;
      sentimentSum: number;
      weight: number;
      takes: number;
    }
  >();

  const touch = (key: string, label: string) => {
    const current = map.get(key) ?? {
      label,
      mentions: 0,
      videos: new Set<string>(),
      sentimentSum: 0,
      weight: 0,
      takes: 0,
    };
    map.set(key, current);
    return current;
  };

  for (const video of videos) {
    const weight = weightOf(video);
    if (!weight) continue;
    for (const set of video.sets) {
      if (typeof set.sentiment !== "number") continue;
      const info = setByKey(set.key);
      const era = info ? eraByKey(info.era) : undefined;
      if (!era) continue;
      const current = touch(era.key, era.label);
      const talk = set.talkSeconds ?? set.mentions;
      const setWeight = weight * Math.log1p(Math.max(0, talk));
      current.mentions += set.mentions * video.weight;
      current.videos.add(video.id);
      if (isOutlookTake(set.sentiment)) {
        current.sentimentSum += set.sentiment * setWeight;
        current.weight += setWeight;
        current.takes += 1;
      }
    }
  }

  return [...map.entries()]
    .map(([key, value]) => {
      const sentiment = value.weight ? value.sentimentSum / value.weight : 0;
      const mentions = Number(value.mentions.toFixed(1));
      const enough = enoughTalk(value.videos.size, mentions, ERA_MIN_VIDEOS, ERA_MIN_MENTIONS);
      return {
        key,
        label: value.label,
        mentions,
        videos: value.videos.size,
        sentiment: Number(sentiment.toFixed(3)),
        stance: setOrEraStance(sentiment, enough, value.takes),
        enough,
      } satisfies EraScore;
    })
    .sort((a, b) => b.mentions - a.mentions);
}

export function scoreCreators(snapshot: Snapshot): CreatorScore[] {
  const nowMs = ingestTime(snapshot);
  const weightOf = tapeWeight(nowMs);
  const deskSentiment = weightedAverage(snapshot.videos, (video) => video.sentiment, weightOf);

  const rows = CREATORS.map((creator) => {
    const videos = snapshot.videos
      .filter((video) => video.creatorSlug === creator.slug)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    const tape = videos.filter(isTape);
    const sentiment = weightedAverage(videos, (video) => video.sentiment, weightOf);
    const sealedFocus = weightedAverage(
      tape.length ? tape : videos,
      (video) => video.sealedShare,
      tape.length ? weightOf : (video) => video.weight,
    );
    const conviction = weightedAverage(videos, (video) => video.conviction, weightOf);
    const marketShare = videos.length
      ? videos.filter((video) => video.kind === "market").length / videos.length
      : 0;
    const coverage = Math.min(1, tape.length / COVERAGE_VIDEOS);
    const vsConsensus = sentiment - deskSentiment;
    const foilScore = Math.round(
      100 * (0.4 * sealedFocus + 0.28 * marketShare + 0.18 * conviction + 0.14 * coverage),
    );

    return {
      creator: {
        ...creator,
        thumbnailUrl: snapshot.avatars?.[creator.slug] ?? creator.thumbnailUrl,
      },
      foilScore,
      sentiment: Number(sentiment.toFixed(3)),
      sealedFocus: Number(sealedFocus.toFixed(3)),
      conviction: Number(conviction.toFixed(3)),
      coverage: Number(coverage.toFixed(3)),
      vsConsensus: Number(vsConsensus.toFixed(3)),
      stance: stanceFromSentiment(sentiment),
      videos,
      calls: videos.flatMap((video) =>
        video.calls.map((call) => ({
          ...call,
          quote: call.quote,
          subject: `${call.subject} · ${video.title}`,
        })),
      ),
      products: mergeMentions(videos, "products"),
      sets: mergeMentions(videos, "sets"),
      eras: mergeMentions(videos, "eras"),
      setBoard: scoreSets(videos, nowMs, 8),
      eraBoard: scoreEras(videos, nowMs),
      sparkline: sparkline(videos, nowMs),
    } satisfies CreatorScore;
  });

  return rows.sort((a, b) => b.foilScore - a.foilScore);
}

export function deskPulse(snapshot: Snapshot) {
  const videos = snapshot.videos;
  const nowMs = ingestTime(snapshot);
  const weightOf = tapeWeight(nowMs);
  const sentiment = weightedAverage(videos, (video) => video.sentiment, weightOf);
  const sealedFocus = weightedAverage(
    videos.filter(isTape),
    (video) => video.sealedShare,
    weightOf,
  );
  const conviction = weightedAverage(videos, (video) => video.conviction, weightOf);
  const transcriptShare =
    videos.length === 0
      ? 0
      : videos.filter((video) => video.source === "transcript").length / videos.length;

  const byDay = sparkline(videos, nowMs);
  const products = mergeMentions(videos, "products");
  const sets = mergeMentions(videos, "sets");
  const eras = scoreEras(videos, nowMs);
  const setBoard = scoreSets(videos, nowMs);
  const calls = videos
    .flatMap((video) =>
      video.calls.map((call) => ({
        ...call,
        video,
      })),
    )
    .sort(
      (a, b) => Math.abs(b.score) * b.video.weight - Math.abs(a.score) * a.video.weight,
    );

  return {
    generatedAt: snapshot.generatedAt,
    videoCount: videos.length,
    creatorCount: new Set(videos.map((video) => video.creatorSlug)).size,
    sentiment: Number(sentiment.toFixed(3)),
    sealedFocus: Number(sealedFocus.toFixed(3)),
    conviction: Number(conviction.toFixed(3)),
    transcriptShare: Number(transcriptShare.toFixed(3)),
    sparkline: byDay,
    products,
    sets,
    eras,
    setBoard,
    calls,
    latest: [...videos].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 8),
  };
}
