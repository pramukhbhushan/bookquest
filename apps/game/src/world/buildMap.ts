// Builds the tile grid from content/world.ts. Deterministic: same content → same map.
import { T, WALKABLE } from "../art/tiles.ts";
import { HUB, inRect, ITEMS, LIBRARY, LIBRARY_DOOR, MAP_H, MAP_W, NPCS, START, ZONES, type Pt, type Rect } from "../content/world.ts";

export interface WorldMap {
  tiles: number[][];
  /** true = blocked for walking (tiles + NPCs + door). */
  blocked: boolean[][];
}

function seeded(n: number) {
  let s = n;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function fill(tiles: number[][], r: Rect, t: number) {
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) tiles[y][x] = t;
}

function isBorder(r: Rect, x: number, y: number) {
  return x === r.x || y === r.y || x === r.x + r.w - 1 || y === r.y + r.h - 1;
}

export function buildMap(): WorldMap {
  const rnd = seeded(7);
  const tiles: number[][] = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(T.TREE));

  // Forest clearings for texture.
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (rnd() < 0.08) tiles[y][x] = T.GRASS;

  // Hub meadow + library.
  fill(tiles, HUB, T.GRASS);
  for (let y = HUB.y; y < HUB.y + HUB.h; y++) for (let x = HUB.x; x < HUB.x + HUB.w; x++) if (rnd() < 0.12) tiles[y][x] = T.GRASS_FLOWERS;
  fill(tiles, LIBRARY, T.BOOKSHELF);
  for (const [x, y] of LIBRARY_DOOR) tiles[y][x] = T.LIBRARY_DOOR;

  // Zones: ground, optional ring, border.
  for (const z of ZONES) {
    const r = z.rect;
    fill(tiles, r, z.ground);
    if (z.ring) {
      const inner = { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 };
      for (let y = inner.y; y < inner.y + inner.h; y++)
        for (let x = inner.x; x < inner.x + inner.w; x++) if (isBorder(inner, x, y)) tiles[y][x] = z.ring;
    }
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (isBorder(r, x, y)) tiles[y][x] = z.border;
  }

  // Paths (2 wide). Outside zones → PATH; on a zone border → that zone's ground (an opening).
  const pathCells = new Set<string>();
  for (const z of ZONES) {
    for (let i = 0; i + 1 < z.path.length; i++) {
      const [ax, ay] = z.path[i];
      const [bx, by] = z.path[i + 1];
      const dx = Math.sign(bx - ax);
      const dy = Math.sign(by - ay);
      let x = ax;
      let y = ay;
      for (;;) {
        for (const [px, py] of dx !== 0 ? [[x, y], [x, y + 1]] : [[x, y], [x + 1, y]]) {
          pathCells.add(`${px},${py}`);
          const owner = ZONES.find((zz) => inRect(zz.rect, px, py));
          if (owner) {
            if (isBorder(owner.rect, px, py)) tiles[py][px] = owner.ground;
          } else if (!inRect(LIBRARY, px, py)) tiles[py][px] = T.PATH;
        }
        if (x === bx && y === by) break;
        x += dx;
        y += dy;
      }
    }
  }

  // Keep-clear spots: NPCs, items, start, and their neighbors.
  const keepClear = new Set<string>();
  const spots: Pt[] = [START, ...NPCS.map((n) => n.at), ...ITEMS.map((i) => i.at)];
  for (const [sx, sy] of spots) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) keepClear.add(`${sx + dx},${sy + dy}`);

  // Scatter decorations inside zones; undo them if they cut anything off.
  const scattered: Pt[] = [];
  for (const z of ZONES) {
    if (z.scatter === undefined) continue;
    const r = z.rect;
    for (let y = r.y + 2; y < r.y + r.h - 2; y++)
      for (let x = r.x + 2; x < r.x + r.w - 2; x++) {
        const k = `${x},${y}`;
        if (rnd() < 0.07 && !keepClear.has(k) && !pathCells.has(k)) {
          tiles[y][x] = z.scatter;
          scattered.push([x, y]);
        }
      }
  }

  const blocked = computeBlocked(tiles);
  if (!allReachable(blocked)) {
    for (const [x, y] of scattered) tiles[y][x] = ZONES.find((z) => inRect(z.rect, x, y))!.ground;
    return { tiles, blocked: computeBlocked(tiles) };
  }
  return { tiles, blocked };
}

function computeBlocked(tiles: number[][]): boolean[][] {
  const b = tiles.map((row) => row.map((t) => !WALKABLE.has(t)));
  for (const n of NPCS) b[n.at[1]][n.at[0]] = true;
  return b;
}

/** Every NPC (a neighbor of it), item, and the library door can be reached from START. */
export function allReachable(blocked: boolean[][]): boolean {
  const seen = new Set<string>([`${START[0]},${START[1]}`]);
  const q: Pt[] = [START];
  while (q.length) {
    const [x, y] = q.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const k = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || seen.has(k) || blocked[ny][nx]) continue;
      seen.add(k);
      q.push([nx, ny]);
    }
  }
  const nearReach = ([x, y]: Pt) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`));
  return (
    NPCS.every((n) => nearReach(n.at)) &&
    ITEMS.every((i) => seen.has(`${i.at[0]},${i.at[1]}`)) &&
    LIBRARY_DOOR.some((d) => nearReach(d))
  );
}
