import Phaser from "phaser";
import { CHEST_SPRITES, HAT_SPRITES, HEROES, ITEM_SPRITES, NPC_SPRITES, spriteCanvas } from "../art/sprites.ts";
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
    for (const [k, s] of Object.entries(CHEST_SPRITES)) add(`chest_${k}`, spriteCanvas(s));
    for (const [k, s] of Object.entries(HAT_SPRITES)) add(`hat_${k}`, spriteCanvas(s));

    this.scene.start("trail", this.scene.settings.data);
  }
}
