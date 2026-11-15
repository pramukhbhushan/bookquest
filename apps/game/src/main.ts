import Phaser from "phaser";
// Fonts are bundled with the game, so kids' browsers never contact Google Fonts.
import "@fontsource/lexend/400.css";
import "@fontsource/lexend/700.css";
import "@fontsource/pixelify-sans/500.css";
import "@fontsource/pixelify-sans/700.css";
import "./ui/ui.css";
import { START } from "./content/world.ts";
import { GameController } from "./game.ts";
import { BootScene } from "./scenes/BootScene.ts";
import { WorldScene } from "./scenes/WorldScene.ts";
import { clearSave, loadSave, newSave } from "./systems/save.ts";
import { UI } from "./ui/ui.ts";

async function start() {
  const ui = new UI(document.getElementById("ui")!);
  const existing = await loadSave();
  const choice = await ui.title(Boolean(existing?.introDone));
  if (choice === "new" && existing) await clearSave();
  const save = choice === "continue" && existing ? existing : newSave(START);
  const controller = new GameController(save, ui);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#2f7a3a",
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    scene: [],
  });
  game.scene.add("world", WorldScene);
  game.scene.add("boot", BootScene, true, { game: controller });

  // Debug hook for automated tests only (no personal data in here).
  (window as unknown as { __bq: unknown }).__bq = { controller, game };
}

void start();
