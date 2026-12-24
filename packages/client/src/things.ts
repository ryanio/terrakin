/**
 * Plain words for the world's HUD: things you grow and make (RFC 0005), your coins, and the
 * server's refusals. Pure, so tests pin them. The names come from the sim's catalog; nothing here
 * decides a rule.
 */
import type { WorldEvent } from "@terrakin/protocol";
import {
  blockName,
  blockNeeds,
  CARD_RECIPES,
  CATALOG,
  CROP_INFO,
  type CraftKind,
  type Crop,
  DAY_MS,
  FAMILIES,
  type Family,
  FINISHES,
  FISHING_ROD,
  type Finish,
  FURNITURE_RECIPES,
  type FurnitureKind,
  familyPath,
  type Glaze,
  type GoodKind,
  GROUND_INFO,
  type Grade,
  type GroundKind,
  gradedName,
  HOLIDAY_INFO,
  type Holiday,
  ITEM_INFO,
  type ItemKind,
  isFindKind,
  isFurnitureKind,
  isHeldBlock,
  isMaterialKind,
  isSweetKind,
  MATERIAL_RECIPES,
  type MaterialKind,
  MONTH_NAMES,
  OTHERS_PLOT_GATHER,
  PANTRY_STAPLES,
  type PastPlain,
  POND,
  POTTERY,
  potName,
  RECIPES,
  RED_ENVELOPE,
  type RecipeName,
  recipeOf,
  relativeDayWords,
  SEED_KINDS,
  type Station,
  SWEET_RECIPES,
  type SweetKind,
  WEEKDAY_NAMES,
} from "@terrakin/sim";
import { SHORT_DATE } from "@terrakin/ui/format";
import { formatCount, fullDate, listOf } from "workers-start/format";
import { coins } from "./purse";

/**
 * Where clay comes from (RFC 0047), and how to get water when there's none near: said wherever
 * clay is, so a world with no pond still says what to do. Every dug pond has clay beside it each
 * day (the sim's springs).
 */
export const CLAY_WHERE = `Clay lies beside water, and every pond has some beside it each day. No water near you? Dig a pond from Build, on the Blocks tab, for ${POND.stone} stone a tile.`;

/**
 * The same, for a kiln with a pond or the sea near it: where to look, and no pond to dig. Without
 * water near, `CLAY_WHERE`.
 */
export const clayWhere = (waterNear: boolean): string =>
  waterNear
    ? "Clay lies beside water: look round the pond near your kiln each day, where some always comes up, and gather it."
    : CLAY_WHERE;

/** What a kiln takes to place, from the sim's `blockNeeds`: "2 stone". */
export const kilnCost = (): string =>
  blockNeeds("kiln")
    .map(([kind, n]) => thingCount(kind, n))
    .join(" and ");

/** The pots a kiln fires, smallest first (RFC 0047). */
const POTS = ["bowl", "vase", "teapot"] as const;

/** What a pot takes besides its clay, from the sim's recipe: ["1 wood"] for a teapot. */
function potExtras(pot: (typeof POTS)[number]): string[] {
  return Object.entries(RECIPES[pot].needs)
    .filter(([kind]) => kind !== "clay")
    .map(([kind, n]) => thingCount(kind as ItemKind, n ?? 0));
}

const potClay = (pot: (typeof POTS)[number]): number => RECIPES[pot].needs.clay ?? 0;

/** What each pot takes, from the sim's recipes: "a bowl takes 2 clay, a vase 3, and a teapot 4 clay and 1 wood". */
function potCostsLine(): string {
  return listOf(
    POTS.map((pot, i) => {
      const extras = potExtras(pot);
      const clay = i === 0 || extras.length > 0 ? thingCount("clay", potClay(pot)) : potClay(pot);
      return [`${aThing(pot)} ${i === 0 ? "takes " : ""}${clay}`, ...extras].join(" and ");
    }),
    { oxfordComma: true },
  );
}

/**
 * How to fire a pot, step by step, with what the kiln and each pot take from the sim: the Pottery
 * hint on your things, so clay you picked up says what it's for.
 */
export function firePotSteps(): string {
  const costs = potCostsLine();
  return `To fire a pot, put up a kiln on your plot from Build, on the Blocks tab, for ${kilnCost()}. Tap the kiln, pick a glaze, and tap Fire beside a pot: ${costs}. Take it out the next day. You can pick up ${POTTERY.clayPerDay} clay a day. Set a pot down at home from Build, on the Furniture tab.`;
}

/**
 * What the clay you hold now makes, said after you pick some up: the biggest pot it covers, and
 * where to fire it. `count` is the clay held after, from the `inventory` event.
 */
function clayHeldLine(count: number): string {
  const held = `You have ${thingCount("clay", count)} now`;
  const kiln = "Fire it in a kiln, from Build on the Blocks tab.";
  const fits = POTS.filter((pot) => potClay(pot) <= count).at(-1);
  if (!fits) return `${held}, and a bowl takes ${potClay("bowl")}. ${kiln}`;
  const extras = potExtras(fits);
  return `${held}, enough for ${aThing(fits)}${extras.length > 0 ? ` with ${listOf(extras, { oxfordComma: true })}` : ""}. ${kiln}`;
}

/**
 * The server's "you're not there" sentence (a shop's or a hall's `you.away`) for a person: its
 * route, written as `move` calls for an agent, becomes a walk in the world to do `what` ("to buy
 * or sell"). A sentence saying no walk gets there is already plain words and stays.
 */
export function walkInWorld(away: string, what: string): string {
  return away.replace(/Walk (?:there|closer first): [^.]*\./, `Walk there in the world ${what}.`);
}

/**
 * Where wood and stone come from, in a person's words. The sim's own hint names the `gather` call,
 * which is for agents; a person taps what lies on the map or presses Gather all.
 */
export const GATHER_WHERE =
  "Wood is fallen branches and stone is loose stones, lying on the ground: branches most of all in the woods, stones on rocky ground. Tap one to pick it up, or tap Gather all when you stand beside some.";

/**
 * Where wood and stone come from, short enough for the line under the build bar: said only when
 * what you're short of is one of them, else nothing.
 */
export function gatherHint(kinds: readonly string[]): string {
  const wood = kinds.includes("wood");
  const stone = kinds.includes("stone");
  if (wood && stone) return " Pick up fallen branches for wood and loose stones for stone.";
  if (wood) return " Pick up fallen branches on the ground for wood.";
  if (stone) return " Pick up loose stones on the ground for stone.";
  return "";
}

/**
 * Where what a recipe still needs comes from, one sentence a kind of source, for the line under a
 * kitchen's or workbench's recipes: wood and stone lie on the ground, the pantry brings sugar and
 * jars, crops grow in a planter, fish bite beside water. Nothing for what you hold enough of.
 */
export function whereFromLine(kinds: readonly ItemKind[]): string {
  const roles = new Set(kinds.map((k) => CATALOG[k]?.role));
  const parts: string[] = [];
  const gather = gatherHint(kinds).trim();
  if (gather) parts.push(gather);
  if (kinds.some((k) => (PANTRY_STAPLES as readonly string[]).includes(k)))
    parts.push(
      "Sugar and jars come from your pantry each day you tap Home, and the town shop sells them.",
    );
  if (roles.has("produce")) parts.push("Fruit, herbs, and flowers grow from seeds in a planter.");
  if (roles.has("fish")) parts.push("Fish bite beside a pond or the sea, with a fishing rod.");
  return parts.join(" ");
}

/** Where the town shop is, for a line that sends you there: the world has no button for it. */
export const SHOP_WHERE =
  "Buy one at the town shop: its counter is on the town square, beside the Town Hall.";

/** "3 wood": what a fishing rod takes at a workbench, from the catalog. */
const rodNeeds = () =>
  Object.entries(CATALOG[FISHING_ROD].recipe?.needs ?? {})
    .map(([kind, n]) => thingCount(kind as ItemKind, n))
    .join(" and ");

/**
 * What to say when you'd cast with no rod: how to make one, where a workbench comes from when you
 * have none, and where the wood lies. `nearest` is the way to the nearest branch you may pick up
 * ("6 tiles northeast"), when the map shows one.
 */
export function noRodLine(o: { nearest?: string | undefined; workbench?: boolean } = {}): string {
  const bench =
    o.workbench === false ? " Put one on your plot first: tap Build, then pick the workbench." : "";
  const wood = o.nearest
    ? `Wood is fallen branches on the ground: the nearest is ${o.nearest}. Tap it to pick it up.`
    : "Wood is fallen branches on the ground, most of all in the woods. Tap one to pick it up.";
  return `Fishing takes a fishing rod. Make one at a workbench from ${rodNeeds()}.${bench} ${wood}`;
}

/** Blocks everyone knows on sight, which a tap names for nobody: walls, windows, hedges, doors. */
const PLAIN_BLOCKS: readonly string[] = ["wood", "stone", "glass", "leaf", "door"];

/** What a station or a dug block is for, said after its name. */
const BLOCK_USES: Readonly<Record<string, string>> = {
  planter: "seeds grow in it",
  kitchen: "jam, tea, and dishes are made at it",
  workbench: "furniture, bouquets, and tools like a fishing rod are made at it",
  kiln: "pots are fired in it",
  pedestal: "it shows off something its owner made",
  pond: "fish bite beside it",
  stairs: "they go up to the floor above",
};

/** The plain walls, windows, hedges, and doors by what a line between tiles holds. */
const WALL_WORDS: Readonly<Record<string, string>> = {
  wood: "a wood wall",
  stone: "a stone wall",
  glass: "a window",
  leaf: "a hedge",
  door: "a door",
};

/** A wall on a line, a block, or a path in words, with its article: "a stone wall", "a table". */
function builtWord(block: string): string {
  const wall = WALL_WORDS[block];
  if (wall) return wall;
  if (isMaterialKind(block)) return `a wall of ${blockName(block)}`;
  const name = blockName(block);
  return `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
}

/**
 * What a build tap found where it landed (decision 0429): a pick tapped on something already
 * there, which it leaves alone, or Remove tapped where there is nothing it takes up.
 */
export function builtHereLine(o: {
  block?: string | undefined;
  ground?: string | undefined;
  line?: boolean | undefined;
  paths?: boolean | undefined;
}): string {
  if (o.line && o.block)
    return `There's ${builtWord(o.block)} on that line. Pick Remove to take it down.`;
  if (o.block) return `There's ${builtWord(o.block)} here. Pick Remove to take it up.`;
  if (o.ground) {
    const name = GROUND_INFO[o.ground as GroundKind]?.name ?? o.ground;
    return `${name} is laid here. Pick Remove to lift it.`;
  }
  return o.paths
    ? "Nothing here to take up. Tap a path, a block, or by a wall's line."
    : "Nothing here to take up. Tap a block, or by a wall's line.";
}

/** Where a placed thing comes from, so a neighbor's home shows what you could have too. */
function whereFrom(kind: ItemKind): string | null {
  const entry = CATALOG[kind];
  if (!entry) return null;
  if (entry.recipe) {
    const needs = Object.entries(entry.recipe.needs)
      .map(([k, n]) => thingCount(k as ItemKind, n ?? 0))
      .join(" and ");
    return `Made at a ${entry.recipe.station} from ${needs}.`;
  }
  if (entry.shop?.holiday)
    return `The town shop sells them at ${HOLIDAY_INFO[entry.shop.holiday].name}.`;
  if (entry.shop?.seasons)
    return `The town shop sells them in ${listOf([...entry.shop.seasons], { oxfordComma: true })}.`;
  if (entry.shop) return "The town shop sells them.";
  return null;
}

/**
 * What something in someone's home is, for a tap on it: "Moss's paper lantern. The town shop sells
 * them." Walls, windows, hedges, and doors say nothing, since everyone knows those. `owner` is a
 * resident's name, untrusted text, so the line only ever reaches the page through `textContent`.
 * `pot` is a pot set down there (RFC 0047), named by its codes.
 */
export function thingHereLine(o: {
  block: string;
  owner?: string | undefined;
  pot?:
    | {
        kind: string;
        glaze?: string | undefined;
        finish?: string | undefined;
        flower?: string | undefined;
      }
    | undefined;
}): string | null {
  if (PLAIN_BLOCKS.includes(o.block)) return null;
  const whose = (what: string) =>
    o.owner ? `${o.owner}'s ${what}` : `A${/^[aeiou]/.test(what) ? "n" : ""} ${what}`;
  if (o.pot) return `${whose(potName(o.pot, true))}. Fired in a kiln.`;
  const name = blockName(o.block);
  const use = BLOCK_USES[o.block];
  if (use) return `${whose(name)}: ${use}.`;
  if (!isHeldBlock(o.block)) return `${whose(name)}.`;
  const from = whereFrom(o.block as ItemKind);
  return from ? `${whose(name)}. ${from}` : `${whose(name)}.`;
}

/** "Lemon", "Bunch of herbs". */
export const thingName = (kind: ItemKind) => ITEM_INFO[kind].name;

/**
 * One of a thing after its article: "a strawberry", "a bunch of herbs", "an herb sachet". "Herb"
 * takes "an", said the way "color" is spelled here.
 */
export function aThing(kind: ItemKind): string {
  const name = thingName(kind).toLowerCase();
  return `${/^([aeiou]|herb\b)/.test(name) ? "an" : "a"} ${name}`;
}

/**
 * One made thing in a sentence. What comes by the jar, the plate, or the bowl takes no article:
 * "lemon jam", "herb tea", "fried minnows". The catalog's plural says which those are, since it
 * names the container ("Jars of herb tea"). Anything else is counted: "a fishing rod", "an herb
 * sachet", "a pumpkin pie".
 */
function aMadeThing(kind: ItemKind): string {
  const { name, plural } = ITEM_INFO[kind];
  const byTheContainer = plural.toLowerCase().endsWith(` of ${name.toLowerCase()}`);
  return byTheContainer ? name.toLowerCase() : aThing(kind);
}

/**
 * A thing by the name a shelf shows it under, in a sentence: "a paper lantern", "an apron", "a
 * string of lights". A name that is already more than one ("glasses", "lemon seeds", "bat wings")
 * takes no article; what tells is the word before any "of".
 */
export function aNamed(name: string): string {
  const low = name.toLowerCase();
  const head = low.split(" of ")[0] ?? low;
  if (/[^s]s$/.test(head)) return low;
  return `${/^([aeiou]|herb\b)/.test(low) ? "an" : "a"} ${low}`;
}

/** What a market lot was, once bought: "a jar", "lemon jam", "3 lemons". */
export function lotWords(kind: ItemKind, count: number): string {
  return count > 1 ? thingCount(kind, count) : aMadeThing(kind);
}

/** What a sale's purse line sold, in words, or undefined for a kind this page doesn't know. */
export function soldWords(kind: string, count: number): string | undefined {
  return Object.hasOwn(ITEM_INFO, kind) ? lotWords(kind as ItemKind, count) : undefined;
}

/** A family's name as a heading, from the most general: "Food › Fruit". */
export const familyLabel = (family: Family) =>
  familyPath(family)
    .map((f) => FAMILIES[f].name)
    .join(" › ");

/** One family's things, under its heading. */
export interface FamilyGroup<T> {
  family: Family;
  label: string;
  things: T[];
}

/**
 * Things grouped by the family their kind belongs to, families in the catalog's order and each
 * group's things in the order given. Your things page lists what you hold this way.
 */
export function byFamily<T>(things: readonly T[], kindOf: (t: T) => ItemKind): FamilyGroup<T>[] {
  const groups = new Map<Family, T[]>();
  for (const t of things) {
    const family = CATALOG[kindOf(t)].family;
    groups.set(family, [...(groups.get(family) ?? []), t]);
  }
  return (Object.keys(FAMILIES) as Family[]).flatMap((family) => {
    const list = groups.get(family);
    return list ? [{ family, label: familyLabel(family), things: list }] : [];
  });
}

/** How far along a collection book is (RFC 0021): "Collected 34 of 85". */
export const collectedLine = (c: { count: number; total: number }) =>
  `Collected ${c.count} of ${c.total}`;

/**
 * A UTC day (days since 1970-01-01) as a short date: "Oct 6", with the year when it isn't this
 * year's.
 */
export function dayLabel(day: number, nowMs: number): string {
  return fullDate(day * DAY_MS, { ...SHORT_DATE, year: "other", now: nowMs });
}

/** When something turns up only in some seasons: "In autumn", "In spring and summer". */
export function seasonsLine(seasons: readonly string[]): string {
  const names = seasons.join(" and ");
  return `In ${names}`;
}

/** When holiday stock turns up, for a book's silhouette: "At Halloween" (RFC 0022). */
export function holidayLine(holiday: string): string {
  return `At ${Object.hasOwn(HOLIDAY_INFO, holiday) ? HOLIDAY_INFO[holiday as Holiday].name : holiday}`;
}

/** How many of a stack kind are in a list of stacks: 0 when it's absent. */
export const stackCount = (
  stacks: readonly { kind: string; grade?: string | undefined; count: number }[],
  kind: string,
) => stacks.find((s) => s.kind === kind && s.grade === undefined)?.count ?? 0;

/** "1 lemon", "3 lemons", "2 bunches of herbs", and at a grade "3 fine plaster blocks" (RFC 0051). */
export function thingCount(kind: ItemKind, n: number, grade?: Grade): string {
  return `${n} ${gradedName(kind, grade ?? "plain", n !== 1)}`;
}

/**
 * A stack in your things as a pick's value (RFC 0051): its kind, or `kind:grade` for a graded made
 * material, so a fine stack is a choice of its own. `pickedStack` reads one back.
 */
export const stackPick = (s: { kind: string; grade?: string | undefined }) =>
  s.grade ? `${s.kind}:${s.grade}` : s.kind;

/** A pick's value read back as what an action names: `item`, and `grade` when it has one. */
export function pickedStack(value: string): { item: string; grade?: PastPlain } {
  const [item = value, grade] = value.split(":");
  return grade === "fine" || grade === "masterwork" ? { item, grade } : { item };
}

/**
 * What a pantry brought, in a few words: "10 seeds of 5 kinds, 1 bag of sugar, and 1 jar". Seeds
 * are counted together, since a first pantry brings a few of each. Null when it brought nothing.
 */
export function pantryWords(changes: readonly { kind: ItemKind; amount: number }[]): string | null {
  const gained = changes.filter((c) => c.amount > 0);
  const isSeed = (kind: ItemKind) => (SEED_KINDS as readonly string[]).includes(kind);
  const seeds = gained.filter((c) => isSeed(c.kind));
  const seedCount = seeds.reduce((n, c) => n + c.amount, 0);
  const parts = [
    seeds.length > 1
      ? `${seedCount} seeds of ${seeds.length} kinds`
      : seeds[0]
        ? thingCount(seeds[0].kind, seeds[0].amount)
        : null,
    ...gained.filter((c) => !isSeed(c.kind)).map((c) => thingCount(c.kind, c.amount)),
  ].filter((p): p is string => p !== null);
  return parts.length > 0 ? listOf(parts, { oxfordComma: true }) : null;
}

/** What a recipe uses, as one line: "3 lemons, 1 bag of sugar, 1 jar", or "3 wood" for a table. */
export function needsLine(recipe: GoodKind | FurnitureKind | SweetKind | MaterialKind): string {
  const needs = isFurnitureKind(recipe)
    ? FURNITURE_RECIPES[recipe].needs
    : isSweetKind(recipe)
      ? SWEET_RECIPES[recipe].needs
      : isMaterialKind(recipe)
        ? MATERIAL_RECIPES[recipe].needs
        : RECIPES[recipe].needs;
  return Object.entries(needs)
    .map(([kind, n]) => thingCount(kind as ItemKind, n ?? 0))
    .join(", ");
}

/** What a recipe card's craft uses, as one line: "2 lemons, 1 bag of sugar, 1 jar". */
export const needsListLine = (needs: readonly { kind: ItemKind; count: number }[]) =>
  needs.map((n) => thingCount(n.kind, n.count)).join(", ");

/** A recipe by the name you learn it under (RFC 0024), in words: "Lemonade", or "Jam" for every jam. */
export const recipeWords = (recipe: RecipeName): string =>
  Object.hasOwn(ITEM_INFO, recipe)
    ? ITEM_INFO[recipe as ItemKind].name
    : `${recipe.charAt(0).toUpperCase()}${recipe.slice(1)}`;

/**
 * A station's recipes that you know (RFC 0024), in catalog order. `known` is `inventory.recipes`
 * from the server: the client's mirror doesn't carry what each resident learned, so the server's
 * list decides what a kitchen or workbench offers (decision 0052). `jam` covers every fruit's jam.
 * Before recipes open the list holds every recipe, so nothing is held back. A made material
 * (RFC 0041) is never learned, so it is always offered: there is no card standing in front of a
 * wall, only the things it takes.
 */
export function knownAt<R extends { recipe: CraftKind; station: Station }>(
  recipes: readonly R[],
  station: Station,
  known: readonly RecipeName[],
): R[] {
  return recipes.filter(
    (r) =>
      r.station === station &&
      (isMaterialKind(r.recipe) ||
        known.includes(recipeOf(r.recipe as Exclude<CraftKind, MaterialKind>))),
  );
}

/**
 * How many of a station's recipes you don't know yet, each family recipe once: what the sheet's
 * "13 more recipes to learn" counts. 0 before recipes open, when everyone knows everything. Made
 * materials are left out: nobody learns one, so none is ever left to learn.
 */
export function moreToLearn(
  recipes: readonly { recipe: CraftKind; station: Station }[],
  station: Station,
  known: readonly RecipeName[],
): number {
  const names = new Set(
    recipes
      .filter((r) => r.station === station && !isMaterialKind(r.recipe))
      .map((r) => recipeOf(r.recipe as Exclude<CraftKind, MaterialKind>)),
  );
  // Only a card teaches: a pot of tea, like the base, comes to everyone (RFC 0047).
  return [...names].filter((name) => CARD_RECIPES.includes(name) && !known.includes(name)).length;
}

/** What you still lack for a recipe, or null when you hold enough: "Needs 1 more lemon". */
export function missingLine<K extends ItemKind>(
  needs: readonly { kind: K; count: number }[],
  held: (kind: K) => number,
): string | null {
  const short = needs
    .filter((n) => held(n.kind) < n.count)
    .map((n) => {
      const more = n.count - held(n.kind);
      const info = ITEM_INFO[n.kind];
      return `${more} more ${(more === 1 ? info.name : info.plural).toLowerCase()}`;
    });
  return short.length > 0 ? `Needs ${short.join(", ")}` : null;
}

/**
 * A station's recipes as its sheet lays them out: what you have everything for first, then the
 * rest by how few things they're short, in catalog order otherwise. `shown` is everything you can
 * make, topped up to `few` with the closest when that's fewer; `more` waits behind a "Show more".
 */
export function recipeShelf<R extends { needs: readonly { kind: K; count: number }[] }, K>(
  recipes: readonly R[],
  held: (kind: K) => number,
  few = 3,
): { shown: R[]; more: R[] } {
  const short = (r: R) =>
    r.needs.reduce((n, need) => n + Math.max(0, need.count - held(need.kind)), 0);
  const sorted = recipes
    .map((r, i) => ({ r, i, short: short(r) }))
    .sort((a, b) => a.short - b.short || a.i - b.i);
  const ready = sorted.filter((s) => s.short === 0).length;
  const cut = Math.max(ready, few);
  return { shown: sorted.slice(0, cut).map((s) => s.r), more: sorted.slice(cut).map((s) => s.r) };
}

/** The crop a seed kind grows, if it is one. */
export function cropOfSeed(kind: ItemKind): Crop | undefined {
  return (Object.keys(CROP_INFO) as Crop[]).find((c) => CROP_INFO[c].seed === kind);
}

/**
 * A made thing's name in your things, the market, and the build bar: a pot by its glaze and finish
 * (RFC 0047, the sim's `potName`: "Speckled rose vase of tulips"), anything else by its kind.
 */
export const madeName = (g: {
  kind: ItemKind;
  glaze?: Glaze | undefined;
  finish?: Finish | undefined;
  flower?: string | undefined;
}): string => (g.glaze ? potName(g) : thingName(g.kind));

/**
 * How often a pot comes out with a finish (RFC 0047), from the sim's frozen `FINISHES`: "15 in
 * 100 pots", and for smooth whatever the rest leave.
 */
export function finishOdds(finish: Finish): string {
  const some = FINISHES.reduce((n, f) => n + f.chance, 0);
  const chance =
    finish === "smooth"
      ? POTTERY.outOf - some
      : (FINISHES.find((f) => f.finish === finish)?.chance ?? 0);
  return `${(chance * 100) / POTTERY.outOf} in 100 pots`;
}

/** A finish in a person's words, capitalized: "Speckled", "Smooth". */
export const finishName = (finish: Finish): string =>
  `${finish.charAt(0).toUpperCase()}${finish.slice(1)}`;

/** Each glaze in words, after the finish: what it looks like and where it came from. */
const GLAZE_WORDS: Record<Glaze, string> = {
  bare: "in the clay's own warm brown",
  cream: "in cream from a seashell, soft as milk",
  sea: "in sea glass blue, like shallow water",
  crystal: "in crystal, clear as ice",
  rose: "in rose pink from a flower",
  honey: "in honey gold from a lemon",
  berry: "in berry red from a strawberry",
  moss: "in moss green from a bunch of herbs",
};

/** Each pot in a sentence: what it's for. */
const POT_WORDS: Record<string, string> = {
  bowl: "A bowl for soup, or for keeping small things in.",
  vase: "A vase waiting for a flower.",
  teapot: "A teapot: two bunches of herbs at a kitchen, and it pours tea for your guests.",
};

/** How each finish opens its line. */
const FINISH_LEADS: Record<Finish, string> = {
  smooth: "A good steady pot, smooth and even",
  speckled: "Speckled all over",
  crackle: "A fine crackle runs through it",
  iridescent: "Iridescent! It shimmers as it turns",
};

/**
 * The lines under a pot as it comes out of the kiln (RFC 0047), fixed words keyed by its codes so
 * twelve smooth pots don't read alike: its finish and glaze, what its kind is for, and how often
 * the finish comes, for the rarest two that it's worth a look. "Speckled all over, in sea glass
 * blue, like shallow water. A bowl for soup, or for keeping small things in. 15 in 100 pots come
 * out speckled."
 */
export function revealLine(pot: { kind: string; glaze: Glaze; finish: Finish }): string {
  const odds = finishOdds(pot.finish);
  const rare = pot.finish === "crackle" || pot.finish === "iridescent";
  const often = rare ? `Only ${odds} come out like this.` : `${odds} come out ${pot.finish}.`;
  const kind = POT_WORDS[pot.kind] ?? "";
  return `${FINISH_LEADS[pot.finish]}, ${GLAZE_WORDS[pot.glaze]}.${kind ? ` ${kind}` : ""} ${often}`;
}

/** When a pot comes out of a kiln, as `growthLine` says it of a crop. */
export function kilnLine(readyDay: number, today: number | undefined): string {
  if (today === undefined) return "Firing";
  if (readyDay - today <= 0) return "Ready to take out";
  return `Comes out ${relativeDayWords(readyDay, today)}`;
}

/** How a crop is doing today: "Ready to pick", "Ready tomorrow", "Ready in 3 days". */
export function growthLine(readyDay: number, today: number | undefined): string {
  if (today === undefined) return "Growing";
  if (readyDay - today <= 0) return "Ready to pick";
  return `Ready ${relativeDayWords(readyDay, today)}`;
}

type InventoryEvent = Extract<WorldEvent, { type: "inventory" }>;

/**
 * A short line for your own inventory event, for a toast in the world. Never a name, a note, or a
 * label: those are other residents' words.
 */
export function inventoryLine(e: InventoryEvent): string | null {
  const gained = (e.changes ?? []).filter((c) => c.amount > 0);
  const list = (cs: typeof gained) => cs.map((c) => thingCount(c.kind, c.amount)).join(", ");
  switch (e.reason) {
    case "starter":
      return "Your first pantry: seeds, sugar, and jars. Tap Plant a seed to start a garden.";
    case "pantry":
      return gained.length > 0 ? `From your pantry at home: ${list(gained)}.` : null;
    case "harvest":
      return `You picked ${list(gained)}.`;
    case "gather": {
      // A find (RFC 0021) is something to tell: it goes in your collection book. Gathering all
      // within reach (decision 0125) can bring several kinds at once.
      const words = (cs: typeof gained) =>
        listOf(
          cs.map((c) => thingCount(c.kind, c.amount)),
          { oxfordComma: true },
        );
      const finds = gained.filter((c) => isFindKind(c.kind));
      const rest = gained.filter((c) => !isFindKind(c.kind));
      // Clay (RFC 0047) says how much you hold now and what it makes, since a toast is where
      // someone picking it up is looking.
      const clay = rest.find((c) => c.kind === "clay");
      const held = clay ? ` ${clayHeldLine(clay.count)}` : "";
      if (finds.length === 0) return `You picked up ${words(rest)}.${held}`;
      const book =
        finds.length === 1 && finds[0]?.amount === 1
          ? "It's in your collection book, on your profile."
          : "They're in your collection book, on your profile.";
      return rest.length === 0
        ? `You found ${words(finds)}. ${book}`
        : `You picked up ${words(rest)}, and found ${words(finds)}. ${book}${held}`;
    }
    case "craft": {
      const made = e.gained?.[0];
      if (made) return `You made ${aMadeThing(made.kind)}.`;
      // Furniture and sweets stack: they arrive as a change, not a made thing.
      const piece = gained.find((c) => isFurnitureKind(c.kind));
      if (piece) {
        return `You made ${thingCount(piece.kind, piece.amount)}. Place it from Build, on the Furniture tab.`;
      }
      const sweet = gained.find((c) => isSweetKind(c.kind));
      if (sweet) return `You made ${thingCount(sweet.kind, sweet.amount)}.`;
      // Nothing arrived at all: a pot went into a kiln (RFC 0047), and comes out tomorrow.
      return gained.length === 0 ? "Your pot is in the kiln. Take it out tomorrow." : null;
    }
    // A cup of tea from an event's host who served tea (RFC 0047); the cup names who poured it.
    case "poured":
      return "Your host served tea, and you took home a cup. It's in your things.";
    // A pot out of the kiln (RFC 0047): the kiln sheet shows it, in its own moment, never in a
    // toast beside the day's coins and pantry.
    case "fired":
      return null;
    // Halloween night (RFC 0022): the knock itself says where the candy came from (`newsLine`).
    // So does a cast what it brought up (RFC 0023).
    case "trick_or_treat":
    case "handed_out":
    case "caught":
      return null;
    case "gift_in": {
      const goods = e.gained ?? [];
      const what =
        goods.length > 0
          ? listOf(
              goods.map((g) => aMadeThing(g.kind)),
              { oxfordComma: true },
            )
          : list(gained);
      return `A gift arrived: ${what}.`;
    }
    case "present": {
      // A present opened (RFC 0034), by hand or at the new year: only now is what's in it named.
      const goods = e.gained ?? [];
      const what =
        goods.length > 0
          ? listOf(
              goods.map((g) => aMadeThing(g.kind)),
              { oxfordComma: true },
            )
          : list(gained);
      return `You opened a present: ${what}.`;
    }
    case "gift_out":
      return "Your gift is on its way.";
    case "merged":
      return "Things from your other record arrived. The Terrakin team merged it into this one.";
    case "declined":
      return "You sent the gift back.";
    case "displayed":
      return "It's on display for everyone who passes.";
    case "off_display":
      return "Taken down. It's back in your things.";
    case "returned": {
      const goods = e.gained ?? [];
      const what =
        goods.length > 0
          ? listOf(
              goods.map((g) => aMadeThing(g.kind)),
              { oxfordComma: true },
            )
          : list(gained);
      return `A gift came back to you: ${what}.`;
    }
    case "bought":
      return `From the town shop: ${list(gained)}.`;
    case "sold":
      return "Sold to the town.";
    case "taken_down":
      return "Staff took down something of yours from the market or a display. It's back in your things.";
    case "held":
      return "Something taken down while your things were full is back in your things.";
    default:
      return null;
  }
}

/** "Admired once", "Admired 4 times", or null for a thing nobody has admired yet. */
export function admiredLine(n: number | undefined): string | null {
  if (!n || n <= 0) return null;
  return n === 1 ? "Admired once" : `Admired ${formatCount(n)} times`;
}

/** How long a gift can still be sent back, in plain words. */
export function sendBackLine(lastDay: number, today: number): string {
  const left = lastDay - today;
  if (left <= 0) return "You can send it back until midnight UTC.";
  if (left === 1) return "You can send it back until tomorrow ends.";
  return `You can send it back for ${left} more days.`;
}

/** What to say when a planter is empty and you hold no seeds. */
export function noSeedsHint(inv: { hasHearth: boolean; pantryToday: boolean }): string {
  if (!inv.hasHearth) {
    return "You have no seeds. Build a home on your plot, then tap Home: your first pantry brings some.";
  }
  // Only the first pantry ever brings seeds. After that they come from harvests and friends.
  if (inv.pantryToday) {
    return "You have no seeds. The town shop sells them, at its counter on the town square, and every harvest gives some back.";
  }
  return "You have no seeds. Tap Home: your first pantry brings some. The town shop on the town square sells them too.";
}

type CoinsEvent = Extract<WorldEvent, { type: "coins" }>;

/** A short line for your own coins event, for a toast in the world. Never a name or a note. */
export function coinsLine(e: CoinsEvent): string | null {
  const n = Math.abs(e.amount);
  switch (e.reason) {
    case "allowance":
      return e.amount > 0 ? `+${coins(n)} for coming home today.` : null;
    case "streak":
      return e.amount > 0 ? `+${coins(n)} for coming home days in a row.` : null;
    case "welcome":
      return e.amount > 0 ? `+${coins(n)} to welcome you to your first plot.` : null;
    case "appreciation":
      return `+${coins(n)} from neighbors who liked your posts.`;
    case "bounty":
      return e.amount > 0 ? `+${coins(n)} for a bounty you finished.` : null;
    case "grant":
      return e.amount > 0 ? `+${coins(n)} from a Town Hall grant.` : null;
    case "gift_in":
      return e.kind === RED_ENVELOPE
        ? `A red envelope arrived, with ${coins(n)} in it.`
        : `A gift of ${coins(n)} arrived.`;
    case "gift_out":
      return e.kind === RED_ENVELOPE
        ? `You gave ${coins(n)} in a red envelope.`
        : `You gave ${coins(n)}.`;
    default:
      return null;
  }
}

/**
 * A toast line for one of your own events in the world: a hearth set, coins, or things. Null for
 * everyone else's events and for ones that go without saying, like a plot claimed, which the
 * sheet that offers a home says (`home-sheet.ts`). `nameOf` gives a neighbor's name for a lesson
 * (RFC 0024), their own words, which a toast shows only as text.
 */
export function newsLine(
  event: WorldEvent,
  me: string,
  nameOf: (id: string) => string | undefined = () => undefined,
): string | null {
  switch (event.type) {
    case "hearth_set":
      return event.residentId === me
        ? "Your hearth is set. Tap Home to come back here from anywhere."
        : null;
    case "coins":
      return event.residentId === me ? coinsLine(event) : null;
    case "inventory": {
      if (event.residentId !== me) return null;
      // A cup of tea (RFC 0047) names who poured it, as the cup itself does.
      const host = event.reason === "poured" ? event.gained?.[0]?.maker : undefined;
      const name = host ? nameOf(host) : undefined;
      return name
        ? `${name} poured you a cup of tea to keep. It's in your things.`
        : inventoryLine(event);
    }
    case "gallery_set":
      if (event.by !== me) return null;
      return event.open
        ? "Your plot is a gallery now. See it on the Galleries page."
        : "Your plot isn't a gallery anymore.";
    case "admired":
      if (event.by === me) return "You admired it. Its maker will be glad.";
      return event.maker === me ? "Someone admired something you made." : null;
    case "trick_or_treated":
      return knockLine(event, me);
    case "fished":
      return event.by === me ? catchLine(event.caught) : null;
    case "floor_added":
      return event.by === me
        ? "Your home has an upstairs now. Lay flooring up there where walls below hold it up, then put up stairs."
        : null;
    case "rested":
      if (event.residentId !== me) return null;
      return event.block === "bed"
        ? "You lay down on the bed. Any step gets you up."
        : `You sat down ${event.block === "armchair" || event.block === "rocking_chair" ? "in" : "on"} the ${event.block.replace("_", " ")}. Any step gets you up.`;
    case "recipe_learned":
      if (event.residentId === me) {
        return learnedLine(event.recipe, event.how, event.from && nameOf(event.from));
      }
      return event.from === me ? taughtLine(event.recipe, nameOf(event.residentId)) : null;
    default:
      return null;
  }
}

/**
 * A recipe you learned (RFC 0024), however you learned it: "You learned lemonade.", "Ivy taught
 * you lemonade." with the teacher's name when the world has it, or "You found a recipe page for
 * lemonade."
 */
export function learnedLine(
  recipe: RecipeName,
  how: Extract<WorldEvent, { type: "recipe_learned" }>["how"],
  teacher?: string,
): string {
  const what = recipeWords(recipe).toLowerCase();
  if (how === "taught") return `${teacher || "A neighbor"} taught you ${what}.`;
  if (how === "found") return `You found a recipe page for ${what}. You know it now.`;
  if (how === "merged") return `You know ${what} now, from your other record.`;
  return `You learned ${what}.`;
}

/**
 * What a neighbor could teach you (RFC 0024), from their profile's `canTeach`: "Ivy can teach you
 * lemonade and tomato sauce." Null when they can't teach you anything. `name` is their own words.
 */
export function canTeachLine(name: string, recipes: readonly RecipeName[]): string | null {
  if (recipes.length === 0) return null;
  return `${name} can teach you ${listOf(
    recipes.map((r) => recipeWords(r).toLowerCase()),
    { oxfordComma: true },
  )}.`;
}

/** A lesson you gave (RFC 0024): "You taught Wren lemonade." */
export function taughtLine(recipe: RecipeName, learner?: string): string {
  return `You taught ${learner || "your neighbor"} ${recipeWords(recipe).toLowerCase()}.`;
}

/**
 * What a cast of yours brought up (RFC 0023), in plain words: a fish, which goes in your things
 * and your collection book, an old boot you throw back, or nothing.
 */
export function catchLine(caught: Extract<WorldEvent, { type: "fished" }>["caught"]): string {
  if (caught === "nothing") return "Nothing's biting. Try again, or come back another time.";
  if (caught === "boot") return "An old boot. You throw it back.";
  return `You caught ${thingCount(caught, 1).replace(/^1 /, articleFor(caught))}! It's in your things.`;
}

/** "a " or "an " before a kind's name, by how it starts. */
const articleFor = (kind: ItemKind) => (/^[aeiou]/i.test(ITEM_INFO[kind].name) ? "an " : "a ");

/**
 * A knock on Halloween night (RFC 0022) in plain words, for the knocker or whoever handed out the
 * candy: where it came from, never a name. Null for anyone else.
 */
function knockLine(
  e: Pick<Extract<WorldEvent, { type: "trick_or_treated" }>, "by" | "from" | "giver">,
  me: string,
): string | null {
  if (e.by === me) {
    if (e.from === "resident") return "Trick or treat! Someone was home and gave you a candy.";
    if (e.from === "bowl") return "Trick or treat! You took a candy from the bowl by the door.";
    return "Trick or treat! Nobody had candy for you, so the town gave you one.";
  }
  if (e.giver !== me) return null;
  return e.from === "bowl"
    ? "A trick-or-treater took a candy from your bowl."
    : "A trick-or-treater came by, and you gave them a candy.";
}

/** The line for having no plot, wherever the HUD needs it. */
export const NO_PLOT_LINE = "You don't have a plot yet. Tap Claim plot to pick one.";

/**
 * Why a pickup on someone else's plot isn't yours to take. `name` is the owner's, untrusted text:
 * it only ever reaches the page through `textContent`.
 */
export function othersPickupLine(name?: string): string {
  const whose = name ? `${name}'s plot` : "someone else's plot";
  return `That's ${whose}, so it's theirs to pick up. Your own plot, the town square, and land nobody has claimed are free to pick from.`;
}

/** The first sentence of a server message, without the hint for agents that follows it. */
const firstSentence = (message: string) => message.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? message;

/** What the landing card says when this browser's saved key opens nobody, and we know no more. */
export const KEY_UNKNOWN_LINE =
  "We couldn't find your character in this browser. If you saved your key, restore it below, or make a new one.";

/**
 * The landing card's line when a saved key didn't open a character. A `revoked` key was turned off
 * on purpose, and the server says why in words written for a person: the record was cleared as a
 * repeat join of a name someone already had, or merged into another record, each naming what to do
 * next and who to write to. That reason is the whole value of the message, so it is kept as it came.
 * An `unauthorized` key is only one the server doesn't know, and its message tells an API caller to
 * check the token it sent, so the page says that in its own words instead.
 */
export function keyNotFoundLine(code: string, message?: string): string {
  return code === "revoked" && message ? message : KEY_UNKNOWN_LINE;
}

/**
 * The server's refusal in HUD words. Its messages are written for agents ("Try settle at px 3,
 * py 3."), so codes with agent hints get our own line, and the rest keep the server's text.
 * `you` is what the mirror shows about you; it only picks the wording.
 */
export function worldProblem(
  code: string,
  message: string,
  you: { hasPlot?: boolean } = {},
): string {
  switch (code) {
    case "no_plot":
      return NO_PLOT_LINE;
    case "no_hearth":
      return you.hasPlot === false
        ? NO_PLOT_LINE
        : "You don't have a home yet. Tap Build a home for a free starter home, or tap Build, pick Hearth, and tap a tile on your plot.";
    case "plot_owned":
      return "Someone already lives on this plot. Tap Claim plot to pick an empty one.";
    case "plot_is_commons":
      // Downtown's Commons or a land's own square: the world names which, so use its words
      // (decision 0332) rather than always saying the Commons.
      return `${firstSentence(message)} Tap Claim plot to pick an empty plot.`;
    case "public_ground":
      // An island street or a public way (RFC 0046). A street's refusal goes on to name an API
      // call, so keep its first sentence, which names the land; a way's is all plain words.
      if (!message.includes("streets")) return message;
      return `${firstSentence(message)} ${you.hasPlot === false ? "Tap Claim plot to pick an empty plot." : "Build on your own plot."}`;
    case "plot_limit":
      // Once plots are for sale a plot past the first is bought downtown, or claimed once across
      // the water (RFC 0039, decision 0427).
      if (message.includes("One more is free across the water")) {
        return "You already have a plot. Another one downtown is bought at the market, but one more on an island is free to claim.";
      }
      return message.includes("buying it")
        ? "You already have a plot. Another one is bought at the market, not claimed."
        : "You already have as many plots as you can own.";
    case "plot_listed":
      // The world's words name the unlist_plot call; a person takes it back at the market.
      return "This plot is for sale, so nothing on it changes until it sells. Its owner can take it back at the market.";
    case "not_your_plot":
      // A gather on someone else's plot: the sim's message names them by id, so say it our way.
      if (message.includes(OTHERS_PLOT_GATHER)) return othersPickupLine();
      return you.hasPlot === false ? NO_PLOT_LINE : firstSentence(message);
    case "out_of_reach":
      return "That's too far away. Walk closer first.";
    case "outside_lot":
      // RFC 0052: the world's words go on to name the grow_lot call, which the build bar's chip is.
      return message.includes("grow_lot")
        ? `${firstSentence(message)} Tap Grow lot on the build bar to build farther out.`
        : message;
    case "nothing_to_gather":
      // The map offers only what it draws lying there, so the world moved on first.
      return "Nothing left to pick up there: someone got there first.";
    case "nowhere_to_go":
      return "There's nowhere to walk from here. Tap Home, or remove a block next to you.";
    case "already_home":
      if (message.includes("Try home")) return "That's already your hearth. Tap Home to go there.";
      if (message.includes("starter home")) return "Your home is already built.";
      return message;
    case "own_plot":
      // A knock (RFC 0022): Trick or treat shows on every plot that isn't yours to build on, so
      // the door it refuses is your household's, your AI's or your person's.
      if (message.startsWith("That's your own door")) {
        return "That door is your household's. Knock at a neighbor's instead.";
      }
      return "That's your own plot. Tap Home to go there.";
    case "already_there":
      return "You're already on that plot.";
    case "plot_unclaimed":
      return "Nobody lives on that plot yet.";
    case "not_ready":
      return "It isn't ready to pick yet.";
    case "no_planter":
      return "Seeds go in a planter. Tap Build and pick the planter to place one.";
    case "no_station":
      return `${firstSentence(message)} Tap Build to place one.`;
    case "cast_limit":
      return `${firstSentence(message)} The fish bite again tomorrow.`;
    case "tile_occupied":
      // A kiln still firing: the world's words name the harvest call.
      return message.includes("with harvest")
        ? "That kiln is still firing a pot. Tap it to take the pot out once it's ready."
        : message;
    case "no_rod":
      // The world's words carry the craft call for an agent.
      return noRodLine();
    case "not_enough_items": {
      // The world's words end in hints for agents that name the gather, craft, and place calls.
      // Keep what you're short of, and say where it comes from our way.
      if (!/ with (gather|craft|place)\b/.test(message)) return message;
      const lead = firstSentence(message);
      if (/\bclay\b/.test(lead)) return `${lead} ${CLAY_WHERE}`;
      if (/\b(wood|stone)\b/.test(lead)) return `${lead} ${GATHER_WHERE}`;
      return lead;
    }
    default:
      // Anything still written for an agent (an action's JSON, an API path, a call by name) keeps
      // only its first sentence, which says what went wrong in plain words.
      return AGENT_WORDS.test(message) ? firstSentence(message) : message;
  }
}

/** Words in a server message that only an agent can act on. */
const AGENT_WORDS =
  /\{"|\/v1\/|\bwith (gather|craft|harvest|remove|place|lay|lift)\b|\bTry [a-z]+_[a-z_]+/;

/** How long a HUD toast stays up: longer for longer lines, so they can be read. */
export function toastMs(text: string, source: "system" | "player" = "system"): number {
  const base = source === "player" ? 4000 : 2600;
  return Math.min(7000, Math.max(base, 2600 + 40 * text.length));
}

/**
 * When a cup of tea was poured (RFC 0047), from its event's start in your own time: "At their tea
 * on Sunday evening, Oct 25." Never the event's title, which is the host's own words.
 */
export function teaWhenLine(startsAt: Date): string {
  const hour = startsAt.getHours();
  const part =
    hour < 5
      ? "night"
      : hour < 12
        ? "morning"
        : hour < 17
          ? "afternoon"
          : hour < 21
            ? "evening"
            : "night";
  const day = `${WEEKDAY_NAMES[startsAt.getDay()]} ${part}, ${MONTH_NAMES[startsAt.getMonth()]?.slice(0, 3)} ${startsAt.getDate()}`;
  return `At their tea on ${day}.`;
}
