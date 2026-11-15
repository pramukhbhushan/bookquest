import Phaser from "phaser";
import { TILE_SIZE } from "../art/tiles.ts";
import { buildTrail, PATH_Y, px, TRAIL_H, type TrailLayout } from "../world/trail.ts";
import { sfx } from "../systems/audio.ts";
import type { GameController } from "../game.ts";

const TILES_PER_SEC = 9;

/** Side-scrolling quest trail. The hero walks itself from stop to stop; the kid only taps pictures. */
export class TrailScene extends Phaser.Scene {
  layout!: TrailLayout;
  private ctl!: GameController;
  private hero!: Phaser.GameObjects.Sprite;
  private hat!: Phaser.GameObjects.Image;
  private owl!: Phaser.GameObjects.Sprite;
  private chest!: Phaser.GameObjects.Sprite;
  private heroX = 0;
  private bob?: Phaser.Tweens.Tween;

  constructor() {
    super("trail");
  }

  init(data: { game: GameController }) {
    this.ctl = data.game;
  }

  create() {
    this.layout = buildTrail();
    const L = this.layout;
    const map = this.make.tilemap({ data: L.tiles, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const ts = map.addTilesetImage("tiles", "tiles", TILE_SIZE, TILE_SIZE, 0, 0)!;
    map.createLayer(0, ts, 0, 0)!.setDepth(-1000);

    for (const n of L.npcAt) {
      if (!n) continue;
      const s = this.add.sprite(...px(n.x, n.y), `npc_${n.sprite}`).setOrigin(0.5, 1).setDepth(n.y);
      this.tweens.add({ targets: s, scaleY: 0.94, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
    this.chest = this.add.sprite(...px(L.chestX, PATH_Y), "chest_closed").setOrigin(0.5, 1).setDepth(PATH_Y);
    this.chest.setInteractive({ useHandCursor: true });
    this.chest.on("pointerdown", () => this.ctl.onChestTap());

    this.heroX = L.startX;
    this.hero = this.add.sprite(...px(this.heroX, PATH_Y + 1), `hero_${this.ctl.save.character ?? "pip"}`).setOrigin(0.5, 1).setDepth(50);
    this.hat = this.add.image(0, 0, "tiles").setOrigin(0.5, 1).setDepth(51).setVisible(false);
    this.owl = this.add.sprite(...px(this.heroX - 1, PATH_Y), "npc_owl").setOrigin(0.5, 1).setDepth(49);
    this.tweens.add({ targets: this.owl, y: this.owl.y - 3, duration: 500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.setHat(this.ctl.save.hat);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, L.width * TILE_SIZE, TRAIL_H * TILE_SIZE);
    cam.setRoundPixels(true);
    cam.startFollow(this.hero, true, 0.12, 0.12);
    this.fit();
    this.scale.on("resize", () => this.fit());
    this.ctl.attachTrail(this);
  }

  update() {
    this.hat.setPosition(this.hero.x - (this.hero.flipX ? 1 : 0), this.hero.y - this.hero.displayHeight + 3);
    this.owl.x = Phaser.Math.Linear(this.owl.x, this.hero.x - 14, 0.15);
  }

  /** Camera shows the trail strip just under the HUD; the dialog sits below. */
  private fit() {
    const { width, height } = this.scale.gameSize;
    const hud = this.ctl.ui.hudHeight();
    const stripPx = TRAIL_H * TILE_SIZE;
    const zoom = Math.max(2, Math.min(5, Math.floor(Math.min(width / (TILE_SIZE * 11), (height * 0.5) / stripPx))));
    const cam = this.cameras.main;
    cam.setZoom(zoom);
    cam.setViewport(0, hud, width, Math.min(stripPx * zoom, height - hud));
  }

  setCharacter(id: string) {
    this.hero.setTexture(`hero_${id}`);
  }

  setHat(id: string | undefined) {
    if (!id) return void this.hat.setVisible(false);
    this.hat.setTexture(`hat_${id}`).setVisible(true);
  }

  /** Walk along the path to tile x. Resolves on arrival. */
  walkTo(tx: number): Promise<void> {
    const dist = Math.abs(tx - this.heroX);
    if (dist === 0) return Promise.resolve();
    this.hero.setFlipX(tx < this.heroX);
    this.bob?.stop();
    this.bob = this.tweens.add({ targets: this.hero, scaleY: 0.9, duration: 110, yoyo: true, repeat: -1 });
    const steps = this.time.addEvent({ delay: 160, loop: true, callback: () => sfx.step() });
    return new Promise((resolve) => {
      this.tweens.add({
        targets: this.hero,
        x: px(tx, 0)[0],
        duration: (dist / TILES_PER_SEC) * 1000,
        ease: "Sine.inOut",
        onUpdate: () => this.ctl.onWalkProgress(Math.floor(this.hero.x / TILE_SIZE)),
        onComplete: () => {
          steps.remove();
          this.bob?.stop();
          this.hero.setScale(1);
          this.heroX = tx;
          resolve();
        },
      });
    });
  }

  openChest() {
    this.chest.setTexture("chest_open");
    this.tweens.add({ targets: this.chest, scale: 1.3, duration: 180, yoyo: true });
    const cam = this.cameras.main;
    cam.flash(250, 255, 240, 180);
    for (let i = 0; i < 14; i++) {
      const star = this.add.image(this.chest.x, this.chest.y - 10, "item_star").setDepth(100).setScale(0.6);
      this.tweens.add({
        targets: star,
        x: star.x + Phaser.Math.Between(-40, 40),
        y: star.y - Phaser.Math.Between(20, 50),
        alpha: 0,
        duration: 900,
        ease: "Cubic.out",
        onComplete: () => star.destroy(),
      });
    }
  }

  resetChest() {
    this.chest.setTexture("chest_closed");
  }

  get chestTileX() {
    return this.layout.chestX - 2;
  }
}
