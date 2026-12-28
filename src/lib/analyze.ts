import { ERAS, SET_CATALOG, eraByKey, setByKey } from "./sets";
import type { AnalyzedVideo, Call, Mention, Stance, VideoKind } from "./types";
import {
  type CaptionCue,
  cueStartSeconds,
  quoteStartSeconds,
} from "./youtube";

type Term = { key: string; label: string; patterns: RegExp[] };

const PRODUCTS: Term[] = [
  {
    key: "booster-box",
    label: "Booster box",
    patterns: [/\bbooster boxes\b/g, /\bbooster box\b/g, /\bbb cases?\b/g, /\bboxes?\b(?=.{0,24}(sealed|msrp|reprint))/g],
  },
  {
    key: "etb",
    label: "Elite Trainer Box",
    patterns: [/\belite trainer boxes\b/g, /\belite trainer box\b/g, /\bpc etbs?\b/g, /\betbs?\b/g],
  },
  {
    key: "upc",
    label: "Ultra Premium Collection",
    patterns: [/\bultra premium collections?\b/g, /\bupcs?\b/g],
  },
  {
    key: "booster-bundle",
    label: "Booster bundle",
    patterns: [/\bbooster bundles?\b/g, /\bbundles?\b(?=.{0,18}(pack|sealed|msrp))/g],
  },
  {
    key: "tin",
    label: "Tin",
    patterns: [/\bmini tins?\b/g, /\btin displays?\b/g, /\btins\b/g],
  },
  {
    key: "collection-box",
    label: "Collection box",
    patterns: [/\bcollection boxes?\b/g, /\bposter collections?\b/g, /\btech sticker/g],
  },
  {
    key: "case",
    label: "Unopened case",
    patterns: [/\bcases?\b(?=.{0,20}(box|etb|sealed|booster))/g, /\bsealed cases?\b/g],
  },
  {
    key: "pallet",
    label: "Pallet",
    patterns: [/\bpallets?\b/g],
  },
  {
    key: "sealed",
    label: "Unopened product",
    patterns: [/\bsealed product\b/g, /\bsealed pokemon\b/g, /\bkeep it sealed\b/g, /\bsealed\b/g],
  },
];

function termsFromAliases(
  items: { key: string; label: string; aliases: string[] }[],
): Term[] {
  return items.map((item) => ({
    key: item.key,
    label: item.label,
    patterns: item.aliases.map(
      (alias) => new RegExp(alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"),
    ),
  }));
}

const ERA_TERMS = termsFromAliases(ERAS);

function rollupEras(sets: Mention[], direct: Mention[]): Mention[] {
  const map = new Map<
    string,
    { label: string; mentions: number; talkSeconds: number; sentimentSum: number; weight: number }
  >();
  const add = (
    key: string,
    label: string,
    n: number,
    talk = 0,
    sentiment?: number,
  ) => {
    const current = map.get(key) ?? {
      label,
      mentions: 0,
      talkSeconds: 0,
      sentimentSum: 0,
      weight: 0,
    };
    current.mentions += n;
    current.talkSeconds += talk;
    if (typeof sentiment === "number" && talk > 0) {
      current.sentimentSum += sentiment * talk;
      current.weight += talk;
    }
    map.set(key, current);
  };
  for (const set of sets) {
    const info = setByKey(set.key);
    const era = info ? eraByKey(info.era) : undefined;
    if (era) add(era.key, era.label, set.mentions, set.talkSeconds ?? set.mentions, set.sentiment);
  }
  for (const hit of direct) add(hit.key, hit.label, hit.mentions);
  return [...map.entries()]
    .map(([key, value]) => ({
      key,
      label: value.label,
      mentions: value.mentions,
      talkSeconds: Number(value.talkSeconds.toFixed(1)),
      sentiment: value.weight ? Number((value.sentimentSum / value.weight).toFixed(3)) : undefined,
    }))
    .sort((a, b) => b.mentions - a.mentions);
}

type Phrase = { re: RegExp; score: number };

// Outlook phrases for sealed Pokémon, not operator verbs. Bare buy/sell/reprint
// and restock talk invert the tape (Anon distro reads bearish; Nomics rips read bullish).
const OUTLOOK_PHRASES: Phrase[] = [
  { re: /performing (much )?better than (you |any of you )?think/g, score: 3.1 },
  { re: /world'?s better than/g, score: 2.4 },
  { re: /next stop \$?\d/g, score: 2.6 },
  { re: /hitting new highs|at new highs|new highs/g, score: 2.2 },
  { re: /out of time/g, score: 1.8 },
  { re: /buy signal/g, score: 2 },
  { re: /pounding the table/g, score: 2.2 },
  { re: /load the truck|load up/g, score: 1.8 },
  { re: /things are starting to dry up|supply.{0,28}dry(ing)? up/g, score: 1.7 },
  { re: /undervalued|underpriced|overly cheap/g, score: 1.8 },
  { re: /cheap enough|look(?:s|ing)? cheap/g, score: 1.5 },
  { re: /\baccumulat(?:e|ing)\b/g, score: 1.3 },
  { re: /grand slam|home run/g, score: 1.3 },
  { re: /still going up|move up in price|slowly move up/g, score: 1.4 },
  { re: /short printed|underprinted|print run is (tiny|small)/g, score: 1.6 },
  { re: /absolutely bullish|\bbullish\b/g, score: 1.6 },
  { re: /buy the dip|dip buy/g, score: 1.5 },
  { re: /holding \$\d|hold \$\d|boxes hold/g, score: 1.1 },
  { re: /going to the moon|to the moon/g, score: 1.2 },
  { re: /pump(?:s|ed|ing)?(?: up)?|going to do a 151|do a 151/g, score: 1.8 },
  { re: /best plays? you can make|buy in now|no downside and a lot of upside/g, score: 1.7 },
  { re: /great buys?|best buys?|crazy buy|best time to (?:buy|invest)|fine to buy|safe to (?:buy|move into)|no better time to/g, score: 1.6 },
  { re: /recommend anyone invest|opportunity to buy|easiest plays?|piling up|at the floor|too good of a deal|good price right now|such a good price/g, score: 1.5 },
  { re: /dry(?:ing)? up|dried up/g, score: 1.5 },
  { re: /easiest trade/g, score: 1.8 },
  { re: /very,? very hot|market is .{0,16}hot/g, score: 1.7 },
  { re: /extremely strong/g, score: 1.4 },
  { re: /pokemon'?s? (is )?fine/g, score: 1.2 },
  { re: /\bbreakout\b/g, score: 1.1 },
  { re: /\bupside\b/g, score: 0.7 },
  { re: /properly valued/g, score: 0.35 },
  { re: /bull market/g, score: 0.25 },

  { re: /\bcooked\b/g, score: -2.8 },
  { re: /hold off|stay away|stay out/g, score: -2.4 },
  { re: /overly valued|overvalued|over valued/g, score: -2 },
  { re: /not making sense.{0,28}buy|doesn'?t make sense.{0,32}buy|not the time to buy|not be buying/g, score: -2.2 },
  { re: /price per pack.{0,48}(not making sense|doesn'?t make sense|too (high|expensive)|overpriced)/g, score: -1.8 },
  { re: /(not making sense|doesn'?t make sense|too (high|expensive)|overpriced).{0,48}price per pack/g, score: -1.8 },
  { re: /top signal|top is in|ultimate top/g, score: -2.2 },
  { re: /bear market/g, score: -2 },
  { re: /valuations are (just )?off/g, score: -1.4 },
  { re: /easy money'?s gone/g, score: -1.4 },
  { re: /\bbearish\b/g, score: -1.6 },
  { re: /\bcrash\b/g, score: -1.8 },
  { re: /\bcollapse\b/g, score: -1.8 },
  { re: /dead money/g, score: -1.6 },
  { re: /easy mode is over/g, score: -1.6 },
  { re: /oversupply|too much product|overprinted/g, score: -1.8 },
  { re: /getting reprinted|being reprinted|reprinting/g, score: -1.4 },
  { re: /wave two|wave 2/g, score: -1.2 },
  { re: /wait for msrp|waiting for msrp|wait for restock/g, score: -1.2 },
  { re: /fomo trap|don't fomo|do not fomo|fomo buy/g, score: -0.9 },
  { re: /\btrap\b/g, score: -1.2 },
  { re: /overhyped|hype is over/g, score: -1.3 },
  { re: /\bbubble\b/g, score: -1.4 },
  { re: /\bcorrection\b/g, score: -1 },
  { re: /exercise caution|be careful/g, score: -1.3 },
  { re: /struggling year/g, score: -1.8 },
  { re: /flat market|little to no gains|flat down|going to be flat/g, score: -1.4 },
  { re: /not (really )?good to keep sealed/g, score: -2 },
  { re: /msrp or lower|below msrp|under msrp/g, score: -1.2 },
];

const PREDICTION_HEDGE =
  /\b(i don'?t know|i do not know|not sure|no idea|hard to tell|hard to say|we'?ll see|i'?m not convinced|not (100|one hundred)\s?%|kicking around|who knows|i guess|not ready to pull the trigger)\b/gi;
const PREDICTION_COMMIT =
  /\b(i (100% )?believe|no question|guaranteed|it'?s going to|it will be|you should still|i'?m confident|pound the table|locked in|all in|zero chance|must buy|must sell)\b/gi;
const PREDICTION_HYPOTHETICAL = /\b(if i were to|if you wanted to|you could)\b/;
const TAKE_NEAR =
  /\b(buy|buying|sell|hold|skip|avoid|run|reprint|print|worth|going|believe|call|price|etb|box|set)\b/;

const OPERATOR_TALK =
  /\b(sell[- ]through|units sold|sales over|boxes sell|per day|wholesale|allocation|i sell|we sell|my store|distro|distributor|reprint (has )?landed|buy \d+ packs?|hot buy list|rip and ship|if you have a shop|paying \d+%)\b/;

const SINGLES_TALK =
  /\b(singles?|raw cards?|near[- ]mint raw|slabs?|psa\s*\d+|graded cards?|penny sleeves?|top[- ]?loaders?|card savers?|hot buy list|set cards|cards)\b/;

const SHOP_SOURCING =
  /\b(i('ll| will) buy your|hot buy list|rip and ship|if you have a shop|for your (live )?stream|flash sale|spend(ing)? to zero|my customers|fulfill(?:ing)? (?:their |the )?orders?)\b/;

const OFF_TOPIC =
  /\b(magic the gathering|\bmtg\b|riftbound|one piece|game of thrones|disney world|\bwdw\b)\b/;

const SEALED_CONTEXT =
  /\b(sealed|booster|etb|upc|case|tin|bundle|pallet|msrp|reprint|print run|shrink|box|boxes)\b/;

const SKU_KIND: { key: string; re: RegExp }[] = [
  { key: "etb", re: /\b(elite trainer boxes?|etbs?)\b/g },
  { key: "bundle", re: /\b(booster )?bundles?\b/g },
  { key: "upc", re: /\b(ultra premium collections?|upcs?)\b/g },
  { key: "tin", re: /\b(mini tins?|tins)\b/g },
  { key: "booster-box", re: /\bbooster boxes?\b/g },
  { key: "case", re: /\b(sealed )?cases?\b/g },
];

function skuKindsIn(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const sku of SKU_KIND) {
    sku.re.lastIndex = 0;
    if (sku.re.test(lower)) found.push(sku.key);
  }
  return found;
}

const SKU_WORD =
  /\b(booster bundles?|bundles?|elite trainer boxes?|etbs?|ultra premium collections?|upcs?|mini tins?|\btins\b|booster boxes?|cases?)\b/;
const SKU_VALUE =
  /\b(price per pack|per pack|overpriced|not making sense|doesn'?t make sense|makes more sense|better value|to buy the|buy the)\b/;

function skuTiedToValueTalk(text: string) {
  const t = text.toLowerCase();
  if (!SKU_WORD.test(t) || !SKU_VALUE.test(t)) return false;
  SKU_WORD.lastIndex = 0;
  SKU_VALUE.lastIndex = 0;
  const skuThenValue = new RegExp(`${SKU_WORD.source}.{0,80}${SKU_VALUE.source}`, "i");
  const valueThenSku = new RegExp(`${SKU_VALUE.source}.{0,80}${SKU_WORD.source}`, "i");
  return skuThenValue.test(t) || valueThenSku.test(t);
}

function skuRelativeTalk(prev = "", current = "", next = "") {
  const cur = current.toLowerCase();
  if (!cur) return false;
  const curKinds = new Set(skuKindsIn(cur));
  const aroundKinds = new Set(skuKindsIn(`${prev} ${current} ${next}`));
  if (skuTiedToValueTalk(cur)) return true;
  if (curKinds.size >= 1 && aroundKinds.size >= 2) return true;
  if (/\bmakes more sense\b/.test(cur) && curKinds.size >= 1) return true;
  return false;
}
const THIS_SET =
  /\b(this|that|the) (set|box|etb|upc|bundle|one)\b|\bthese (boxes|etbs|bundles|ones)\b/i;
const TOPIC_SHIFT =
  /\b(but then we (get|go|move) to|moving on|next up|another set|now (let's |we )?(look at|talk about|get to)|meanwhile)\b/i;
const TOPIC_TTL_SECONDS = 90;

function labelIsAmbiguous(label: string) {
  const lower = label.toLowerCase();
  return SET_CATALOG.some(
    (other) => other.label.toLowerCase() !== lower && other.label.toLowerCase().includes(lower),
  );
}

const SET_MATCHERS = SET_CATALOG.map((set) => {
  const names = labelIsAmbiguous(set.label) ? [...set.aliases] : [set.label, ...set.aliases];
  return {
    key: set.key,
    label: set.label,
    needles: names
      .map((alias) => alias.trim().toLowerCase())
      .filter((alias, index, all) => (alias === "151" || alias.length >= 3) && all.indexOf(alias) === index)
      .sort((a, b) => b.length - a.length),
  };
});

function countHits(text: string, terms: string[]) {
  let hits = 0;
  for (const term of terms) {
    const pattern = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
    const match = text.match(pattern);
    if (match) hits += match.length;
  }
  return hits;
}

function countTerms(text: string, terms: Term[]): Mention[] {
  const mentions: Mention[] = [];
  for (const term of terms) {
    let n = 0;
    for (const pattern of term.patterns) {
      pattern.lastIndex = 0;
      const match = text.match(pattern);
      if (match) n += match.length;
    }
    if (n > 0) mentions.push({ key: term.key, label: term.label, mentions: n });
  }
  return mentions.sort((a, b) => b.mentions - a.mentions);
}

function clamp(value: number, min = -1, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function negatedAt(text: string, index: number) {
  const window = text.slice(Math.max(0, index - 36), index);
  return /\b(not|n't|never|no|don't|do not)\b/.test(window);
}

const DAY_MS = 86_400_000;
const RECENT_CALL_DAYS = 21;
const STALE_CALL_DAYS = 60;

function videoAsOfMs(publishedAt: string) {
  const parsed = Date.parse(publishedAt);
  return Number.isFinite(parsed) ? parsed : Date.parse("2026-12-28T00:00:00.000Z");
}

function countWord(raw: string) {
  const t = raw.replace(/^an? /, "").trim();
  if (t === "couple") return 2;
  if (t === "few") return 3;
  if (t === "several") return 4;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function unitToDays(unit: string) {
  if (unit.startsWith("day")) return 1;
  if (unit.startsWith("week")) return 7;
  if (unit.startsWith("month")) return 30;
  if (unit.startsWith("year")) return 365;
  return 1;
}

/** How far back the speaker is pointing, in days. null = no time cue. */
function referencedAgeDays(text: string, asOfMs: number): number | null {
  const t = text.toLowerCase();
  const ages: number[] = [];
  const note = (days: number) => ages.push(Math.max(0, days));

  for (const match of t.matchAll(
    /\b((?:a |an )?couple|(?:a )?few|several|\d+)\s+(days?|weeks?|months?|years?)\s+ago\b/g,
  )) {
    note(countWord(match[1]) * unitToDays(match[2]));
  }
  for (const match of t.matchAll(
    /\b(?:in|over) the (?:last|past)\s+((?:a |an )?couple|(?:a )?few|several|\d+)\s+(days?|weeks?|months?|years?)\b/g,
  )) {
    note(countWord(match[1]) * unitToDays(match[2]));
  }

  if (/\b(today|tonight|this morning|earlier today|just now)\b/.test(t)) note(0);
  if (/\b(yesterday|last night)\b/.test(t)) note(1);
  if (/\bthe other day\b/.test(t)) note(3);
  if (/\bthis week\b/.test(t)) note(4);
  if (/\b(last week|a week ago)\b/.test(t)) note(7);
  if (/\b(recently|last (video|stream|episode|upload))\b/.test(t)) note(7);
  if (/\bthis month\b/.test(t)) note(12);
  if (/\blast month\b/.test(t)) note(30);

  const asOf = new Date(asOfMs);
  for (const match of t.matchAll(/\b(20\d{2})\b/g)) {
    const year = Number(match[1]);
    if (year < asOf.getFullYear()) {
      note((asOfMs - Date.UTC(year, 6, 1)) / DAY_MS);
    }
  }

  const recentAlready = ages.some((days) => days <= RECENT_CALL_DAYS);
  if (!recentAlready) {
    if (
      /\b(back then|back when|at the time|at (the )?(original )?release|when it (first )?(came out|released|dropped)|beginning of the (bear|bull) market|years ago|last year)\b/.test(
        t,
      )
    ) {
      note(STALE_CALL_DAYS + 1);
    }
  }

  if (!ages.length) return null;
  if (ages.some((days) => days <= RECENT_CALL_DAYS)) return Math.min(...ages);
  return Math.max(...ages);
}

function restatingNow(text: string) {
  return /\b(right now|at this price|currently|still (think|a buy|buying|hold)|i would (still )?(buy|hold|avoid))\b/.test(
    text,
  );
}

function talkingAboutThen(text: string) {
  return (
    /\b(said|told|called it|was saying|were saying|thought it was)\b/.test(text) ||
    /\b(was|were)\s+(a |an )?(buy|sell|skip|good deal)\b/.test(text) ||
    /\b(should have|would have|could have|you'd have)\b/.test(text) ||
    /\bdidn'?t want to buy\b/.test(text)
  );
}

function stalePastCall(sentence: string, prev = "", next = "", asOfMs = 0) {
  const s = sentence.toLowerCase();
  if (restatingNow(s)) return false;
  const around = `${prev} ${sentence} ${next}`.toLowerCase();
  const age = referencedAgeDays(around, asOfMs);
  if (age != null && age <= RECENT_CALL_DAYS) return false;
  if (age == null || age < STALE_CALL_DAYS) return false;
  return talkingAboutThen(s) || talkingAboutThen(around);
}

function phraseApplies(text: string, matched: string, index: number) {
  const before = text.slice(Math.max(0, index - 52), index);
  const after = text.slice(index + matched.length, index + matched.length + 56);
  const around = `${before}${matched}${after}`;
  if (/\bcrash/.test(matched)) {
    if (/\b(safe from|won't|will not|not going to|no|cancelled|canceled|hasn't|has not|without)\b/.test(before)) {
      return false;
    }
    if (/\b(may happen|haven't released|has not released|unreleased|sets that haven't)\b/.test(text)) {
      return false;
    }
  }
  if (/reprint/.test(matched)) {
    if (
      /\b(hasn't|has not|haven't|have not|no|not been|without|love|want|welcome|hope for|buy the dip)\b/.test(
        before,
      )
    ) {
      return false;
    }
    if (/\b(hasn't been|there just hasn't|love to see|want to see)\b/.test(text)) return false;
  }
  if (/overvalued|over valued|overly valued/.test(matched)) {
    if (/\b(at the time|looked a little|they're like|they said|people said|was the exact)\b/.test(text)) {
      return false;
    }
  }
  if (/correction/.test(matched) && /\b(had a bit|at the time|little bit of a)\b/.test(text)) {
    return false;
  }
  if (/\btrap\b/.test(matched) && /\b(not a trap|isn't a trap|no trap)\b/.test(around)) return false;
  if (/(great|best) buys?/.test(matched) && /\b(not|never|n't|don't think|do not think)\b/.test(before)) {
    return false;
  }
  if (/best time to (?:buy|invest)/.test(matched) && /\b(not|never|wasn't|was not|was weeks ago)\b/.test(`${before} ${after}`)) {
    return false;
  }
  if (/bear market/.test(matched)) {
    if (/\b(doesn't even matter|does not matter|whether or not|even if|worst case|we were in|was in|were in)\b/.test(text)) {
      return false;
    }
  }
  if (/\bcrash/.test(matched) && /\b(had a|had an|catastrophic crash|crash down)\b/.test(text)) {
    return false;
  }
  if (/reprint/.test(matched) && /\b(wouldn't be surprised|would not be surprised|if pok[eé]mon (?:company|center))\b/.test(text)) {
    return false;
  }
  return true;
}

function phraseScore(text: string, asOfMs: number, prev = "", next = "") {
  if (stalePastCall(text, prev, next, asOfMs)) return { score: 0, hits: 0 };
  if ((reportedSpeech(text) || reportedSpeech(prev)) && !speakerEndorses(text) && !speakerEndorses(prev)) {
    return { score: 0, hits: 0 };
  }
  let score = 0;
  let hits = 0;
  for (const phrase of OUTLOOK_PHRASES) {
    const re = new RegExp(phrase.re.source, "gi");
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      if (negatedAt(text, match.index)) continue;
      if (!phraseApplies(text, match[0].toLowerCase(), match.index)) continue;
      score += phrase.score;
      hits += 1;
      if (match[0].length === 0) re.lastIndex += 1;
    }
  }
  return { score, hits };
}

function usableChunks(text: string) {
  const chunks = sentences(text).filter((chunk) => {
    const lower = chunk.toLowerCase();
    if (OPERATOR_TALK.test(lower)) return false;
    if (OFF_TOPIC.test(lower) && !/\b(pokemon|pokémon|prismatic|30th|etb)\b/.test(lower)) {
      return false;
    }
    return true;
  });
  if (chunks.length > 0) return chunks;
  const lower = text.toLowerCase();
  if (OPERATOR_TALK.test(lower) || (OFF_TOPIC.test(lower) && !/\b(pokemon|pokémon|prismatic|30th|etb)\b/.test(lower))) {
    return [];
  }
  return [text];
}

function scoreWindow(text: string, asOfMs: number) {
  const chunks = usableChunks(text);
  return chunks.reduce(
    (acc, chunk, index) => {
      const prev = chunks[index - 1] ?? "";
      const nextChunk = chunks[index + 1] ?? "";
      if (!currentOutlookTalk(chunk, asOfMs, prev, nextChunk)) return acc;
      const next = phraseScore(chunk.toLowerCase(), asOfMs, prev, nextChunk);
      return { score: acc.score + next.score, hits: acc.hits + next.hits };
    },
    { score: 0, hits: 0 },
  );
}

function stripTitleEcho(text: string) {
  const head = text.slice(0, 2800).toLowerCase();
  if (!/figured it'?d be a good title|good title though|throw the old .{0,40}thumbnail/.test(head)) {
    return text;
  }
  return text.replace(/\b(bull market|bear market|cooked)\b/gi, " ");
}

function scoreOutlook(text: string, asOfMs: number) {
  const head = text.slice(0, 2800).toLowerCase();
  if (/figured it'?d be a good title|good title though|throw the old .{0,40}thumbnail/.test(head)) {
    return { sentiment: 0, hits: 0 };
  }
  const spoken = stripTitleEcho(text);
  const opening = spoken.slice(0, 8000);
  const rest = spoken.slice(8000, 28_000);
  const openingHits = scoreWindow(opening, asOfMs);
  const restHits = scoreWindow(rest, asOfMs);
  // Long Q&As wander; the take is in the first minutes, not hour two.
  if (spoken.length > 40_000) {
    restHits.score = 0;
    restHits.hits = 0;
  }
  openingHits.score = clamp(openingHits.score, -4.2, 4.2);
  restHits.score = clamp(restHits.score, -2.4, 2.4);
  const raw = openingHits.score + restHits.score * 0.22;
  const sentiment = clamp(raw / 5.2);
  return {
    sentiment,
    hits: openingHits.hits + restHits.hits,
  };
}

export function classifyKind(title: string): VideoKind {
  const t = title.toLowerCase();
  if (t.includes("#shorts") || t.includes("#short") || /#shorts\b/.test(t)) return "short";
  if (/rip n ship|rip and ship|night rips|pack opening|box break|bounties/.test(t)) return "rip";
  if (
    /market|invest|sealed|booster|etb|upc|reprint|bear|bull|distribution|distro|outlook|portfolio|2027|q&a|q \/ a|cooked|crash|highs|30th|premium/.test(
      t,
    )
  ) {
    return "market";
  }
  return "other";
}

export function kindWeight(kind: VideoKind) {
  switch (kind) {
    case "market":
      return 1.45;
    case "other":
      return 1;
    case "short":
      return 0.4;
    case "rip":
      return 0.22;
  }
}

function cleanQuote(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function sentences(text: string) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => cleanQuote(part))
    .filter((part) => part.length > 24 && part.length <= 600);
}

function sentencesFromCues(
  cues: CaptionCue[],
): { text: string; startSeconds: number; complete: boolean }[] {
  const out: { text: string; startSeconds: number; complete: boolean }[] = [];
  let buf: string[] = [];
  let start = 0;

  const push = (text: string, startSeconds: number, complete: boolean) => {
    const cleaned = cleanQuote(text);
    if (cleaned.length >= 12) out.push({ text: cleaned, startSeconds, complete });
  };

  for (const cue of cues) {
    const piece = cleanQuote(cue.text);
    if (!piece) continue;
    const t0 = cueStartSeconds(cue);
    if (buf.length === 0) start = t0;
    buf.push(piece);

    const soFar = cleanQuote(buf.join(" "));
    const pieces = soFar.split(/(?<=[.!?])\s+/);
    if (pieces.length > 1) {
      const last = pieces.pop() ?? "";
      for (const sentence of pieces) {
        push(sentence, start, true);
        start = t0;
      }
      buf = last ? [last] : [];
      if (!last) start = 0;
    } else if (soFar.length > 600) {
      push(soFar, start, false);
      buf = [];
      start = 0;
    }
  }
  if (buf.length) push(buf.join(" "), start, /[.!?]$/.test(cleanQuote(buf.join(" "))));
  return out;
}

const PROCESS_SELL =
  /\b(whenever i (go to )?sell|when i go to sell|if i sell|how i sell|ready to sell|prepackage|consignment|print out a sheet|slip it in the box|send it off|they sell it|send you a check)\b/i;
const FAR_HORIZON =
  /\b(until i (do )?sell|when that day comes|final resting place|storage units?|start taking profits|in \d+(,\d+)? years|\d+\s*(to|-)\s*\d+\s*years|\d[,\s]+\d[,\s]*\d*\s*years)\b/i;

function isQuestion(sentence: string) {
  const t = sentence.trim();
  if (t.endsWith("?")) return true;
  return /^(how |what |why |when |where |who |do you |did you |would you |can you |are you )/i.test(t);
}

const SPEAKER_VOICE =
  /\b(i|i'm|i am|i'd|i would|i will|i'll|i've|we|we're|you should|don't|do not|never|time to|tempted to)\b/;
const OTHER_AGENT =
  /\b(people|someone|somebody|they|they're|them|scalpers?|bots?|botters?|sellers?|youtubers?|poketubers?|influencers?|customers?|collectors?|vendors?|stores?|shops?|everybody|everyone|folks|who)\b/;
const NEGATION =
  /\b(not|never|no|don't|do not|doesn't|does not|didn't|did not|won't|will not|wouldn't|would not|can't|cannot|shouldn't|should not|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|ain't)\b/;
const CARD_OBJECT =
  /\b(charizard|pikachu|umbreon|magikarp|greninja|lucario|tyranitar|penny|zard|illustration rare|\bsir\b|promo card|raw card)\b/;
const BUY_VERB =
  /\b(buy(?:ing)?|accumulate|accumulating|stack(?:ing)?|load(?:ing)? up(?: on)?|pick(?:ing)? up|mov(?:e|ing) into)\b/g;
const AVOID_PHRASE =
  /\b(avoid|stay away|pass on|hold off|holding off|no longer buying|not buying|not interested in buying|don't want to (?:buy|hold)|do not want to (?:buy|hold)|not a product that i want to hold|hold out on)\b/;

function currentOutlookTalk(sentence: string, asOfMs: number, prev = "", next = "") {
  const s = sentence.toLowerCase();
  const nearby = `${prev} ${sentence} ${next}`.toLowerCase();
  if (OPERATOR_TALK.test(s) || isQuestion(sentence)) return false;
  if (stalePastCall(sentence, prev, next, asOfMs)) return false;
  if (pastNarrative(nearby) && !restatingNow(s)) return false;
  if ((reportedSpeech(s) || reportedSpeech(prev)) && !speakerEndorses(s) && !speakerEndorses(prev)) {
    return false;
  }
  if (thirdPartyOnly(s)) return false;
  if (incidentalMarketVerb(s)) return false;
  return true;
}

function speakerEndorses(sentence: string) {
  return /\b(i (?:tend to )?agree|i think (?:you|they) should|i(?:'m| am) telling|i(?:'ve| have) been (?:telling|screaming)|you should|i would|i will|i'm buying|i am buying)\b/.test(
    sentence,
  );
}

function reportedSpeech(sentence: string) {
  return /\b(people (?:are |were |will )?(?:probably )?(?:looking at .{0,40} and )?(?:say|said|saying|like)|they(?:'re| are| were|'ll| will)? (?:all )?(?:say|said|saying|like)|everyone(?:'s| is| was) like|(?:youtubers?|poketubers?|influencers?) (?:say|said|telling|told)|i was told|i heard|were all saying|keep telling you|telling you to|they(?:'ll| will) say|had another individual|(?:owner|customer) .{0,24}said|randomly said|disagreeing with that saying|saying,? ["']?(?:yeah|i(?:'m| am| will|'ll)))\b/.test(
    sentence.toLowerCase(),
  );
}

function pastNarrative(text: string) {
  return /\b(when i was a kid|when i was \d+|as a kid|growing up|pocket money|sunday newspapers)\b/.test(
    text.toLowerCase(),
  );
}

function incidentalMarketVerb(sentence: string) {
  return /\b(buying from|buy setup|get some pretty good deals|wherever you(?:'re| are) buying)\b/.test(
    sentence,
  );
}

function skuOnlyCall(sentence: string) {
  return /\b(premium collection|lucario|tyranitar|ex box|ditto premium|flimsy|rips or tears)\b/.test(
    sentence.toLowerCase(),
  );
}

function ripPackTalk(sentence: string) {
  const s = sentence.toLowerCase();
  return /\b(pull rates?|these packs|booster packs?)\b/.test(s) && !/\b(etb|booster box|elite trainer|sealed)\b/.test(s);
}

function futureBuyTiming(sentence: string) {
  return /\b((?:that'?ll|that will|will|would|going to) be a good time to buy|potentially.{0,48}good time to buy)\b/.test(
    sentence.toLowerCase(),
  );
}

function unassertedIf(sentence: string) {
  const t = sentence.trim();
  if (!/^(if |because if |and if |but if )/i.test(t)) return false;
  if (/\b(i think|i believe|i(?:'m| am| will| would)|you should|time to)\b/.test(t.toLowerCase())) {
    return false;
  }
  return true;
}

function reversedNext(next: string) {
  return /\b(now is the time|that'?s now finished|that is now finished|i take that back|changed my mind)\b/.test(
    next.toLowerCase(),
  );
}

function shopFulfillment(text: string) {
  return /\b(customers?|fulfill|get them a box|their orders?)\b/.test(text.toLowerCase());
}

function thirdPartyOnly(sentence: string) {
  if (!OTHER_AGENT.test(sentence)) return false;
  if (SPEAKER_VOICE.test(sentence) && speakerEndorses(sentence)) return false;
  const buyByOther =
    /\b(people|someone|somebody|they|they're|scalpers?|stores?|vendors?|customers?|collectors?|everyone|everybody|folks)\b.{0,40}\b(buy|buying|bought|sell|selling|sold|hold|holding|pick(?:ing)? up)\b/.test(
      sentence,
    );
  return buyByOther && !/\b(i(?:'m| am| will| would|'d)|we(?:'re| are)|you should|time to|tempted to)\b.{0,24}\b(buy|buying|hold|holding|sell|selling)\b/.test(
    sentence,
  );
}

function clauseBefore(text: string, index: number) {
  const slice = text.slice(0, index);
  const cut = Math.max(
    slice.lastIndexOf("."),
    slice.lastIndexOf("?"),
    slice.lastIndexOf("!"),
    slice.lastIndexOf(","),
    slice.lastIndexOf(";"),
  );
  return slice.slice(cut + 1);
}

function negatedBefore(text: string, index: number) {
  const before = text.slice(Math.max(0, index - 72), index);
  if (/\b(can'?t|cannot) help but\s+$/.test(before)) return false;
  if (/\bnot just like the best sets that you have to\s+$/.test(before)) return false;
  if (/\b(don'?t|do not|not) (?:necessarily )?think.{0,48}(?:bad|terrible) time to (?:be )?\s*$/.test(before)) {
    return false;
  }
  if (/\b(would not|wouldn'?t) be shocked if\b/.test(before)) return false;
  if (/\b(not saying|never said|have not said|haven'?t said|not said)\b/.test(before)) return false;
  if (/\b(don'?t|do not) know\b/.test(before)) return false;
  if (/\bnot included\b/.test(before)) return false;
  if (/\bno point (?:in )?\s*$/.test(before)) return true;
  if (/\b(not interested in|should not be|shouldn'?t be)\s+$/.test(before)) return true;
  if (
    /\b(don'?t|do not|didn'?t|did not) think (?:i(?:'m| am| will)|i'?ll|we(?:'re| are)) (?:going to |gonna )?(?:be )?\s*$/.test(
      before,
    )
  ) {
    return true;
  }
  return /\b(not|never|don'?t|do not|doesn'?t|does not|didn'?t|did not|won'?t|will not|wouldn'?t|would not|can'?t|cannot|shouldn'?t|should not|isn'?t|aren'?t)\s+(?:really |actually |even |just |be |been |going to |gonna |want to |wanna |recommend |planning to |trying to |going out and ){0,4}$/.test(
    before,
  );
}

function otherAgentBefore(text: string, index: number) {
  const clause = clauseBefore(text, index);
  if (!OTHER_AGENT.test(clause)) return false;
  return !/\b(i|i'm|i am|i'd|i would|i will|i'll|i've|we|we're|you should)\b/.test(clause);
}

function pastActBefore(text: string, index: number, verb: string) {
  if (/^(bought|sold|held)$/.test(verb)) return true;
  const before = text.slice(Math.max(0, index - 40), index);
  if (/\b(was|were|had been|used to)\s+(?:\w+\s+){0,2}$/.test(before)) return true;
  if (/\b(remember|recalled|managed to)\b/.test(text) && /\b(buy|buying|bought|sell|sold|selling)\b/.test(verb)) {
    return true;
  }
  return false;
}

function marketAct(text: string, index: number, verb: string) {
  const after = text.slice(index, index + verb.length + 32);
  const before = text.slice(Math.max(0, index - 28), index);
  if (/^buy(?:ing)? (?:setups?|signals?|a box|a case|sides?|costs?|prices?|lists?|nows?)\b/.test(after)) {
    return true;
  }
  if (/^buy it nows?\b/.test(after) && !/\bif you $/.test(before) && !/\byou $/.test(before)) return true;
  if (/\b(on a |another |the |a )$/.test(before) && /^buy it nows?\b/.test(after)) return true;
  if (/^buy back up\b/.test(after) || (/\bstarts to $/.test(before) && /^buy\b/.test(after))) return true;
  if (/^hold(?:ing)? (?:up|on(?: a second)?|cash|funds|close|above|around|at|tight|its value|the floor|a (?:massive )?premium|(?:a |the )?premium)\b/.test(after)) {
    return true;
  }
  if (/^holding (?:as|anywhere|for|on that|within)\b/.test(after)) return true;
  if (/\b(price|box|set|it|they|these|this) (?:is |are |was |were |has been |have been )?(?:still |pretty much |just )?$/.test(before) && /^hold/.test(after)) {
    return true;
  }
  if (/^load(?:ing)? up (?:tabs?|some 151|prismatic|the)\b/.test(after) && !/\bon\b/.test(after)) return true;
  if (/^mov(?:e|ing) on\b/.test(after)) return true;
  if (/\bbuying so much time\b/.test(text)) return true;
  return false;
}

function counterfactualBuy(sentence: string, index: number) {
  const before = sentence.slice(0, index);
  if (!/\bif\b/.test(before)) return false;
  if (/\bif (?:i|you) (?:had|have) (?:the )?(?:money|funds|space|cash)\b/.test(sentence)) return false;
  if (/\bif you (?:don't|do not|can't|cannot) hold\b/.test(sentence)) return false;
  if (/\bif you(?:'re| are) not buying\b/.test(sentence) && /\bregret\b/.test(sentence)) return false;
  return /\bif\b.{0,90}\b(was|were|had|going out of print)\b/.test(before);
}

function hypotheticalPlan(sentence: string) {
  return /\b(someone could say|i would have|could have bought|was a great time to buy|that was an amazing time to pick up|i could easily sit here and just say|seeing if this is a product)\b/.test(
    sentence.toLowerCase(),
  );
}

function owningHold(sentence: string) {
  return /\b((?:don't|do not|doesn't|does not|didn't|did not|never|not) hold|hold any|if you (?:already )?hold|already hold|i hold a lot|(?:people|those|anyone) who hold)\b/.test(
    sentence,
  );
}

function objectAfterVerb(sentence: string, verbEnd: number): SetRef | null {
  const after = sentence.slice(verbEnd, verbEnd + 90);
  const than = after.search(/\bthan\b/);
  const window = (than >= 0 ? after.slice(0, than) : after).toLowerCase();
  const hits = setHitsInText(window).filter((hit) => {
    const before = window.slice(Math.max(0, hit.index - 16), hit.index);
    return !/\b(?:stronger|better|worse|more|less) than\s+$/.test(before);
  });
  return hits[0] ? { key: hits[0].key, label: hits[0].label } : null;
}

function subjectSet(sentence: string): SetRef | null {
  const hits = setHitsInText(sentence).filter((hit) => {
    const before = sentence.toLowerCase().slice(Math.max(0, hit.index - 8), hit.index);
    return !/\bthan\s+$/.test(before) && !comparisonSetMention(sentence.toLowerCase(), hit.index);
  });
  return hits[0] ? { key: hits[0].key, label: hits[0].label } : null;
}

function upsideObject(sentence: string): SetRef | null {
  const s = sentence.toLowerCase();
  if (
    /\bpump out\b|\bpump the market\b|\bafter (?:this |the )?pump\b|\bif .{0,40}pumps\b|\bpumped way over\b|\bfor me\b.{0,24}\bpump\b|\bpump .{0,24} for me\b/.test(
      s,
    )
  ) {
    return null;
  }
  if (/\bbuy setup\b/.test(s)) return null;
  if (/\b(not|never|n't|don'?t think|do not think).{0,80}(best buy|good buy|great buy|strong buy)\b/.test(s)) {
    return null;
  }
  if (/\bcautious\b/.test(s)) return null;
  if (
    /\bpump(?:s|ed|ing)?(?: up)?\b/.test(s) &&
    !/\b(buy|buying|stack|pick up|best play|easiest play|don't hold|do not hold|should|do a 151)\b/.test(s)
  ) {
    return null;
  }
  if (
    !/\b(pump(?:s|ed|ing)?(?: up)?|explode in price|going to do a 151|do a 151|best plays? you can make|easiest plays?|buy in now|strong buy|great buy|best buy|good buy|very good buy|crazy buy)\b/.test(
      s,
    )
  ) {
    return null;
  }
  if (!/\b(i think|i believe|i'm telling|going to|will|is a|it's|this is)\b/.test(s) && !SPEAKER_VOICE.test(s)) {
    return null;
  }
  return subjectSet(sentence);
}

type ReadCall = { stance: Stance; object: SetRef | null };

function firstVerb(text: string, pattern: RegExp) {
  pattern.lastIndex = 0;
  const match = pattern.exec(text);
  if (!match || match.index == null) return null;
  return { verb: match[0], index: match.index, end: match.index + match[0].length };
}

function interpretCall(
  sentence: string,
  prev = "",
  next = "",
  asOfMs = 0,
): ReadCall | null {
  const s = sentence.toLowerCase();
  const around = `${prev} ${sentence} ${next}`.toLowerCase();
  const sentenceAt = prev.toLowerCase().lastIndexOf(s.slice(0, Math.min(48, s.length)));
  const beforeQuote = (sentenceAt >= 0 ? prev.slice(Math.max(0, sentenceAt - 360), sentenceAt) : prev.slice(-360)).toLowerCase();
  if (OPERATOR_TALK.test(s)) return null;
  if (isQuestion(sentence)) return null;
  if (stalePastCall(sentence, prev, next, asOfMs)) return null;
  if (hypotheticalPlan(sentence) || unassertedIf(sentence) || futureBuyTiming(sentence)) return null;
  if (CARD_OBJECT.test(s) && !SEALED_CONTEXT.test(s)) return null;
  if (skuOnlyCall(sentence) || ripPackTalk(sentence) || incidentalMarketVerb(s)) return null;
  if (/\b(promos?|stamped promo)\b/.test(s) && !/\b(etb|booster box|elite trainer)\b/.test(s)) return null;
  if (/\bpull rates?\b/.test(around) && /\b(pass on the etb|pass on the elite trainer)\b/.test(s)) return null;
  if (/\b(running out of space|liquidate them|forced into a position)\b/.test(s)) return null;
  if (/\b(don'?t love|do not love|return very poorly|loose packs)\b/.test(s)) return null;
  if (/\bwhy didn'?t we buy\b/.test(s) || /\bwe(?:'ll| will) say\b.{0,40}\bbuy\b/.test(s)) return null;
  if (/\bthese sets on release\b/.test(s)) return null;
  if (/\bwhen i was buying\b/.test(s) && /\b(151|bundles?)\b/.test(s) && !/\b(i(?:'m| am) buying|you should)\b/.test(s)) {
    return null;
  }
  if (/\beveryone wants it\b/.test(s) && /\bpump/.test(s)) return null;
  if (/\bif you(?:'re| are) not picking up\b/.test(s) && !/\b(should|need to|have to) pick(?:ing)? up\b/.test(s)) {
    return null;
  }
  if (
    /\bgood hold\b/.test(s) &&
    /\b(i(?:'m| am) out|not going to .{0,16}accumulat|means i(?:'m| am) out)\b/.test(`${next} ${around}`.toLowerCase())
  ) {
    return null;
  }
  if (pastNarrative(around) && !restatingNow(s)) return null;
  if (/\b(haven'?t sold|not sold|didn'?t sell|wasn'?t selling|never once said.{0,40}sold)\b/.test(s)) {
    return null;
  }
  if (PROCESS_SELL.test(s)) return null;
  if (shopFulfillment(around) && /\b(never sell|not selling|sell a box)\b/.test(s)) return null;
  if (
    /\b(they(?:'re| are) like|had another individual|they(?:'ll| will) say|disagreeing with that saying)\b/.test(
      beforeQuote,
    ) &&
    !speakerEndorses(beforeQuote) &&
    !/\b(i agree|same here|that'?s what i|i(?:'m| am) doing the same)\b/.test(s)
  ) {
    return null;
  }
  if (reportedSpeech(s) && !speakerEndorses(s) && !speakerEndorses(beforeQuote)) {
    return null;
  }
  if (thirdPartyOnly(s)) return null;
  if (reversedNext(next) && /\b(shouldn'?t buy|should not buy|not buying|don'?t buy)\b/.test(s)) {
    return null;
  }
  if (/\b(buying, holding, or|buy, hold, or)\b/.test(s)) return null;
  if (/\b(not saying|have not said|haven'?t said|never said).{0,40}\b(buy|buying)\b/.test(s)) {
    return null;
  }
  if (/\bwould not be shocked if\b/.test(s) || /\bwouldn'?t be shocked if\b/.test(s)) return null;

  if (/\b(affiliate|subscribe|like the video|support the channel)\b/.test(s)) return null;
  if (/\b(recommendations on when to buy|when to buy into these sets)\b/.test(s)) return null;
  if (/\b(not selling out|selling out without)\b/.test(s)) return null;
  if (/\b(i hold my position|hold large amounts of cash|hold(?:ing)? cash|holding funds)\b/.test(s)) {
    return null;
  }
  if (
    /\b(didn't buy|did not buy|i did buy|i bought|i sold|i had planned on holding|when i was a kid|i got from|would have been|purchased|had no opportunity)\b/.test(
      s,
    ) &&
    !restatingNow(s)
  ) {
    return null;
  }
  if (/\b(wouldn't even buy|would not even buy|wouldn't really buy that)\b/.test(s)) return null;
  if (/\b(buying some people's|buying people's|they're like|they are like|people will tell you)\b/.test(s)) {
    return null;
  }
  if (/\b(can't|cannot) buy any more\b/.test(s)) return null;
  if (/\b(is not about|not talking about)\b/.test(s)) return null;
  if (/\bselling a .{0,24} tomorrow\b/.test(s)) return null;
  if (/\b(selling nothing|not selling|won't sell|will not sell)\b/.test(s) && /\b(years?|hold)\b/.test(s)) {
    return { stance: "hold", object: callObject(sentence) };
  }
  if (
    /\b(not sitting here trying to say|not saying|i'm not saying|i am not saying).{0,48}(you should buy|to buy)\b/.test(
      s,
    )
  ) {
    return null;
  }
  if (/\b(will not buy|won't buy|not buy) (?:them |it |this )?now\b/.test(s)) {
    return { stance: "avoid", object: callObject(sentence) };
  }
  if (/\bin place of\b/.test(s)) return null;
  if (
    /\b(already have my position|already have (?:a |my )?position|already have .{0,40}bags|heavy bags)\b/.test(s) &&
    /\bnot buying more\b/.test(s) &&
    !/\b(you should not|don't buy|do not buy|stay away)\b/.test(around)
  ) {
    return null;
  }
  if (/\bnot buying (?:it|them|this) for a quick flip\b/.test(s)) return null;
  if (/\b(intelligent money|people think|that's the logic)\b/.test(s) && /\bi(?:'m| am) going to buy\b/.test(s)) {
    return null;
  }
  if (/\bthat card and that box\b/.test(s)) return null;
  if (/\bboth of them\b/.test(s) && uniqueSetsInText(sentence).length < 2) return null;
  if (/\bi was for a while\b/.test(s) || /\blike(?: like)? crown zenith i was\b/.test(s)) return null;
  if (/^(?:um,? )?(?:hey,? )?if\b/.test(s) && /\bi(?:'m| am) buying\b/.test(s) && !/\b(right now|currently)\b/.test(s)) {
    return null;
  }
  if (
    /\b(for the last year|over the last year|i(?:'ve| have) been just buying)\b/.test(s) &&
    !/\b(still|right now|currently)\b/.test(s)
  ) {
    return null;
  }
  if (
    /\b(people are seeing|instagram influencers|guy was saying|were saying|they'll say|they will say)\b/.test(s) &&
    !speakerEndorses(s)
  ) {
    return null;
  }
  if (/^now again, if i(?:'m| am) buying\b/.test(s) || /\bif i(?:'m| am) buying sealed product today\b/.test(s)) {
    return null;
  }
  if (
    /\bpeople are (?:just )?like\b/.test(around) &&
    /\bi(?:'m| am) going to buy\b/.test(s) &&
    !/\bi(?:'m| am) still buying\b/.test(s)
  ) {
    return null;
  }
  if (/\bdon'?t even know if it(?:'s| is) going to be the best place\b/.test(`${s} ${next}`.toLowerCase())) {
    return null;
  }

  const object = callObject(sentence);
  const mildPositive =
    /\b(not (?:necessarily )?(?:a )?bad|not necessarily think.{0,24}bad|don'?t necessarily think.{0,24}bad|not a terrible|would not be concerned|wouldn't be concerned|don't think you lose|do not think you lose|don't hold any|do not hold any)\b/.test(
      s,
    );

  if (/\bif you(?:'re| are) not buying\b/.test(s) && /\bregret\b/.test(s)) {
    return { stance: "buy", object };
  }
  if (
    /\b(don'?t think|do not think|not really|not the best|isn'?t the best).{0,80}best buy\b/.test(s) &&
    (object || THIS_SET.test(sentence) || Boolean(subjectSet(sentence)))
  ) {
    return { stance: "avoid", object: object ?? subjectSet(sentence) };
  }
  if (
    AVOID_PHRASE.test(s) &&
    (SPEAKER_VOICE.test(s) || /\b(you|your)\b/.test(s)) &&
    (object || THIS_SET.test(sentence) || SEALED_CONTEXT.test(s))
  ) {
    return { stance: "avoid", object };
  }
  if (/\bnot a buy it nows?\b/.test(s)) return null;
  if (/\bbest buy in the\b/.test(s) && skuKindsIn(around).length >= 1) return null;
  if (/\b(has completely flipped|that has flipped|no longer the best buy)\b/.test(`${s} ${next}`.toLowerCase())) {
    return null;
  }
  if (
    /\b(not a buy(?! it now)|it's not a buy|it is not a buy|no reason to be buying|don't really need to be buying|not the best buy|not really the best buy|not the best time to buy|time to not buy)\b/.test(
      s,
    ) &&
    (object || THIS_SET.test(sentence) || SEALED_CONTEXT.test(s))
  ) {
    return { stance: "avoid", object };
  }

  const buy = firstVerb(s, BUY_VERB);
  if (
    buy &&
    !marketAct(s, buy.index, buy.verb) &&
    !pastActBefore(s, buy.index, buy.verb) &&
    !otherAgentBefore(s, buy.index) &&
    !/\b(moving into|move into the|move on)\b/.test(s)
  ) {
    if (counterfactualBuy(s, buy.index)) return null;
    const buyObject = objectAfterVerb(sentence, buy.end) ?? object;
    if (
      !mildPositive &&
      (negatedBefore(s, buy.index) ||
        /\b(don't|do not|never|not) (?:be )?(?:going out and )?buying\b/.test(s)) &&
      (SPEAKER_VOICE.test(s) || /\b(you|your)\b/.test(s)) &&
      (buyObject || THIS_SET.test(sentence))
    ) {
      return { stance: "avoid", object: buyObject };
    }
    if (
      (speakerBuy(s) || (mildPositive && !/\bcautious\b/.test(s) && !/\byou(?:'re| are) buying\b/.test(s))) &&
      (buyObject || THIS_SET.test(sentence) || SEALED_CONTEXT.test(s))
    ) {
      return { stance: "buy", object: buyObject };
    }
  }

  if (
    /\b(i(?:'m| am) not selling|i(?:'m| am) still not selling|don'?t sell (?:it|them|this|these|my)|do not sell (?:it|them|this|these|my)|no intention to sell|never sell|not selling any)\b/.test(
      s,
    ) &&
    !shopFulfillment(around)
  ) {
    return { stance: "hold", object };
  }
  if (
    FAR_HORIZON.test(s) &&
    /\b(i(?:'m| am) holding|hold(?:ing)? (?:it|them|this|these)|long[- ]term hold)\b/.test(s) &&
    !/\brather than a long[- ]term hold\b/.test(s)
  ) {
    return { stance: "hold", object };
  }
  if (/\b(flat down|not (really )?good to keep sealed|will go lower|going lower)\b/.test(s) && object) {
    return { stance: "avoid", object };
  }

  if (
    speakerHold(s) &&
    !owningHold(s) &&
    (object || THIS_SET.test(sentence) || SEALED_CONTEXT.test(s))
  ) {
    return { stance: "hold", object };
  }

  if (/\b(i(?:'m| am) selling|i would sell|time to sell|peak time to sell)\b/.test(s) && object) {
    return { stance: "sell", object };
  }

  const upside = upsideObject(sentence);
  if (upside && !/\bif .{0,48}(?:pumps|goes up)\b/.test(s)) {
    return { stance: "buy", object: upside };
  }
  if (
    /\b(time to (?:buy|pick up)|better idea to pick up|should pick up|fantastic time to buy|safe to move into|great set to pick up|safe buy|good buy|best buy|strong buy|buy the dip)\b/.test(
      s,
    ) &&
    !/\b(not really the best buy|not the best buy)\b/.test(s) &&
    !futureBuyTiming(s) &&
    (object || THIS_SET.test(sentence))
  ) {
    return { stance: "buy", object };
  }
  return null;
}

function speakerBuy(sentence: string) {
  return /\b((?:i|we)(?:'m| am| will| would|'d| have been|'ve been| are|'re)? (?:going to |gonna |probably |definitely |still |also |just |be ){0,3}(?:buy|buying|pick(?:ing)? up|stack(?:ing)?|load(?:ing)? up on|accumulat)|(?:i|we)(?:'ll| will) (?:buy|pick up)|tempted to (?:buy|pick up)|(?:i(?:'m| am)|we(?:'re| are)) targeting|you should (?:be )?buy(?:ing)?|time to (?:buy|pick up)|better idea to pick up|great set to pick up)\b/.test(
    sentence,
  );
}

function speakerHold(sentence: string) {
  if (/\b(hold(?:ing)? (?:up|at|around|close|above|cash|funds)|hold my position|hold a (?:massive )?premium)\b/.test(sentence)) {
    return false;
  }
  if (/\brather than a long[- ]term hold\b/.test(sentence)) return false;
  return /\b(i(?:'m| am| still)? hold(?:ing)?|i still hold|holding what i have|planning to hold|solid hold|good hold|long[- ]term hold|i(?:'m| am) keep(?:ing)? (?:it |them |this )?sealed)\b/.test(
    sentence,
  );
}

function interpretStance(
  sentence: string,
  prev = "",
  next = "",
  asOfMs = 0,
): Stance | null {
  return interpretCall(sentence, prev, next, asOfMs)?.stance ?? null;
}

type SetRef = { key: string; label: string };
type SetHit = SetRef & { index: number; length: number };

function hasWordBoundary(text: string, index: number, length: number) {
  const before = index === 0 || !/[a-z0-9]/.test(text[index - 1] ?? "");
  const after = index + length >= text.length || !/[a-z0-9]/.test(text[index + length] ?? "");
  return before && after;
}

function setHitsInText(text: string): SetHit[] {
  const lower = text.toLowerCase();
  const hits: SetHit[] = [];
  const claimed = new Array<boolean>(lower.length);
  for (const set of SET_MATCHERS) {
    for (const needle of set.needles) {
      let from = 0;
      while (from < lower.length) {
        const index = lower.indexOf(needle, from);
        if (index < 0) break;
        from = index + 1;
        if (!hasWordBoundary(lower, index, needle.length)) continue;
        if (needle === "30th" && /\bmagic\s+$/.test(lower.slice(Math.max(0, index - 8), index))) {
          continue;
        }
        if (
          (needle === "celebrations" || needle === "25th") &&
          /\b30th\s+$/.test(lower.slice(Math.max(0, index - 8), index))
        ) {
          continue;
        }
        if (comparisonSetMention(lower, index)) continue;
        let overlap = false;
        for (let i = index; i < index + needle.length; i++) {
          if (claimed[i]) {
            overlap = true;
            break;
          }
        }
        if (overlap) continue;
        for (let i = index; i < index + needle.length; i++) claimed[i] = true;
        hits.push({ key: set.key, label: set.label, index, length: needle.length });
      }
    }
  }
  return hits.sort((a, b) => a.index - b.index || b.length - a.length);
}

function comparisonSetMention(lower: string, index: number) {
  const before = lower.slice(Math.max(0, index - 24), index);
  return /\b(?:do|does|doing|did|pull(?:s|ed|ing)?|next)\s+(?:a\s+|an\s+)?$/.test(before);
}

function callObject(sentence: string): SetRef | null {
  const lower = sentence.toLowerCase();
  const verb = firstVerb(lower, BUY_VERB) ?? firstVerb(lower, /\b(hold(?:ing)?|sell(?:ing)?|avoid|pass on)\b/g);
  if (verb) {
    const after = objectAfterVerb(sentence, verb.end);
    if (after) return after;
    const beforeHits = setHitsInText(sentence).filter((hit) => hit.index < verb.index);
    if (beforeHits.length === 1) return { key: beforeHits[0].key, label: beforeHits[0].label };
    const pronoun = /^\s*(it|them|this|these|that|those)\b/.test(lower.slice(verb.end));
    if (pronoun && !THIS_SET.test(sentence) && !namedSetIsCallObject(sentence)) {
      const hits = setHitsInText(sentence);
      return hits.length === 1 ? { key: hits[0].key, label: hits[0].label } : null;
    }
  }
  if (setHitsInText(sentence).length && !namedSetIsCallObject(sentence) && !THIS_SET.test(sentence)) {
    const hits = setHitsInText(sentence);
    return hits.length === 1 ? { key: hits[0].key, label: hits[0].label } : null;
  }
  return objectSet(sentence) ?? subjectSet(sentence);
}

function objectSet(sentence: string): SetRef | null {
  const lower = sentence.toLowerCase();
  const hits = setHitsInText(sentence).filter((hit) => {
    const before = lower.slice(Math.max(0, hit.index - 8), hit.index);
    return !/\bthan\s+$/.test(before);
  });
  if (!hits.length) return null;
  const verb = lower.search(
    /\b(buy|buying|bought|sell|selling|hold|holding|pick up|stack|grab|skip|avoid|get some|move into)\b/,
  );
  const chosen = (verb >= 0 ? hits.find((hit) => hit.index >= verb) : undefined) ?? hits[0];
  return { key: chosen.key, label: chosen.label };
}

function lastSetInText(text: string): SetRef | null {
  const lower = text.toLowerCase();
  const hits = setHitsInText(text).filter((hit) => {
    const before = lower.slice(Math.max(0, hit.index - 8), hit.index);
    return !/\bthan\s+(?:a |an |the )?\s*$/.test(before);
  });
  return hits.length ? { key: hits[hits.length - 1].key, label: hits[hits.length - 1].label } : null;
}

type TopicMoment = {
  startSeconds: number;
  named: SetRef | null;
  topic?: SetRef;
};

function topicTimeline(cues: CaptionCue[]): TopicMoment[] {
  let active: (SetRef & { until: number }) | undefined;
  const recent: { at: number; key: string }[] = [];
  const moments: TopicMoment[] = [];
  for (const cue of cues) {
    const startSeconds = cueStartSeconds(cue);
    const named = lastSetInText(cue.text);
    if (named) {
      recent.push({ at: startSeconds, key: named.key });
      const window = recent.filter((item) => startSeconds - item.at < 25);
      recent.length = 0;
      recent.push(...window);
      const listing = new Set(window.map((item) => item.key)).size >= 3;
      if (listing) {
        active = undefined;
      } else {
        active = { ...named, until: startSeconds + TOPIC_TTL_SECONDS };
      }
    } else if (active) {
      const spoken = cue.text;
      if (TOPIC_SHIFT.test(spoken) && !THIS_SET.test(spoken)) {
        active = undefined;
      } else if (startSeconds > active.until) {
        active = undefined;
      } else if (THIS_SET.test(spoken)) {
        active.until = startSeconds + TOPIC_TTL_SECONDS;
      }
    }
    moments.push({
      startSeconds,
      named,
      topic: named ?? (active ? { key: active.key, label: active.label } : undefined),
    });
  }
  return moments;
}

function topicAtTime(moments: TopicMoment[], seconds: number): SetRef | undefined {
  let topic: SetRef | undefined;
  for (const moment of moments) {
    if (moment.startSeconds > seconds) break;
    topic = moment.topic;
  }
  return topic;
}

type TalkUnit = {
  text: string;
  startSeconds?: number;
  complete?: boolean;
  named?: SetRef | null;
  topic?: SetRef;
};

function attachTopics(units: TalkUnit[], cues?: CaptionCue[]): TalkUnit[] {
  const moments = cues?.length ? topicTimeline(cues) : undefined;
  let active: (SetRef & { until: number }) | undefined;
  let sentenceIndex = 0;
  return units.map((unit) => {
    const named = lastSetInText(unit.text);
    let topic: SetRef | undefined;
    if (moments && unit.startSeconds != null) {
      topic = named ?? topicAtTime(moments, unit.startSeconds);
    } else {
      const t = sentenceIndex;
      sentenceIndex += 1;
      if (named) {
        active = { ...named, until: t + 6 };
        topic = named;
      } else if (active) {
        if (TOPIC_SHIFT.test(unit.text) && !THIS_SET.test(unit.text)) {
          active = undefined;
        } else if (t > active.until) {
          active = undefined;
        } else if (THIS_SET.test(unit.text)) {
          active.until = t + 6;
          topic = active;
        } else {
          topic = active;
        }
      }
    }
    return { ...unit, named, topic: named ?? topic };
  });
}

function talkSeconds(units: TalkUnit[], index: number) {
  const start = units[index]?.startSeconds;
  const next = units[index + 1]?.startSeconds;
  if (start == null) return 1;
  if (next == null) return 8;
  return Math.max(1, Math.min(120, next - start));
}

function aboutThisSet(sentence: string, topic: SetRef, prev = "") {
  const hits = setHitsInText(sentence);
  if (hits.length) return hits.some((hit) => hit.key === topic.key);
  if (THIS_SET.test(sentence)) return true;
  const prevHits = setHitsInText(prev);
  return (
    prevHits.some((hit) => hit.key === topic.key) &&
    /\b(it|this|that|these|those)\b/.test(sentence.toLowerCase())
  );
}

function uniqueSetsInText(text: string) {
  return [...new Set(setHitsInText(text).map((hit) => hit.key))];
}

function listedSetCall(sentence: string) {
  const keys = uniqueSetsInText(sentence);
  if (keys.length < 2) return false;
  const lower = sentence.toLowerCase();
  if (/\b(over|than|rather than|instead of)\b/.test(lower)) return false;
  const butAt = lower.search(/\bbut\b(?! not limited)/);
  if (butAt >= 0) {
    const hits = setHitsInText(sentence);
    const beforeBut = hits.filter((hit) => hit.index < butAt);
    const afterBut = hits.filter((hit) => hit.index > butAt);
    if (beforeBut.length === 1 && afterBut.length >= 1) return false;
  }
  return true;
}

function mentionsFromTopics(units: TalkUnit[], asOfMs: number): Mention[] {
  const map = new Map<string, { label: string; mentions: number; talkSeconds: number; score: number }>();
  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    if (!unit.topic) continue;
    const current = map.get(unit.topic.key) ?? {
      label: unit.topic.label,
      mentions: 0,
      talkSeconds: 0,
      score: 0,
    };
    current.mentions += 1;
    current.talkSeconds += talkSeconds(units, i);
    const prev = units[i - 1]?.text ?? "";
    const next = units[i + 1]?.text ?? "";
    const lower = unit.text.toLowerCase();
    if (
      !OFF_TOPIC.test(lower) &&
      !skuRelativeTalk(prev, unit.text, next) &&
      !stalePastCall(unit.text, prev, next, asOfMs) &&
      !singlesOnly(unit.text, `${prev} ${next}`) &&
      !shopInventory(unit.text, `${prev} ${next}`) &&
      !skuOnlyCall(unit.text) &&
      !ripPackTalk(unit.text)
    ) {
      if (currentOutlookTalk(unit.text, asOfMs, prev, next) && aboutThisSet(unit.text, unit.topic, prev)) {
        const phrase = phraseScore(unit.text.toLowerCase(), asOfMs, prev, next).score;
        current.score += phrase;
        const read = interpretCall(unit.text, `${prev} ${unit.text}`, next, asOfMs);
        const namedHere = setHitsInText(unit.text).some((hit) => hit.key === unit.topic?.key);
        const callObject =
          read?.object ??
          (THIS_SET.test(unit.text) || namedHere ? unit.topic : undefined);
        let callScore = 0;
        if (read && callObject?.key === unit.topic.key) {
          callScore = read.stance === "buy" || read.stance === "hold" ? 1.8 : -1.8;
          current.score += callScore;
        }
      }
    }
    map.set(unit.topic.key, current);
  }
  return [...map.entries()]
    .filter(([, value]) => value.mentions > 0)
    .map(([key, value]) => ({
      key,
      label: value.label,
      mentions: value.mentions,
      talkSeconds: Number(value.talkSeconds.toFixed(1)),
      sentiment: Number(clamp(value.score / 4.2).toFixed(3)),
    }))
    .sort((a, b) => b.talkSeconds - a.talkSeconds || b.mentions - a.mentions);
}

function isPredictionTalk(text: string, asOfMs: number) {
  const s = text.toLowerCase();
  if (OPERATOR_TALK.test(s) || isQuestion(text)) return false;
  if (currentOutlookTalk(text, asOfMs) && phraseScore(s, asOfMs).hits > 0) return true;
  if (interpretStance(text, "", "", asOfMs)) return true;
  return Boolean(lastSetInText(text)) && TAKE_NEAR.test(s);
}

function commitOnTake(text: string) {
  const s = text.toLowerCase();
  let n = (s.match(new RegExp(PREDICTION_COMMIT.source, "gi")) ?? []).length;
  for (const word of ["definitely", "absolutely", "always", "never"]) {
    let from = 0;
    while (from < s.length) {
      const idx = s.indexOf(word, from);
      if (idx < 0) break;
      from = idx + word.length;
      const before = idx === 0 || !/[a-z0-9]/.test(s[idx - 1] ?? "");
      const after = idx + word.length >= s.length || !/[a-z0-9]/.test(s[idx + word.length] ?? "");
      if (!before || !after) continue;
      const window = s.slice(Math.max(0, idx - 36), idx + word.length + 40);
      if (TAKE_NEAR.test(window)) n += 1;
    }
  }
  return n;
}

function predictionFirmness(text: string, asOfMs: number): number | null {
  if (!isPredictionTalk(text, asOfMs)) return null;
  const s = text.toLowerCase();
  const commit = commitOnTake(s);
  const hedge = (s.match(new RegExp(PREDICTION_HEDGE.source, "gi")) ?? []).length;
  const hypo = PREDICTION_HYPOTHETICAL.test(s);
  let value = 0.42 + commit * 0.16 - hedge * 0.18;
  if (hypo) value -= 0.22;
  return clamp(value, 0.08, 1);
}

function predictionConviction(units: TalkUnit[], sets: Mention[], asOfMs: number) {
  const samples: number[] = [];
  for (const unit of units) {
    if (!unit.topic && !lastSetInText(unit.text)) continue;
    const firm = predictionFirmness(unit.text, asOfMs);
    if (firm == null) continue;
    samples.push(firm);
  }
  const linguistic = samples.length
    ? samples.reduce((sum, value) => sum + value, 0) / samples.length
    : 0;
  const talk = sets.reduce((sum, set) => sum + (set.talkSeconds ?? 1), 0) || 1;
  const clarity =
    sets.reduce((sum, set) => sum + Math.abs(set.sentiment ?? 0) * (set.talkSeconds ?? 1), 0) / talk;
  return clamp(linguistic * 0.7 + clarity * 0.3, 0, 1);
}

function singlesOnly(sentence: string, neighbors = "") {
  const s = sentence.toLowerCase();
  if (/\bsingles?\b/.test(s)) return true;
  if (/\b(greninja|charizard|pikachu|umbreon|mewtwo|gengar) ex\b/.test(s) && !SEALED_CONTEXT.test(s)) {
    return true;
  }
  if (/\b(promos?|stamped promo)\b/.test(s) && !/\b(etb|booster box|elite trainer)\b/.test(s)) return true;
  if (SEALED_CONTEXT.test(s)) return false;
  if (SINGLES_TALK.test(s)) return true;
  const around = neighbors.toLowerCase();
  if (
    (SINGLES_TALK.test(around) || /\b(greninja|charizard|pikachu|umbreon) ex\b/.test(around)) &&
    !SEALED_CONTEXT.test(s)
  ) {
    return true;
  }
  return false;
}

function namedSetIsCallObject(sentence: string) {
  const hits = setHitsInText(sentence);
  if (!hits.length) return false;
  const verb = sentence.toLowerCase().search(
    /\b(buy|buying|hold|holding|sell|selling|pick up|picking up|avoid|pass on|keep sealed)\b/,
  );
  if (verb < 0) return true;
  return hits.some((hit) => Math.abs(hit.index - verb) < 52);
}

function shopInventory(sentence: string, neighbors = "") {
  const around = `${neighbors} ${sentence}`.toLowerCase();
  return SHOP_SOURCING.test(around);
}

function neighborPassage(units: TalkUnit[], index: number) {
  const origin = units[index]?.startSeconds;
  const parts: string[] = [];
  for (let j = Math.max(0, index - 10); j <= Math.min(units.length - 1, index + 10); j++) {
    const at = units[j]?.startSeconds;
    if (origin != null && at != null && Math.abs(at - origin) > 120 && Math.abs(j - index) > 2) {
      continue;
    }
    parts.push(units[j].text);
  }
  return parts.join(" ");
}

function actedOut(text: string) {
  const marks = text.toLowerCase().match(/\b(i say|they('re| are) like|they say|he('s| is) like|she('s| is) like)\b/g);
  return (marks?.length ?? 0) >= 2;
}

function contradictsVideoTake(stance: Stance, sentiment: number) {
  const up = stance === "buy" || stance === "hold";
  const down = stance === "avoid" || stance === "sell";
  if (sentiment >= 0.28 && down) return true;
  if (sentiment <= -0.28 && up) return true;
  return false;
}

function extractCalls(
  units: TalkUnit[],
  asOfMs: number,
  sets: Mention[],
  cues?: CaptionCue[],
): Call[] {
  const take = new Map(sets.map((set) => [set.label, set.sentiment ?? 0]));
  const found: Call[] = [];
  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    const sentence = cleanQuote(unit.text);
    if (sentence.length < 24) continue;
    if (unit.complete === false && !/[.!?]$/.test(sentence)) continue;
    if (!/^["'“]?[A-Z]/.test(sentence)) continue;
    const passage = neighborPassage(units, i);
    const prev = units[i - 1]?.text ?? "";
    const next = units[i + 1]?.text ?? "";
    const neighbors = `${prev} ${next}`;
    if (skuRelativeTalk(prev, sentence, next)) continue;
    if (OFF_TOPIC.test(sentence.toLowerCase())) continue;
    if (singlesOnly(sentence, neighbors) || shopInventory(sentence, neighbors)) continue;
    if (skuOnlyCall(sentence) || ripPackTalk(sentence)) continue;
    if (listedSetCall(sentence)) continue;
    if (actedOut(passage)) continue;
    const nextWindow = units
      .slice(i + 1, i + 7)
      .map((item) => item.text)
      .join(" ");
    const read = interpretCall(sentence, `${prev} ${sentence} ${passage}`, nextWindow || next, asOfMs);
    if (!read) continue;
    const stance = read.stance;
    const namedHere = setHitsInText(sentence).length > 0;
    const thisSet = THIS_SET.test(sentence);
    const object =
      read.object ??
      (thisSet ? unit.topic : undefined) ??
      (namedHere && (namedSetIsCallObject(sentence) || setHitsInText(sentence).length === 1)
        ? unit.named
        : undefined);
    if (!object) continue;
    if (!namedHere && !read.object && !thisSet) continue;
    if (namedHere && !read.object && !thisSet && !namedSetIsCallObject(sentence)) {
      const hits = setHitsInText(sentence);
      if (hits.length !== 1) continue;
    }
    const subject = object.label;
    if (
      /\b(not talking about|we're not going to talk about)\b/.test(passage.toLowerCase()) &&
      passage.toLowerCase().includes(subject.toLowerCase())
    ) {
      continue;
    }
    if (contradictsVideoTake(stance, take.get(subject) ?? 0)) continue;
    const startSeconds = unit.startSeconds ?? quoteStartSeconds(cues, sentence);
    const firm = predictionFirmness(sentence, asOfMs) ?? 0.35;
    const score = (stance === "buy" || stance === "hold" ? 1 : -1) * firm;
    found.push({
      stance,
      subject,
      quote: sentence,
      score,
      ...(startSeconds != null ? { startSeconds } : {}),
    });
  }
  const bySet = new Map<string, Call[]>();
  for (const call of found.sort((a, b) => Math.abs(b.score) - Math.abs(a.score))) {
    const list = bySet.get(call.subject) ?? [];
    if (list.length >= 2) continue;
    list.push(call);
    bySet.set(call.subject, list);
  }
  return [...bySet.values()]
    .flat()
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score))
    .slice(0, 10);
}

export function analyzeText(input: {
  id: string;
  creatorSlug: string;
  title: string;
  publishedAt: string;
  url: string;
  source: AnalyzedVideo["source"];
  text: string;
  cues?: CaptionCue[];
}): AnalyzedVideo {
  const blob = `${input.title}. ${input.text}`.toLowerCase();
  const kind = classifyKind(input.title);
  const asOfMs = videoAsOfMs(input.publishedAt);
  const outlook = scoreOutlook(input.text, asOfMs);
  const products = countTerms(blob, PRODUCTS);
  const units = input.cues?.length
    ? sentencesFromCues(input.cues)
    : sentences(input.text).map((text) => ({ text, complete: true as const }));
  const tagged = attachTopics(units, input.cues);
  const sets = mentionsFromTopics(tagged, asOfMs);
  const eras = rollupEras(sets, countTerms(input.text.toLowerCase(), ERA_TERMS));
  const sealedHits = products.reduce((sum, item) => sum + item.mentions, 0);
  const words = Math.max(1, blob.split(/\s+/).length);
  const sealedShare = clamp(sealedHits / Math.max(18, words / 40), 0, 1);
  const sentiment = kind === "rip" || kind === "short" ? 0 : outlook.sentiment;
  const calls = kind === "rip" ? [] : extractCalls(tagged, asOfMs, sets, input.cues);
  const conviction =
    kind === "rip" || kind === "short" ? 0 : predictionConviction(tagged, sets, asOfMs);
  const excerpt =
    sentences(input.text).find((sentence) => SEALED_CONTEXT.test(sentence.toLowerCase())) ??
    sentences(input.text)[0] ??
    input.title;

  return {
    id: input.id,
    creatorSlug: input.creatorSlug,
    title: input.title,
    publishedAt: input.publishedAt,
    url: input.url,
    source: input.source,
    kind,
    weight: kindWeight(kind),
    sentiment: Number(sentiment.toFixed(3)),
    sealedShare: Number(sealedShare.toFixed(3)),
    conviction: Number(conviction.toFixed(3)),
    products: products.slice(0, 6),
    sets,
    eras: eras.slice(0, 8),
    calls,
    excerpt: cleanQuote(excerpt),
  };
}
