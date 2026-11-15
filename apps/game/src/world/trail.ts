// Builds the trail: one themed segment per place, a path through the middle, characters by the path.
import { T, TILE_SIZE } from "../art/tiles.ts";
import { STOPS, TREASURE_THEME, type Theme } from "../content/trail.ts";

export const SEG_W = 14;
export const TRAIL_H = 11;
export const PATH_Y = 6; // hero walks on this row (path is rows 6–7)

export interface TrailLayout {
  tiles: number[][];
  width: number;
  /** Tile x where the hero stands for each stop (same order as STOPS). */
  stopX: number[];
  /** Where each stop's speaker stands (Page stops have none: she walks with you). */
  npcAt: ({ x: number; y: number; sprite: string } | null)[];
  startX: number;
  chestX: number;
  /** Segment index → theme, for "you entered X" banners. */
  segThemes: Theme[];
  /** Stop index → segment index. */
  stopSeg: number[];
}

function seeded(n: number) {
  let s = n;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function buildTrail(): TrailLayout {
  // Consecutive stops that share a theme share a segment (e.g. Page's two questions at the library).
  const segThemes: Theme[] = [];
  const stopSeg: number[] = [];
  for (const s of STOPS) {
    if (segThemes[segThemes.length - 1] !== s.theme) segThemes.push(s.theme);
    stopSeg.push(segThemes.length - 1);
  }
  if (segThemes[segThemes.length - 1] !== TREASURE_THEME) segThemes.push(TREASURE_THEME);
  const width = segThemes.length * SEG_W;
  const rnd = seeded(11);
  const tiles: number[][] = Array.from({ length: TRAIL_H }, () => Array(width).fill(T.GRASS));

  segThemes.forEach((th, si) => {
    const x0 = si * SEG_W;
    for (let y = 0; y < TRAIL_H; y++)
      for (let x = x0; x < x0 + SEG_W; x++) {
        let t: number = th.ground;
        if (y === 0 || y === TRAIL_H - 1) t = th.edge;
        else if (y === PATH_Y || y === PATH_Y + 1) t = th.path;
        else if ((y <= 2 || y >= TRAIL_H - 2) && rnd() < 0.35) t = th.decor[Math.floor(rnd() * th.decor.length)];
        tiles[y][x] = t;
      }
  });

  // Great Library building at the start.
  for (let y = 1; y <= 3; y++) for (let x = 2; x <= 9; x++) tiles[y][x] = T.BOOKSHELF;
  tiles[3][5] = T.LIBRARY_DOOR;
  tiles[3][6] = T.LIBRARY_DOOR;
  for (let y = 4; y < PATH_Y; y++) for (let x = 5; x <= 6; x++) tiles[y][x] = T.PATH;

  const stopX = STOPS.map((_, i) => stopSeg[i] * SEG_W + 8);
  const npcAt = STOPS.map((s, i) => (s.speaker.sprite === "owl" ? null : { x: stopX[i] + 1, y: PATH_Y - 1, sprite: s.speaker.sprite }));
  // Keep the tiles around characters clear of decorations.
  for (const n of npcAt) if (n) for (let y = n.y - 2; y <= n.y; y++) for (let x = n.x - 1; x <= n.x + 1; x++) if (y > 0) tiles[y][x] = segThemes[Math.floor(x / SEG_W)].ground;

  const chestX = width - 4;
  return { tiles, width, stopX, npcAt, startX: 6, chestX, segThemes, stopSeg };
}

export const px = (tx: number, ty: number): [number, number] => [tx * TILE_SIZE + TILE_SIZE / 2, ty * TILE_SIZE + TILE_SIZE - 1];
