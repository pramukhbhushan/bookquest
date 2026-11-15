// The quest trail: the prototype's 8 picture questions, each asked by a character at a stop.
// About 2 minutes from start to books. Edit questions, characters, and scenery here.
import { ANSWER_EFFECTS, AUTHOR_KEYS, type CatalogBook } from "@bookquest/recs";
import catalogJson from "../../../../data/catalog.json" with { type: "json" };
import { T, type TileId } from "../art/tiles.ts";

export type StopKind = "character" | "grade" | "answer" | "author";

export interface Option {
  id: string; // answer ID / art key
  label: string;
  sub?: string;
}

export interface Theme {
  name: string;
  color: string;
  ground: TileId;
  /** Blocking decoration tiles scattered around the path. */
  decor: TileId[];
  edge: TileId;
  path: TileId;
}

export interface Stop {
  id: string;
  kind: StopKind;
  speaker: { name: string; sprite: string };
  /** Short spoken line + question (kids hear it; little reading). */
  line: string;
  options: Option[];
  theme: Theme;
}

const THEMES = {
  library: { name: "Great Library", color: "#5a3df0", ground: T.GRASS_FLOWERS, decor: [T.TREE], edge: T.BOOKSHELF, path: T.PATH },
  mountain: { name: "Dragon Mountain", color: "#e8456b", ground: T.ROCK, decor: [T.BOULDER], edge: T.BOULDER, path: T.PATH },
  swamp: { name: "Mystery Swamp", color: "#4a4a8a", ground: T.MUD, decor: [T.REEDS, T.SWAMP_WATER], edge: T.SWAMP_WATER, path: T.PATH },
  space: { name: "Space Dock", color: "#2a7fd6", ground: T.METAL, decor: [T.CRATE], edge: T.METAL_WALL, path: T.METAL },
  town: { name: "Funny Town", color: "#ff7a2a", ground: T.COBBLE, decor: [T.BENCH], edge: T.HOUSE, path: T.COBBLE },
  arena: { name: "Sports Arena", color: "#d6452a", ground: T.FIELD, decor: [T.FENCE], edge: T.FENCE, path: T.TRACK },
  treasure: { name: "Treasure Room", color: "#ffd23f", ground: T.WOOD_FLOOR, decor: [T.BOOKSHELF], edge: T.BOOKSHELF, path: T.WOOD_FLOOR },
} satisfies Record<string, Theme>;

const opt = (id: string): Option => ({ id, label: ANSWER_EFFECTS[id]?.label ?? id });
const PAGE = { name: "Page the Owl", sprite: "owl" };

export const STOPS: Stop[] = [
  {
    id: "hero",
    kind: "character",
    speaker: PAGE,
    line: "Hoo! I'm Page. Every picture you pick fills the treasure meter, and at the end I'll find books just for you! Who will you be?",
    options: [opt("pip"), opt("juno"), opt("rex")],
    theme: THEMES.library,
  },
  {
    id: "grade",
    kind: "grade",
    speaker: PAGE,
    line: "What grade are you in? Then I can find books that are just your size.",
    options: [
      { id: "grade0", label: "K – 1st grade" },
      { id: "grade1", label: "2nd – 3rd grade" },
      { id: "grade2", label: "4th – 5th grade" },
    ],
    theme: THEMES.library,
  },
  {
    id: "place",
    kind: "answer",
    speaker: { name: "Sir Pebble", sprite: "knight" },
    line: "Halt, brave reader! Every story happens somewhere. Where would you love to explore?",
    options: ["beach", "mountains", "forest", "city"].map(opt),
    theme: THEMES.mountain,
  },
  {
    id: "who",
    kind: "answer",
    speaker: { name: "Detective Croak", sprite: "frog" },
    line: "Ribbit! Who should be in your story?",
    options: ["animals", "powers", "royals", "kids"].map(opt),
    theme: THEMES.swamp,
  },
  {
    id: "start",
    kind: "answer",
    speaker: { name: "Bolt", sprite: "robot" },
    line: "Beep boop! Where does your adventure start?",
    options: ["race", "space", "dragon", "party"].map(opt),
    theme: THEMES.space,
  },
  {
    id: "snack",
    kind: "answer",
    speaker: { name: "Giggles", sprite: "clown" },
    line: "Honk honk! Pick a quest snack!",
    options: ["strange", "healthy", "pizza", "cake"].map(opt),
    theme: THEMES.town,
  },
  {
    id: "feel",
    kind: "answer",
    speaker: { name: "Coach Zoom", sprite: "coach" },
    line: "Hey, champ! How should a book make you feel?",
    options: ["laugh", "adventure", "spooky", "puzzle"].map(opt),
    theme: THEMES.arena,
  },
  {
    id: "author",
    kind: "author",
    speaker: PAGE,
    line: "Last one! Have you read and liked any of these?",
    options: [
      { id: "willems", label: "Mo Willems", sub: "Elephant & Piggie" },
      { id: "pilkey", label: "Dav Pilkey", sub: "Dog Man" },
      { id: "osborne", label: "Mary Pope Osborne", sub: "Magic Tree House" },
      { id: "kinney", label: "Jeff Kinney", sub: "Diary of a Wimpy Kid" },
      { id: "telgemeier", label: "Raina Telgemeier", sub: "Smile" },
      { id: "none", label: "I’m not sure yet", sub: "Surprise me!" },
    ],
    theme: THEMES.treasure,
  },
];

export const TREASURE_THEME: Theme = THEMES.treasure;

/** Author picker keys → names (none = "not sure"). */
export function authorName(key: string): string | undefined {
  return AUTHOR_KEYS[key];
}

/** Kids only ever see books a teammate approved (see docs/open-questions.md). */
export const CATALOG: CatalogBook[] = (catalogJson as CatalogBook[])
  .filter((b) => b.review === "approved")
  .map(({ description: _d, ...b }) => b);

/** Cover images go through our own API (no third-party requests from kids' browsers). */
export const API_BASE: string = (import.meta.env?.VITE_BOOKQUEST_API as string | undefined) ?? "https://rzwnmlzfmkkmieecslsx.supabase.co/functions/v1/api";

export function coverUrl(b: CatalogBook): string | null {
  return b.coverId || b.googleCover ? `${API_BASE}/cover?book=${encodeURIComponent(b.id)}` : null;
}
