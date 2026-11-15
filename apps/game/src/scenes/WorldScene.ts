import Phaser from "phaser";
import EasyStar from "easystarjs";
import { TILE_SIZE } from "../art/tiles.ts";
import { ITEMS, LIBRARY_DOOR, MAP_H, MAP_W, NPCS, zoneAt, type Item, type Npc, type Pt } from "../content/world.ts";
import { buildMap } from "../world/buildMap.ts";
import { sfx } from "../systems/audio.ts";
import type { GameController } from "../game.ts";

const STEP_MS = 140;
const DIRS: Pt[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export interface WorldData {
  game: GameController;
}

/** The overworld: map, movement (tap-to-walk + keyboard), NPCs, items, and Page following you. */
export class WorldScene extends Phaser.Scene {
  private game_!: GameController;
  private blocked!: boolean[][];
  private finder = new EasyStar.js();
  private player!: Phaser.GameObjects.Sprite;
  private owl!: Phaser.GameObjects.Sprite;
  private tile: Pt = [0, 0];
  private trail: Pt[] = [];
  private moving = false;
  private paused = false;
  private queue: Pt[] = [];
  private onArrive?: () => void;
  private itemSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private bangs = new Map<string, Phaser.GameObjects.Image>();
  private keys!: Record<"up" | "down" | "left" | "right" | "w" | "a" | "s" | "d" | "space" | "enter", Phaser.Input.Keyboard.Key>;
  private facing: Pt = [0, 1];

  constructor() {
    super("world");
  }

  init(data: WorldData) {
    this.game_ = data.game;
  }

  create() {
    const g = this.game_;
    const world = buildMap();
    this.blocked = world.blocked;
    for (const [x, y] of LIBRARY_DOOR) this.blocked[y][x] = true;

    const map = this.make.tilemap({ data: world.tiles, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tileset = map.addTilesetImage("tiles", "tiles", TILE_SIZE, TILE_SIZE, 0, 0)!;
    map.createLayer(0, tileset, 0, 0)!.setDepth(-1000);

    this.finder.setGrid(this.blocked.map((row) => row.map((b) => (b ? 1 : 0))));
    this.finder.setAcceptableTiles([0]);
    this.finder.enableSync();

    // Items not yet collected.
    for (const it of ITEMS) {
      if (g.save.items.includes(it.id)) continue;
      const s = this.add.sprite(...this.px(it.at, 2), `item_${it.sprite}`).setOrigin(0.5, 1);
      s.setDepth(this.px(it.at)[1]);
      this.tweens.add({ targets: s, y: s.y - 2, duration: 600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.itemSprites.set(it.id, s);
    }

    // NPCs.
    for (const n of NPCS) {
      const [x, y] = this.px(n.at);
      const s = this.add.sprite(x, y, `npc_${n.sprite}`).setOrigin(0.5, 1).setDepth(y);
      s.setInteractive({ useHandCursor: true });
      this.tweens.add({ targets: s, scaleY: 0.94, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      if (!g.save.talked[n.id]) {
        const b = this.add.image(x, y - s.height - 3, "bang").setOrigin(0.5, 1).setDepth(10_000);
        this.tweens.add({ targets: b, y: b.y - 3, duration: 400, yoyo: true, repeat: -1 });
        this.bangs.set(n.id, b);
      }
    }

    // Player + Page.
    this.tile = [...g.save.pos] as Pt;
    this.player = this.add.sprite(...this.px(this.tile), `hero_${g.save.character ?? "pip"}`).setOrigin(0.5, 1);
    const owlStart = this.freeNeighbor(this.tile) ?? this.tile;
    this.owl = this.add.sprite(...this.px(owlStart), "npc_owl").setOrigin(0.5, 1);
    this.trail = [owlStart, this.tile];
    this.syncDepth();

    // Camera.
    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_W * TILE_SIZE, MAP_H * TILE_SIZE);
    cam.startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    this.fitZoom();
    this.scale.on("resize", () => this.fitZoom());

    // Input.
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.onTap(p));
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys({
      up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", w: "W", a: "A", s: "S", d: "D", space: "SPACE", enter: "ENTER",
    }) as typeof this.keys;
    kb.on("keydown-SPACE", () => this.interactFacing());
    kb.on("keydown-ENTER", () => this.interactFacing());

    g.attachWorld(this);
  }

  update(_t: number, dt: number) {
    this.game_.tracker.tick(dt);
    if (this.moving || this.game_.ui.busy) return;
    if (this.paused) {
      this.paused = false;
      this.nextStep();
      return;
    }
    const k = this.keys;
    let dir: Pt | null = null;
    if (k.left.isDown || k.a.isDown) dir = [-1, 0];
    else if (k.right.isDown || k.d.isDown) dir = [1, 0];
    else if (k.up.isDown || k.w.isDown) dir = [0, -1];
    else if (k.down.isDown || k.s.isDown) dir = [0, 1];
    if (dir) {
      this.game_.tracker.input();
      this.queue = [];
      this.paused = false;
      this.onArrive = undefined;
      const nx = this.tile[0] + dir[0];
      const ny = this.tile[1] + dir[1];
      this.facing = dir;
      if (this.walkable(nx, ny)) this.stepTo([nx, ny]);
      else {
        this.player.setFlipX(dir[0] < 0 || (dir[0] === 0 && this.player.flipX));
      }
    }
  }

  // ---------- public, used by GameController ----------

  setCharacter(id: string) {
    this.player.setTexture(`hero_${id}`);
  }

  removeItem(id: string) {
    const s = this.itemSprites.get(id);
    if (!s) return;
    this.itemSprites.delete(id);
    this.tweens.add({ targets: s, y: s.y - 14, alpha: 0, duration: 350, onComplete: () => s.destroy() });
  }

  clearBang(npcId: string) {
    this.bangs.get(npcId)?.destroy();
    this.bangs.delete(npcId);
  }

  get playerTile(): Pt {
    return this.tile;
  }

  // ---------- movement ----------

  private px([x, y]: Pt, lift = 0): [number, number] {
    return [x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE + TILE_SIZE - 1 - lift];
  }

  private walkable(x: number, y: number) {
    return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && !this.blocked[y][x];
  }

  private freeNeighbor([x, y]: Pt, prefer?: Pt): Pt | undefined {
    const opts = DIRS.map(([dx, dy]) => [x + dx, y + dy] as Pt).filter(([nx, ny]) => this.walkable(nx, ny));
    if (prefer) opts.sort((a, b) => Math.abs(a[0] - prefer[0]) + Math.abs(a[1] - prefer[1]) - (Math.abs(b[0] - prefer[0]) + Math.abs(b[1] - prefer[1])));
    return opts[0];
  }

  private fitZoom() {
    const { width, height } = this.scale.gameSize;
    const z = Math.max(2, Math.min(5, Math.floor(Math.min(width / (TILE_SIZE * 16), height / (TILE_SIZE * 10)))));
    this.cameras.main.setZoom(z);
  }

  private findPath(to: Pt): Pt[] | null {
    let out: Pt[] | null = null;
    this.finder.findPath(this.tile[0], this.tile[1], to[0], to[1], (p) => {
      out = p ? p.map((n) => [n.x, n.y] as Pt) : null;
    });
    this.finder.calculate();
    return out;
  }

  private walkPath(path: Pt[], onArrive?: () => void) {
    this.paused = false;
    this.queue = path.slice(1);
    this.onArrive = onArrive;
    if (!this.moving) this.nextStep();
  }

  private nextStep() {
    const n = this.queue.shift();
    if (!n) {
      const cb = this.onArrive;
      this.onArrive = undefined;
      cb?.();
      return;
    }
    this.stepTo(n);
  }

  private stepTo(n: Pt) {
    const dx = n[0] - this.tile[0];
    const dy = n[1] - this.tile[1];
    this.facing = [dx, dy];
    if (dx !== 0) this.player.setFlipX(dx < 0);
    this.moving = true;
    const [x, y] = this.px(n);
    this.tweens.add({ targets: this.player, x, y, duration: STEP_MS });
    this.tweens.add({ targets: this.player, scaleY: 0.92, duration: STEP_MS / 2, yoyo: true });
    // Page follows one step behind.
    const owlTo = this.tile;
    this.trail.push(n);
    if (this.trail.length > 3) this.trail.shift();
    const [ox, oy] = this.px(owlTo);
    this.owl.setFlipX(ox < this.owl.x);
    this.tweens.add({ targets: this.owl, x: ox, y: oy - 1, duration: STEP_MS });
    this.time.delayedCall(STEP_MS, () => {
      this.tile = n;
      this.moving = false;
      this.syncDepth();
      this.game_.onStep(n, zoneAt(n[0], n[1]));
      // A dialog popped up (zone welcome, item): finish the walk after it closes.
      if (this.game_.ui.busy) {
        this.paused = true;
        return;
      }
      this.nextStep();
    });
  }

  private syncDepth() {
    this.player.setDepth(this.player.y + 0.5);
    this.owl.setDepth(this.owl.y);
  }

  // ---------- taps & interaction ----------

  private onTap(p: Phaser.Input.Pointer) {
    const g = this.game_;
    if (g.ui.busy) return;
    g.tracker.input();
    const tx = Math.floor(p.worldX / TILE_SIZE);
    const ty = Math.floor(p.worldY / TILE_SIZE);
    // Generous tap area for small fingers: anywhere in the 3×3 tiles around an NPC (plus the tile over its head).
    const npc = NPCS.filter((n) => Math.abs(n.at[0] - tx) <= 1 && ty >= n.at[1] - 2 && ty <= n.at[1] + 1).sort(
      (a, b) => Math.abs(a.at[0] - tx) + Math.abs(a.at[1] - ty) - (Math.abs(b.at[0] - tx) + Math.abs(b.at[1] - ty)),
    )[0];
    if (npc) return this.approach(npc.at, () => g.talkTo(npc));
    if (LIBRARY_DOOR.some(([x, y]) => x === tx && y === ty)) return this.approach([tx, ty], () => g.libraryDoor());
    if (!this.walkable(tx, ty)) {
      sfx.bump();
      return;
    }
    const path = this.findPath([tx, ty]);
    if (!path) {
      sfx.bump();
      return;
    }
    this.showMarker([tx, ty]);
    this.walkPath(path);
  }

  private approach(target: Pt, then: () => void) {
    const adj = DIRS.some(([dx, dy]) => this.tile[0] + dx === target[0] && this.tile[1] + dy === target[1]);
    if (adj) return then();
    const dest = this.freeNeighbor(target, this.tile);
    if (!dest) return;
    const path = this.findPath(dest);
    if (!path) return sfx.bump();
    this.showMarker(dest);
    this.walkPath(path, then);
  }

  private interactFacing() {
    if (this.game_.ui.busy || this.moving) return;
    const fx = this.tile[0] + this.facing[0];
    const fy = this.tile[1] + this.facing[1];
    const near = (n: { at: Pt }) => DIRS.some(([dx, dy]) => this.tile[0] + dx === n.at[0] && this.tile[1] + dy === n.at[1]);
    const npc: Npc | undefined = NPCS.find((n) => n.at[0] === fx && n.at[1] === fy) ?? NPCS.find(near);
    if (npc) return this.game_.talkTo(npc);
    if (LIBRARY_DOOR.some(([x, y]) => Math.abs(x - this.tile[0]) + Math.abs(y - this.tile[1]) === 1)) this.game_.libraryDoor();
  }

  private showMarker(t: Pt) {
    const [x, y] = this.px(t);
    const m = this.add.image(x, y - 7, "marker").setDepth(-500).setAlpha(0.9);
    this.tweens.add({ targets: m, alpha: 0, scale: 0.5, duration: 500, onComplete: () => m.destroy() });
  }

  itemAt([x, y]: Pt): Item | undefined {
    return ITEMS.find((i) => i.at[0] === x && i.at[1] === y && this.itemSprites.has(i.id));
  }
}
