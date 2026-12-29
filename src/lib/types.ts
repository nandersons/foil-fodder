export type VideoKind = "market" | "rip" | "short" | "other";
export type Stance = "buy" | "sell" | "hold" | "avoid";
export type Source = "transcript" | "rss";
/**
 * "time" is YouTube's exact timestamp, "day" is YouTube's calendar date, and
 * "estimated" is worked out from text such as "3 weeks ago".
 */
export type DatePrecision = "time" | "day" | "estimated";

export type Creator = {
  slug: string;
  name: string;
  handle: string;
  channelId: string;
  blurb: string;
  style: string;
  thumbnailUrl?: string;
};

export type Mention = {
  key: string;
  label: string;
  mentions: number;
  sentiment?: number;
  talkSeconds?: number;
};

export type SetScore = {
  key: string;
  label: string;
  era: string;
  mentions: number;
  videos: number;
  sentiment: number;
  stance: "bullish" | "bearish" | "neutral";
  enough: boolean;
};

export type EraScore = {
  key: string;
  label: string;
  mentions: number;
  videos: number;
  sentiment: number;
  stance: "bullish" | "bearish" | "neutral";
  enough: boolean;
};

export type Call = {
  stance: Stance;
  subject: string;
  quote: string;
  score: number;
  startSeconds?: number;
};

export type AnalyzedVideo = {
  id: string;
  creatorSlug: string;
  title: string;
  publishedAt: string;
  /** Missing in snapshots written before this was recorded; those dates are not trusted. */
  datePrecision?: DatePrecision;
  url: string;
  source: Source;
  kind: VideoKind;
  weight: number;
  sentiment: number;
  sealedShare: number;
  conviction: number;
  products: Mention[];
  sets: Mention[];
  eras: Mention[];
  calls: Call[];
  excerpt: string;
};

export type Snapshot = {
  generatedAt: string;
  videos: AnalyzedVideo[];
  avatars?: Record<string, string>;
};

export type CreatorScore = {
  creator: Creator;
  foilScore: number;
  sentiment: number;
  sealedFocus: number;
  conviction: number;
  coverage: number;
  vsConsensus: number;
  stance: "bullish" | "bearish" | "neutral";
  videos: AnalyzedVideo[];
  calls: Call[];
  products: Mention[];
  sets: Mention[];
  eras: Mention[];
  setBoard: SetScore[];
  eraBoard: EraScore[];
  sparkline: { date: string; sentiment: number }[];
};
