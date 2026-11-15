import Phaser from "phaser";
import { HEROES, ITEM_SPRITES, K, mk, NPC_SPRITES, spriteCanvas } from "../art/sprites.ts";
import { buildTileset } from "../art/tiles.ts";

/** Turns all code-drawn art into Phaser textures. No image files to download. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  create() {
    const add = (key: string, c: HTMLCanvasElement) => {
      if (!this.textures.exists(key)) this.textures.addCanvas(key, c);
    };
    add("tiles", buildTileset());
    for (const [k, s] of Object.entries(HEROES)) add(`hero_${k}`, spriteCanvas(s));
    for (const [k, s] of Object.entries(NPC_SPRITES)) add(`npc_${k}`, spriteCanvas(s));
    for (const [k, s] of Object.entries(ITEM_SPRITES)) add(`item_${k}`, spriteCanvas(s));

    // "!" bubble over NPCs you haven't talked to yet.
    const bang = document.createElement("canvas");
    bang.width = 7;
    bang.height = 9;
    const d = mk(bang.getContext("2d")!);
    d.r(0, 0, 7, 9, K);
    d.r(1, 1, 5, 7, "#ffd23f");
    d.r(3, 2, 1, 3, K);
    d.r(3, 6, 1, 1, K);
    add("bang", bang);

    // Tap target marker.
    const ring = document.createElement("canvas");
    ring.width = 16;
    ring.height = 16;
    const r = mk(ring.getContext("2d")!);
    r.r(3, 3, 10, 10, "#fffaf0");
    r.r(5, 5, 6, 6, "rgba(0,0,0,0)");
    ring.getContext("2d")!.clearRect(5, 5, 6, 6);
    add("marker", ring);

    this.scene.start("world", this.scene.settings.data);
  }
}
