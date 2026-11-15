// New pixel sprites for the RPG, in the prototype's style (string grids + palette).
import { ART as PROTO_ART, K, mk as protoMk, SPR as PROTO_SPR } from "./proto.ts";

export interface Sprite {
  p: Record<string, string>;
  g: string[];
}

export interface Draw {
  r(x: number, y: number, w: number, h: number, col: string): void;
  circ(cx: number, cy: number, rad: number, col: string): void;
  tri(cx: number, y: number, w: number, h: number, col: string): void;
  dith(x: number, y: number, w: number, h: number, col: string, off?: number): void;
  spr(s: Sprite, x: number, y: number, sc?: number): void;
}

export const mk = protoMk as (c: CanvasRenderingContext2D) => Draw;
export const HEROES = PROTO_SPR as Record<"pip" | "juno" | "rex", Sprite>;
/** 64×40 picture-choice art from the prototype, keyed by answer ID (same keys as ANSWER_EFFECTS). */
export const ART = PROTO_ART as Record<string, (d: Draw) => void>;
export { K };

export const NPC_SPRITES: Record<string, Sprite> = {
  owl: {
    p: { B: "#8a5a2c", b: "#d8a868", W: "#fffaf0", K, Y: "#ffd23f", G: "#5a3df0" },
    g: [
      "..B......B..",
      ".BBB....BBB.",
      ".BBBBBBBBBB.",
      "BGGGGBBGGGGB",
      "BGWKGYYGWKGB",
      "BGWWGYYGWWGB",
      ".BGGGBBGGGB.",
      ".BbbbbbbbbB.",
      ".BbBbbbbBbB.",
      ".BbbbbbbbbB.",
      "..BbbbbbbB..",
      "...Y....Y...",
    ],
  },
  knight: {
    p: { A: "#c0c0d0", a: "#8a8aa0", R: "#e8456b", S: "#f2c9a0", K, B: "#2a4ad0", Y: "#ffd23f" },
    g: [
      ".....RR.....",
      "....RRR.....",
      "...AAAAAA...",
      "..AAAAAAAA..",
      "..AASSSSAA..",
      "..ASKSSKSA..",
      "..ASSSSSSA..",
      "...SSSSSS...",
      "..BBBBBBBB..",
      ".ABBBYYBBBA.",
      ".ABBYYYYBBA.",
      ".SBBBYYBBBS.",
      "..BBBBBBBB..",
      "..aaa..aaa..",
      "..AAA..AAA..",
      "..AAA..AAA..",
      "..KKK..KKK..",
    ],
  },
  frog: {
    p: { G: "#58b84a", g: "#3f9e46", W: "#fffaf0", K, H: "#6b3e22", C: "#c9a26a" },
    g: [
      "...HHHHHH...",
      "..HHHHHHHH..",
      ".HHHHHHHHHH.",
      "..GWKGGWKG..",
      "..GWWGGWWG..",
      ".GGGGGGGGGG.",
      ".GgKKKKKKgG.",
      "..GGGGGGGG..",
      "..CCCCCCCC..",
      ".GCCCKCCCCG.",
      ".GCCCCCCCCG.",
      "..CCCKCCCC..",
      "..CCCCCCCC..",
      "..GG....GG..",
      ".GGG....GGG.",
    ],
  },
  robot: {
    p: { M: "#a8a8c0", m: "#6b7a99", C: "#7ae0ff", R: "#e8302a", K },
    g: [
      ".....R......",
      ".....M......",
      "..MMMMMMMM..",
      "..MCCMMCCM..",
      "..MCKMMCKM..",
      "..MMMMMMMM..",
      "..MmmmmmmM..",
      "...MMMMMM...",
      ".MMMMMMMMMM.",
      "MmMCCMMRRMmM",
      "MmMMMMMMMMmM",
      ".MMMMMMMMMM.",
      "..mm....mm..",
      "..MM....MM..",
      ".MMM....MMM.",
    ],
  },
  coach: {
    p: { R: "#d6452a", S: "#c68a5a", K, G: "#2f9e6a", W: "#fffaf0", Y: "#ffd23f", B: "#2e2018" },
    g: [
      "...RRRRR....",
      "..RRRRRRRR..",
      "..BSSSSSB...",
      "..SKSSKSS...",
      "..SSSSSSS...",
      "...SKKSS....",
      "...SSSS.....",
      "..GGGYGGG...",
      ".GGGGYGGGG..",
      ".SGGWWWGGS..",
      ".SGGGGGGGS..",
      "..GGGGGGG...",
      "..WWWWWWW...",
      "..WWW.WWW...",
      "..SSS.SSS...",
      "..SSS.SSS...",
      "..KKK.KKK...",
    ],
  },
  clown: {
    p: { R: "#e8456b", Y: "#ffd23f", B: "#2a8fd6", W: "#fffaf0", K, S: "#f6d0b0", r: "#e8302a", G: "#3f9e46" },
    g: [
      ".Y........B.",
      ".RY......BR.",
      "..RRYYBBRR..",
      "...RRYYBB...",
      "..SSSSSSSS..",
      "..SKSSSSKS..",
      "..SSSrrSSS..",
      "..SrSSSSrS..",
      "...SrrrrS...",
      "..YYWWWWYY..",
      ".BYYRRRRYYB.",
      ".SYYWWWWYYS.",
      "..YYRRRRYY..",
      "..GGG..GGG..",
      "..GGG..GGG..",
      ".RRRR..RRRR.",
    ],
  },
};

export const ITEM_SPRITES: Record<string, Sprite> = {
  star: {
    p: { Y: "#ffd23f", y: "#c09a10", W: "#fff6c0", K },
    g: ["...KK...", "..KYYK..", "KKKYWYKK", "KYYYYYYK", ".KYYYYK.", ".KYyyYK.", "KYyKKyYK", "KKK..KKK"],
  },
  dragon_scale: {
    p: { R: "#e8302a", r: "#a02a20", O: "#ff8a2a", K },
    g: ["..KKKK..", ".KRRRRK.", "KRROORRK", "KRORRORK", "KRROORRK", ".KRrrRK.", "..KrrK..", "...KK..."],
  },
  magnifier: {
    p: { G: "#bfe8ff", W: "#fff", K, B: "#8a5a2c" },
    g: [".KKKK...", "KGWGGK..", "KWGGGK..", "KGGGGK..", ".KKKKK..", "....KBK.", ".....KBK", "......KK"],
  },
  moon_rock: {
    p: { M: "#a8a0ff", m: "#7a5dc0", C: "#7ae0ff", K },
    g: ["..KKKK..", ".KMMMMK.", "KMmMMCMK", "KMMMmMMK", "KMCMMMmK", "KMMmMMMK", ".KMMMMK.", "..KKKK.."],
  },
  golden_ball: {
    p: { Y: "#ffd23f", y: "#c09a10", W: "#fff6c0", K },
    g: ["..KKKK..", ".KYYWYK.", "KYYyYWYK", "KYyyyYYK", "KYYyYYYK", "KYYYYyYK", ".KYYYYK.", "..KKKK.."],
  },
  rubber_chicken: {
    p: { Y: "#ffd23f", O: "#ff8a2a", R: "#e8302a", K },
    g: ["..RK....", ".KYYK...", "KYKYYO..", ".KYYK...", "..KYYYK.", ".KYYYYYK", "..KYYYK.", "..O..O.."],
  },
};

/** Draw a sprite into a canvas sized to it (× scale). */
export function spriteCanvas(s: Sprite, scale = 1): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = s.g[0].length * scale;
  c.height = s.g.length * scale;
  mk(c.getContext("2d")!).spr(s, 0, 0, scale);
  return c;
}

/** A 64×40 prototype picture-choice scene. */
export function artCanvas(key: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 40;
  const fn = ART[key];
  if (fn) fn(mk(c.getContext("2d")!));
  return c;
}

/** Treasure chest (closed / open), 16×12 like the prototype's chest. */
export const CHEST_SPRITES: Record<"closed" | "open", Sprite> = {
  closed: {
    p: { K, B: "#8a5a2c", b: "#a0683a", Y: "#ffd23f" },
    g: [
      "................",
      "KKKKKKKKKKKKKKKK",
      "KbbbbbbbbbbbbbbK",
      "KbbbbbbbbbbbbbbK",
      "KbbbbbbbbbbbbbbK",
      "KKKKKKKKKKKKKKKK",
      "KBBBBBBYYBBBBBBK",
      "KBBBBBBYYBBBBBBK",
      "KBBBBBBYYBBBBBBK",
      "KBBBBBBBBBBBBBBK",
      "KBBBBBBBBBBBBBBK",
      "KKKKKKKKKKKKKKKK",
    ],
  },
  open: {
    p: { K, B: "#8a5a2c", b: "#a0683a", Y: "#ffd23f", R: "#e8456b", C: "#2a8fd6", G: "#2f9e6a", W: "#fff6c0" },
    g: [
      "KbbbbbbbbbbbbbbK",
      "KbbbbbbbbbbbbbbK",
      "KKKKKKKKKKKKKKKK",
      "KWRRWCCCWWGGGWWK",
      "KRRRYCCCYGGGRRWK",
      "KKKKKKKKKKKKKKKK",
      "KBBBBBBYYBBBBBBK",
      "KBBBBBBYYBBBBBBK",
      "KBBBBBBYYBBBBBBK",
      "KBBBBBBBBBBBBBBK",
      "KBBBBBBBBBBBBBBK",
      "KKKKKKKKKKKKKKKK",
    ],
  },
};

/** Hats earned by rating books (same reward for 👍, 👎 or "didn't read"). 12 wide, drawn over the hero's head. */
export const HAT_SPRITES: Record<string, Sprite & { name: string }> = {
  crown: {
    name: "Golden Crown",
    p: { Y: "#ffd23f", y: "#c09a10", R: "#e8302a", C: "#2a8fd6", K },
    g: ["..Y..Y..Y...", "..YY.YY.YY..", "..YRYYCYYR..", "..yyyyyyyy.."],
  },
  wizard: {
    name: "Wizard Hat",
    p: { P: "#7a4cf0", p: "#4a2ab0", Y: "#ffd23f", K },
    g: [".....PP.....", "....PPY.....", "...PPPPP....", "..PPPYPPP...", ".ppppppppp.."],
  },
  space: {
    name: "Space Helmet",
    p: { W: "#e8f6ff", C: "#7ae0ff", K, R: "#e8302a" },
    g: [".....R......", "...WWWWW....", "..WCCCCCW...", "..WC...CW..."],
  },
};
export const HAT_ORDER = ["crown", "wizard", "space"] as const;
