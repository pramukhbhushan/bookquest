import Phaser from "phaser";
// Fonts are bundled with the game, so kids' browsers never contact Google Fonts.
import "@fontsource/lexend/400.css";
import "@fontsource/lexend/700.css";
import "@fontsource/pixelify-sans/500.css";
import "@fontsource/pixelify-sans/700.css";
import "./ui/ui.css";
import { GameController } from "./game.ts";
import { BootScene } from "./scenes/BootScene.ts";
import { TrailScene } from "./scenes/TrailScene.ts";
import { clearSave, loadSave, newSave } from "./systems/save.ts";
import { UI } from "./ui/ui.ts";

async function start() {
  const ui = new UI(document.getElementById("ui")!);
  const existing = await loadSave();
  const returning = Boolean(existing?.character);
  const choice = await ui.title(returning);
  if (choice === "new" && existing) await clearSave();
  const save = choice === "play" && existing ? existing : newSave();
  const controller = new GameController(save, ui);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#4ea6f2",
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    scene: [],
  });
  game.scene.add("trail", TrailScene);
  game.scene.add("boot", BootScene, true, { game: controller });

  // Debug hook for automated tests only (no personal data in here).
  (window as unknown as { __bq: unknown }).__bq = { controller, game };
}

void start();
