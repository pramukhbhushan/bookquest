// 16×16 world tiles, drawn in code in the prototype palette. Built once into a tileset canvas.
import { K, mk, type Draw } from "./sprites.ts";

export const TILE_SIZE = 16;

export const T = {
  GRASS: 0,
  GRASS_FLOWERS: 1,
  PATH: 2,
  TREE: 3,
  WATER: 4,
  ROCK: 5,
  BOULDER: 6,
  MUD: 7,
  SWAMP_WATER: 8,
  METAL: 9,
  METAL_WALL: 10,
  TRACK: 11,
  FIELD: 12,
  COBBLE: 13,
  HOUSE: 14,
  WOOD_FLOOR: 15,
  BOOKSHELF: 16,
  LIBRARY_DOOR: 17,
  FENCE: 18,
  REEDS: 19,
  CRATE: 20,
  BENCH: 21,
} as const;
export type TileId = (typeof T)[keyof typeof T];

/** Tiles you can walk on. Everything else blocks. */
export const WALKABLE = new Set<number>([T.GRASS, T.GRASS_FLOWERS, T.PATH, T.ROCK, T.MUD, T.METAL, T.TRACK, T.FIELD, T.COBBLE, T.WOOD_FLOOR]);

type Painter = (d: Draw) => void;

const grass: Painter = (d) => {
  d.r(0, 0, 16, 16, "#58b84a");
  d.dith(0, 0, 16, 16, "#4fae44");
  d.r(3, 5, 1, 2, "#3f9e46");
  d.r(11, 11, 1, 2, "#3f9e46");
};

const PAINT: Record<number, Painter> = {
  [T.GRASS]: grass,
  [T.GRASS_FLOWERS]: (d) => {
    grass(d);
    d.r(4, 4, 1, 1, "#e8456b");
    d.r(11, 9, 1, 1, "#ffd23f");
    d.r(7, 12, 1, 1, "#fffaf0");
  },
  [T.PATH]: (d) => {
    d.r(0, 0, 16, 16, "#c9a26a");
    d.dith(0, 0, 16, 16, "#bf9860", 1);
    d.r(4, 6, 2, 1, "#a8844e");
    d.r(10, 12, 2, 1, "#a8844e");
  },
  [T.TREE]: (d) => {
    grass(d);
    d.r(7, 10, 3, 6, "#6b3e22");
    d.circ(8, 7, 6, "#3f9e46");
    d.circ(7, 5, 3, "#58b84a");
    d.r(4, 8, 1, 1, "#e8456b");
  },
  [T.WATER]: (d) => {
    d.r(0, 0, 16, 16, "#2a8fd6");
    d.dith(0, 0, 16, 2, "#5fb4ec");
    d.r(3, 6, 4, 1, "#cfeaff");
    d.r(9, 11, 4, 1, "#cfeaff");
  },
  [T.ROCK]: (d) => {
    d.r(0, 0, 16, 16, "#9a9ab0");
    d.dith(0, 0, 16, 16, "#8a8aa0");
    d.r(3, 3, 2, 1, "#6b7a99");
    d.r(10, 10, 3, 1, "#6b7a99");
  },
  [T.BOULDER]: (d) => {
    d.r(0, 0, 16, 16, "#9a9ab0");
    d.dith(0, 0, 16, 16, "#8a8aa0");
    d.tri(8, 1, 15, 14, "#57668a");
    d.tri(8, 1, 6, 4, "#fffaf0");
    d.r(1, 15, 14, 1, K);
  },
  [T.MUD]: (d) => {
    d.r(0, 0, 16, 16, "#6b7a3a");
    d.dith(0, 0, 16, 16, "#5a6b2e");
    d.r(4, 9, 3, 1, "#4a5a22");
  },
  [T.SWAMP_WATER]: (d) => {
    d.r(0, 0, 16, 16, "#2d5a4a");
    d.dith(0, 0, 16, 16, "#26503f");
    d.circ(5, 6, 2, "#3f9e46");
    d.r(5, 5, 1, 1, "#2d5a4a");
    d.r(11, 11, 2, 1, "#7ae0a0");
  },
  [T.METAL]: (d) => {
    d.r(0, 0, 16, 16, "#3a3e5a");
    d.r(0, 0, 16, 1, "#4a4f70");
    d.r(0, 0, 1, 16, "#4a4f70");
    d.r(2, 2, 1, 1, "#7a7fa0");
    d.r(13, 13, 1, 1, "#7a7fa0");
  },
  [T.METAL_WALL]: (d) => {
    d.r(0, 0, 16, 16, "#1a1238");
    d.r(1, 1, 14, 14, "#241a48");
    d.r(3, 4, 10, 2, "#7ae0ff");
    d.r(3, 9, 4, 2, "#ffd23f");
    d.r(9, 9, 4, 2, "#e8456b");
  },
  [T.TRACK]: (d) => {
    d.r(0, 0, 16, 16, "#c8503a");
    d.dith(0, 0, 16, 16, "#b8462f");
    d.r(0, 7, 16, 1, "#fffaf0");
  },
  [T.FIELD]: (d) => {
    d.r(0, 0, 16, 16, "#5cc04e");
    d.r(0, 0, 8, 16, "#4fae44");
  },
  [T.COBBLE]: (d) => {
    d.r(0, 0, 16, 16, "#e0d0b0");
    for (const [x, y] of [[1, 1], [8, 2], [4, 7], [11, 8], [1, 12], [8, 13]]) d.r(x, y, 5, 3, "#c8b898");
  },
  [T.HOUSE]: (d) => {
    d.r(0, 0, 16, 16, "#e8456b");
    d.r(0, 6, 16, 10, "#fffaf0");
    d.r(0, 5, 16, 1, "#a02a48");
    d.r(3, 8, 4, 4, "#bfe8ff");
    d.r(10, 9, 4, 7, "#8a5a2c");
    d.r(0, 15, 16, 1, K);
  },
  [T.WOOD_FLOOR]: (d) => {
    d.r(0, 0, 16, 16, "#b07840");
    for (let y = 3; y < 16; y += 4) d.r(0, y, 16, 1, "#8a5a2c");
    d.r(6, 0, 1, 3, "#8a5a2c");
    d.r(12, 4, 1, 3, "#8a5a2c");
  },
  [T.BOOKSHELF]: (d) => {
    d.r(0, 0, 16, 16, "#6b3e22");
    const cols = ["#e8456b", "#2a8fd6", "#ffd23f", "#2f9e6a", "#7a4cf0", "#ff8a2a"];
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 6; i++) d.r(1 + i * 2 + (row ? 1 : 0), 2 + row * 7, 2, 5, cols[(i + row * 2) % 6]);
      d.r(0, 7 + row * 7, 16, 1, "#4a2a14");
    }
  },
  [T.LIBRARY_DOOR]: (d) => {
    d.r(0, 0, 16, 16, "#6b3e22");
    d.r(3, 2, 10, 14, "#4a2a14");
    d.circ(8, 5, 4, "#4a2a14");
    d.r(4, 4, 8, 12, "#ffd23f");
    d.dith(4, 4, 8, 12, "#ffe680");
    d.r(10, 10, 1, 1, K);
  },
  [T.FENCE]: (d) => {
    d.r(0, 0, 16, 16, "#5cc04e");
    d.r(0, 6, 16, 2, "#fffaf0");
    d.r(0, 11, 16, 2, "#fffaf0");
    d.r(2, 4, 2, 11, "#fffaf0");
    d.r(12, 4, 2, 11, "#fffaf0");
  },
  [T.REEDS]: (d) => {
    d.r(0, 0, 16, 16, "#6b7a3a");
    for (const x of [2, 5, 9, 12]) {
      d.r(x, 3, 1, 12, "#3f6b2a");
      d.r(x, 2, 1, 3, "#8a5a2c");
    }
  },
  [T.CRATE]: (d) => {
    d.r(0, 0, 16, 16, "#3a3e5a");
    d.r(2, 2, 12, 12, "#c07a2a");
    d.r(2, 2, 12, 1, "#e09a4a");
    d.r(2, 7, 12, 1, "#8a5a2c");
    d.r(7, 2, 1, 12, "#8a5a2c");
  },
  [T.BENCH]: (d) => {
    d.r(0, 0, 16, 16, "#e0d0b0");
    d.r(1, 6, 14, 2, "#a0683a");
    d.r(1, 10, 14, 2, "#a0683a");
    d.r(2, 6, 1, 8, "#6b3e22");
    d.r(13, 6, 1, 8, "#6b3e22");
  },
};

export const TILE_COUNT = Object.keys(T).length;

/** One row of tiles, used as the Phaser tileset image. */
export function buildTileset(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = TILE_SIZE * TILE_COUNT;
  c.height = TILE_SIZE;
  const ctx = c.getContext("2d")!;
  for (let i = 0; i < TILE_COUNT; i++) {
    ctx.save();
    ctx.translate(i * TILE_SIZE, 0);
    ctx.beginPath();
    ctx.rect(0, 0, TILE_SIZE, TILE_SIZE);
    ctx.clip();
    PAINT[i](mk(ctx));
    ctx.restore();
  }
  return c;
}
