// World content: zones, NPCs, items. Edit here to change the game; no code changes needed.
// Tags use the same keys as the book catalog (genres + tags in packages/recs), with strengths 0..1.
import { ANSWER_EFFECTS, type Weights } from "@bookquest/recs";
import { T, type TileId } from "../art/tiles.ts";

export const MAP_W = 64;
export const MAP_H = 48;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Pt = [number, number];

export interface Zone {
  id: string;
  name: string;
  color: string;
  rect: Rect;
  ground: TileId;
  border: TileId;
  /** Decorations scattered inside (they block walking). */
  scatter?: TileId;
  /** Arena-style inner ring of a second ground tile. */
  ring?: TileId;
  tags: Weights;
  /** Page says this the first time you arrive. */
  welcome: string;
  /** Waypoints of the 2-tile-wide path from the hub into the zone. */
  path: Pt[];
}

export const HUB: Rect = { x: 23, y: 17, w: 18, h: 14 };
export const LIBRARY: Rect = { x: 28, y: 17, w: 8, h: 3 };
export const LIBRARY_DOOR: Pt[] = [
  [31, 19],
  [32, 19],
];
export const START: Pt = [31, 22];

export const ZONES: Zone[] = [
  {
    id: "dragon_mountain",
    name: "Dragon Mountain",
    color: "#e8456b",
    rect: { x: 6, y: 1, w: 20, h: 14 },
    ground: T.ROCK,
    border: T.BOULDER,
    scatter: T.BOULDER,
    tags: { fantasy: 1, dragons: 1, mountains: 0.6, adventure: 0.5, royal: 0.3 },
    welcome: "Welcome to Dragon Mountain! I hear a dragon snoring up there…",
    path: [
      [24, 24],
      [24, 9],
    ],
  },
  {
    id: "space_dock",
    name: "Space Dock",
    color: "#2a7fd6",
    rect: { x: 38, y: 1, w: 20, h: 14 },
    ground: T.METAL,
    border: T.METAL_WALL,
    scatter: T.CRATE,
    tags: { scifi: 1, hero: 0.4, city: 0.3 },
    welcome: "Beep boop! This is the Space Dock. Rockets fly to the stars from here!",
    path: [
      [39, 24],
      [39, 9],
    ],
  },
  {
    id: "mystery_swamp",
    name: "Mystery Swamp",
    color: "#4a4a8a",
    rect: { x: 1, y: 17, w: 20, h: 14 },
    ground: T.MUD,
    border: T.SWAMP_WATER,
    scatter: T.REEDS,
    tags: { mystery: 1, spooky: 0.5, nature: 0.4, animals: 0.3 },
    welcome: "Ooh, the Mystery Swamp. Something strange is going on here…",
    path: [
      [31, 24],
      [12, 24],
    ],
  },
  {
    id: "sports_arena",
    name: "Sports Arena",
    color: "#d6452a",
    rect: { x: 43, y: 17, w: 20, h: 14 },
    ground: T.FIELD,
    border: T.FENCE,
    ring: T.TRACK,
    tags: { sports: 1, real: 0.4, heart: 0.2 },
    welcome: "Ready, set, go! Welcome to the Sports Arena!",
    path: [
      [32, 24],
      [52, 24],
    ],
  },
  {
    id: "funny_town",
    name: "Funny Town",
    color: "#ff7a2a",
    rect: { x: 21, y: 34, w: 22, h: 12 },
    ground: T.COBBLE,
    border: T.HOUSE,
    scatter: T.BENCH,
    tags: { funny: 1, food: 0.4, school: 0.4, city: 0.3 },
    welcome: "Hee hee! Funny Town is the silliest place in the Story Lands!",
    path: [
      [31, 24],
      [31, 39],
    ],
  },
];

export interface Npc {
  id: string;
  name: string;
  sprite: string;
  zone: string;
  at: Pt;
  tags: Weights;
  greet: string;
  prompt: string;
  /** Picture choices: answer IDs with prototype art (see ANSWER_EFFECTS). */
  options: string[];
  thanks: string;
  /** What they say if you talk again after choosing. */
  again: string;
}

export const NPCS: Npc[] = [
  {
    id: "sir_pebble",
    name: "Sir Pebble",
    sprite: "knight",
    zone: "dragon_mountain",
    at: [15, 7],
    tags: { fantasy: 1, royal: 0.8, adventure: 0.5 },
    greet: "Halt, brave reader! I'm Sir Pebble. I'm looking for the dragon's lost book.",
    prompt: "Which way should we go to find it?",
    options: ["mountains", "dragon", "royals", "adventure"],
    thanks: "A fine choice! Onward!",
    again: "Thank you for helping, friend!",
  },
  {
    id: "detective_croak",
    name: "Detective Croak",
    sprite: "frog",
    zone: "mystery_swamp",
    at: [9, 23],
    tags: { mystery: 1, animals: 0.6, funny: 0.3 },
    greet: "Ribbit! Detective Croak here. Someone took all the lily pads!",
    prompt: "How should we crack the case?",
    options: ["puzzle", "strange", "spooky", "forest"],
    thanks: "Brilliant thinking, partner!",
    again: "We make a great detective team!",
  },
  {
    id: "bolt",
    name: "Bolt",
    sprite: "robot",
    zone: "space_dock",
    at: [48, 7],
    tags: { scifi: 1, hero: 0.4 },
    greet: "Beep! I am Bolt. My rocket is ready to launch!",
    prompt: "Where should my rocket fly?",
    options: ["space", "powers", "city", "beach"],
    thanks: "Destination saved! Three, two, one… blast off!",
    again: "Beep boop! Thanks, space friend!",
  },
  {
    id: "coach_zoom",
    name: "Coach Zoom",
    sprite: "coach",
    zone: "sports_arena",
    at: [53, 23],
    tags: { sports: 1, real: 0.5, heart: 0.3 },
    greet: "Hey, champ! I'm Coach Zoom. The big game is today!",
    prompt: "What sounds most fun to you?",
    options: ["race", "kids", "animals", "healthy"],
    thanks: "Great pick! You're a team player!",
    again: "Keep practicing, champ!",
  },
  {
    id: "giggles",
    name: "Giggles",
    sprite: "clown",
    zone: "funny_town",
    at: [27, 39],
    tags: { funny: 1, food: 0.4 },
    greet: "Honk honk! I'm Giggles. We're throwing a party!",
    prompt: "What should we bring to the party?",
    options: ["pizza", "cake", "party", "laugh"],
    thanks: "Ha ha! That's going to be SO fun!",
    again: "Honk! You're the life of the party!",
  },
];

export interface Item {
  id: string;
  name: string;
  sprite: string;
  zone: string;
  at: Pt;
  /** Story Stars are needed for the quest, so they carry no taste signal. */
  tags?: Weights;
  line: string;
}

export const ITEMS: Item[] = [
  { id: "star_dragon_mountain", name: "Story Star", sprite: "star", zone: "dragon_mountain", at: [10, 4], line: "A Story Star!" },
  { id: "star_space_dock", name: "Story Star", sprite: "star", zone: "space_dock", at: [53, 4], line: "A Story Star!" },
  { id: "star_mystery_swamp", name: "Story Star", sprite: "star", zone: "mystery_swamp", at: [5, 28], line: "A Story Star!" },
  { id: "star_sports_arena", name: "Story Star", sprite: "star", zone: "sports_arena", at: [58, 28], line: "A Story Star!" },
  { id: "star_funny_town", name: "Story Star", sprite: "star", zone: "funny_town", at: [37, 42], line: "A Story Star!" },
  { id: "dragon_scale", name: "Dragon Scale", sprite: "dragon_scale", zone: "dragon_mountain", at: [20, 5], tags: { dragons: 1, fantasy: 0.6 }, line: "A shiny dragon scale!" },
  { id: "moon_rock", name: "Moon Rock", sprite: "moon_rock", zone: "space_dock", at: [44, 4], tags: { scifi: 1 }, line: "A glowing moon rock!" },
  { id: "magnifier", name: "Magnifying Glass", sprite: "magnifier", zone: "mystery_swamp", at: [14, 28], tags: { mystery: 1 }, line: "A magnifying glass! Great for clues." },
  { id: "golden_ball", name: "Golden Ball", sprite: "golden_ball", zone: "sports_arena", at: [50, 28], tags: { sports: 1 }, line: "The golden ball!" },
  { id: "rubber_chicken", name: "Rubber Chicken", sprite: "rubber_chicken", zone: "funny_town", at: [24, 43], tags: { funny: 1 }, line: "A rubber chicken! Squeak!" },
];

export const STAR_IDS = ITEMS.filter((i) => i.sprite === "star").map((i) => i.id);

export const CHARACTERS = ["pip", "juno", "rex"] as const;
export type CharacterId = (typeof CHARACTERS)[number];

/** Grade picker art keys (prototype): grade0 = K–1, grade1 = 2–3, grade2 = 4–5. */
export const GRADE_OPTIONS = ["grade0", "grade1", "grade2"] as const;
export const GRADE_LABELS = ["Small books", "Medium books", "Big books"];

/** Normalize an answer's raw weights (1–4) to strengths 0..1. */
export function optionTags(id: string): Weights | undefined {
  const eff = Object.hasOwn(ANSWER_EFFECTS, id) ? ANSWER_EFFECTS[id] : undefined;
  if (!eff) return undefined;
  const max = Math.max(...Object.values(eff.weights));
  return Object.fromEntries(Object.entries(eff.weights).map(([k, v]) => [k, v / max]));
}

export function optionLabel(id: string): string {
  return Object.hasOwn(ANSWER_EFFECTS, id) ? ANSWER_EFFECTS[id].label : id;
}

export const zoneById = new Map(ZONES.map((z) => [z.id, z]));
export const npcById = new Map(NPCS.map((n) => [n.id, n]));
export const itemById = new Map(ITEMS.map((i) => [i.id, i]));

export function zoneAt(x: number, y: number): string {
  for (const z of ZONES) if (inRect(z.rect, x, y)) return z.id;
  return inRect(HUB, x, y) ? "hub" : "trail";
}

export function inRect(r: Rect, x: number, y: number) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}
