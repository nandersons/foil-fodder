import type { Creator } from "./types";

export const CREATORS: Creator[] = [
  {
    slug: "nostalgia-nomics",
    name: "Nostalgia Nomics",
    handle: "NostalgiaNomics",
    channelId: "UCkM148HlzrBtGgSABTfFsOA",
    blurb: "Talks about Pokémon prices almost every day, plus live pack openings.",
    style: "Talks prices often",
  },
  {
    slug: "poke-profit",
    name: "Poke Profit",
    handle: "PokeProfit",
    channelId: "UCjwPb2h4UutMTtzlGw9xjrw",
    blurb: "Looks at numbers on unopened boxes and Elite Trainer Boxes.",
    style: "Numbers first",
  },
  {
    slug: "pokene",
    name: "PokeNE",
    handle: "PokeNE_Pokemon",
    channelId: "UCmsaaIoiGBvvt22HELiqlfA",
    blurb: "Shop owner talking about the Pokémon card business, reprints, and supply.",
    style: "Runs a shop",
  },
  {
    slug: "ketchumallcollectibles",
    name: "KetchumAllCollectibles",
    handle: "KetchumAllCollectibles",
    channelId: "UCTh0JWgdCTh0RHV9DaDpEFQ",
    blurb: "Long-term unopened cases, restocks, and weekly Q&A.",
    style: "Warehouse talk",
  },
  {
    slug: "anontcg",
    name: "AnonTCG",
    handle: "AnonTCG",
    channelId: "UCWnz7eSpCq9V-_IuxDGQy-A",
    blurb: "Weekly restock updates from the wholesale side.",
    style: "Wholesale restocks",
  },
  {
    slug: "alpha-investments",
    name: "Alpha Investments",
    handle: "AlphaInvestments69",
    channelId: "UCTp-iVOtTrKau0skmfZlo5Q",
    blurb: "Rudy on Pokémon, Magic, and whether the boom is over.",
    style: "Big-picture cardboard",
  },
  {
    slug: "tcg-quant",
    name: "TCG Quant",
    handle: "TCGQuant",
    channelId: "UCV-X49Gt5hg3_E9I6lQL97A",
    blurb: "Set-by-set breakdowns of booster boxes.",
    style: "Set-by-set research",
  },
  {
    slug: "twicebakedjake",
    name: "TwicebakedJake",
    handle: "TwicebakedJake",
    channelId: "UC8FyZ-7SuPVVaoxpFOE5pvA",
    blurb: "Weekly market videos on sealed product, chase cards, and what is moving.",
    style: "Weekly market talk",
  },
  {
    slug: "steelcitystacks",
    name: "SteelCityStacks",
    handle: "SteelCityStacks",
    channelId: "UC3kHtctsiMxWKtnVJz9J4gQ",
    blurb: "Daily sealed-market videos on sets, reprints, and when to buy.",
    style: "Daily sealed recaps",
  },
  {
    slug: "pokepond",
    name: "PokePond",
    handle: "PokePond",
    channelId: "UCAVM_fAkhu5xxsfygpiMI9A",
    blurb: "Saturday sealed price tracking across modern sets.",
    style: "Sealed price tracking",
  },
  {
    slug: "pokeeyedoc",
    name: "Anthony Mitchell",
    handle: "pokeeyedoc",
    channelId: "UCVDByEy_qewXBuovNlMKJOQ",
    blurb: "Modern sealed buys, holds, and skips, including ETBs and booster boxes.",
    style: "Modern sealed takes",
  },
  {
    slug: "tactical-trading",
    name: "TacticalTrading",
    handle: "TacticalTradingUS",
    channelId: "UCM70dfeau6f13i1dTv2Lr1w",
    blurb: "Wholesale-side talk on sealed Pokémon, Chinese product, and the business of the hobby.",
    style: "Wholesale and sealed",
  },
  {
    slug: "retro-specs",
    name: "Retro Specs",
    handle: "_retrospecs",
    channelId: "UCqDN388LLNNG1Y8aQJpwMmQ",
    blurb: "Market videos on sealed Pokémon, wholesale, and whether a boom is coming back.",
    style: "Market and wholesale",
  },
];

export function creatorBySlug(slug: string) {
  return CREATORS.find((creator) => creator.slug === slug);
}

export function creatorByChannelId(channelId: string) {
  return CREATORS.find((creator) => creator.channelId === channelId);
}
