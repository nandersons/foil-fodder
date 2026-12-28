export type EraKey =
  | "mega"
  | "sv"
  | "swsh"
  | "sm"
  | "xy"
  | "bw"
  | "vintage"
  | "special";

export type EraInfo = {
  key: EraKey;
  label: string;
  aliases: string[];
};

export type SetInfo = {
  key: string;
  label: string;
  era: EraKey;
  aliases: string[];
};

export const ERAS: EraInfo[] = [
  {
    key: "mega",
    label: "Mega Evolution",
    aliases: ["mega evolution", "mega evolutions era", "mega era", "mega block"],
  },
  {
    key: "sv",
    label: "Scarlet & Violet",
    aliases: ["scarlet and violet", "scarlet violet", "sv era", "sv block"],
  },
  {
    key: "swsh",
    label: "Sword & Shield",
    aliases: ["sword and shield", "sword & shield", "swsh", "swsh era", "swsh block"],
  },
  {
    key: "sm",
    label: "Sun & Moon",
    aliases: ["sun and moon", "sun & moon", "sm era", "sm block"],
  },
  {
    key: "xy",
    label: "XY",
    aliases: ["xy era", "xy block", "xy series"],
  },
  {
    key: "bw",
    label: "Black & White",
    aliases: ["black and white", "black & white", "bw era", "bw block"],
  },
  {
    key: "vintage",
    label: "Vintage",
    aliases: ["vintage", "wotc", "base set era"],
  },
  {
    key: "special",
    label: "Special sets",
    aliases: ["special set", "anniversary set"],
  },
];

export const SET_CATALOG: SetInfo[] = [
  { key: "mega-evolutions", label: "Mega Evolutions", era: "mega", aliases: ["mega evolutions", "mega evolution base", "mega base"] },
  { key: "phantasmal-flames", label: "Phantasmal Flames", era: "mega", aliases: ["phantasmal flames", "fantasma flames", "fantasmo"] },
  { key: "ascended-heroes", label: "Ascended Heroes", era: "mega", aliases: ["ascended heroes", "ascendant heroes", "ascended", "ascendant"] },

  { key: "prismatic-evolutions", label: "Prismatic Evolutions", era: "sv", aliases: ["prismatic evolutions", "prismatic", "prizm", "prismastic", "pris"] },
  { key: "destined-rivals", label: "Destined Rivals", era: "sv", aliases: ["destined rivals", "destiny rivals", "destin rivals", "destined", "destin", "dustin", "destiny"] },
  { key: "journey-together", label: "Journey Together", era: "sv", aliases: ["journey together", "journey togethers"] },
  { key: "surging-sparks", label: "Surging Sparks", era: "sv", aliases: ["surging sparks", "searching sparks", "surging"] },
  { key: "stellar-crown", label: "Stellar Crown", era: "sv", aliases: ["stellar crown"] },
  { key: "shrouded-fable", label: "Shrouded Fable", era: "sv", aliases: ["shrouded fable"] },
  { key: "twilight-masquerade", label: "Twilight Masquerade", era: "sv", aliases: ["twilight masquerade"] },
  { key: "temporal-forces", label: "Temporal Forces", era: "sv", aliases: ["temporal forces"] },
  { key: "paldean-fates", label: "Paldean Fates", era: "sv", aliases: ["paldean fates"] },
  { key: "151", label: "151", era: "sv", aliases: ["scarlet violet 151", "pokemon 151", " 151 "] },
  { key: "obsidian-flames", label: "Obsidian Flames", era: "sv", aliases: ["obsidian flames"] },
  { key: "paldea-evolved", label: "Paldea Evolved", era: "sv", aliases: ["paldea evolved"] },
  { key: "paradox-rift", label: "Paradox Rift", era: "sv", aliases: ["paradox rift"] },
  { key: "white-flare", label: "White Flare", era: "sv", aliases: ["white flare"] },
  { key: "black-bolt", label: "Black Bolt", era: "sv", aliases: ["black bolt"] },
  { key: "30th", label: "30th Celebration", era: "sv", aliases: ["30th celebration", "30th anniversary", "pokemon 30th", "30th"] },

  { key: "crown-zenith", label: "Crown Zenith", era: "swsh", aliases: ["crown zenith"] },
  { key: "silver-tempest", label: "Silver Tempest", era: "swsh", aliases: ["silver tempest"] },
  { key: "lost-origin", label: "Lost Origin", era: "swsh", aliases: ["lost origin"] },
  { key: "astral-radiance", label: "Astral Radiance", era: "swsh", aliases: ["astral radiance"] },
  { key: "brilliant-stars", label: "Brilliant Stars", era: "swsh", aliases: ["brilliant stars"] },
  { key: "fusion-strike", label: "Fusion Strike", era: "swsh", aliases: ["fusion strike"] },
  { key: "evolving-skies", label: "Evolving Skies", era: "swsh", aliases: ["evolving skies", "valving skies"] },
  { key: "chilling-reign", label: "Chilling Reign", era: "swsh", aliases: ["chilling reign"] },
  { key: "battle-styles", label: "Battle Styles", era: "swsh", aliases: ["battle styles"] },
  { key: "shining-fates", label: "Shining Fates", era: "swsh", aliases: ["shining fates"] },
  { key: "vivid-voltage", label: "Vivid Voltage", era: "swsh", aliases: ["vivid voltage"] },
  { key: "darkness-ablaze", label: "Darkness Ablaze", era: "swsh", aliases: ["darkness ablaze"] },
  { key: "rebel-clash", label: "Rebel Clash", era: "swsh", aliases: ["rebel clash"] },
  { key: "champions-path", label: "Champion's Path", era: "swsh", aliases: ["champion's path", "champions path"] },
  { key: "celebrations", label: "Celebrations", era: "swsh", aliases: ["celebrations", "25th"] },

  { key: "cosmic-eclipse", label: "Cosmic Eclipse", era: "sm", aliases: ["cosmic eclipse"] },
  { key: "unified-minds", label: "Unified Minds", era: "sm", aliases: ["unified minds"] },
  { key: "unbroken-bonds", label: "Unbroken Bonds", era: "sm", aliases: ["unbroken bonds"] },
  { key: "team-up", label: "Team Up", era: "sm", aliases: ["team up"] },
  { key: "hidden-fates", label: "Hidden Fates", era: "sm", aliases: ["hidden fates"] },

  { key: "evolutions", label: "Evolutions", era: "xy", aliases: ["xy evolutions"] },

  { key: "base-set", label: "Base Set", era: "vintage", aliases: ["base set", "shadowless", "1st edition"] },
];

const SET_BY_KEY = new Map(SET_CATALOG.map((set) => [set.key, set]));
const ERA_BY_KEY = new Map(ERAS.map((era) => [era.key, era]));

export function setByKey(key: string) {
  return SET_BY_KEY.get(key);
}

export function eraByKey(key: string) {
  return ERA_BY_KEY.get(key as EraKey);
}

export function eraLabelForSet(key: string) {
  const set = SET_BY_KEY.get(key);
  if (!set) return undefined;
  return ERA_BY_KEY.get(set.era)?.label;
}

export function matchSetLabel(text: string) {
  const lower = text.toLowerCase();
  return SET_CATALOG.find(
    (set) =>
      lower.includes(set.label.toLowerCase()) ||
      set.aliases.some((alias) => lower.includes(alias.trim().toLowerCase())),
  );
}
