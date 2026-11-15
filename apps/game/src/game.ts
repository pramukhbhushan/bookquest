// Story flow: intro, quests, conversations, compass reactions. Scenes handle movement; this handles meaning.
import { GENRE_INFO, type Genre, type GameEvent, type SignalProfile } from "@bookquest/recs";
import { CHARACTERS, GRADE_OPTIONS, STAR_IDS, zoneById, optionLabel, type CharacterId, type Npc, type Pt } from "./content/world.ts";
import { sfx } from "./systems/audio.ts";
import { writeSave, type SaveData } from "./systems/save.ts";
import { Tracker } from "./systems/tracker.ts";
import type { Speaker, UI } from "./ui/ui.ts";
import type { WorldScene } from "./scenes/WorldScene.ts";

export const PAGE: Speaker = { name: "Page the Owl", sprite: "owl" };
const GRADE_LABELS = ["K – 1st grade", "2nd – 3rd grade", "4th – 5th grade"];

export class GameController {
  save: SaveData;
  ui: UI;
  tracker: Tracker;
  world?: WorldScene;
  private lastTop: Genre | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(save: SaveData, ui: UI) {
    this.save = save;
    this.ui = ui;
    this.tracker = new Tracker(save, () => this.persist(), (p, e) => this.onProfile(p, e));
    this.lastTop = this.tracker.profile.topGenres[0];
    ui.mountHud(STAR_IDS.length);
    ui.setStars(this.starCount(), STAR_IDS.length);
    ui.setCompass(this.lastTop);
    ui.onCompassTap = () => void this.explainCompass();
  }

  persist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void writeSave(this.save), 800);
  }

  starCount() {
    return STAR_IDS.filter((id) => this.save.items.includes(id)).length;
  }

  attachWorld(w: WorldScene) {
    this.world = w;
    this.tracker.setZone("hub");
    if (!this.save.introDone) void this.intro();
  }

  // ---------- intro: makes the "why am I picking pictures?" reason part of the story ----------
  private async intro() {
    await this.ui.talk(PAGE, [
      "Hoo-hoo! Hello there! I'm Page, the library owl.",
      "Oh no… all the books in the Great Library flew away into the Story Lands!",
      "This is my Story Compass. Every place you explore and every choice you make helps it learn what stories YOU love.",
    ]);
    const who = await this.ui.talk(PAGE, ["First, who will you be?"], CHARACTERS.map((c) => ({ id: c, label: optionLabel(c), art: c })));
    const character = who.choice as CharacterId;
    this.save.character = character;
    this.world?.setCharacter(character);
    this.tracker.log("character_pick", { character_id: character });

    const size = await this.ui.talk(PAGE, ["Which grade are you in? Then I can find books that are just your size."],
      GRADE_OPTIONS.map((g, i) => ({ id: String(i), label: GRADE_LABELS[i], art: g })));
    this.save.grade = Number(size.choice) as 0 | 1 | 2;

    await this.ui.talk(PAGE, [
      "Let's find a Story Star in every land! There are five.",
      "Tap where you want to walk. Tap a friend to talk to them!",
    ]);
    this.tracker.log("quest_accept", { quest_id: "story_stars" });
    this.save.introDone = true;
    this.persist();
  }

  // ---------- world callbacks ----------
  onStep(tile: Pt, zone: string) {
    this.save.pos = tile;
    this.tracker.input();
    this.tracker.setZone(zone);
    const z = zoneById.get(zone);
    if (z && !this.save.welcomed.includes(zone)) {
      this.save.welcomed.push(zone);
      this.ui.toast(z.name, z.color);
      void this.ui.talk(PAGE, [z.welcome]);
    }
    const item = this.world?.itemAt(tile);
    if (item) void this.pickUp(item.id, item.line);
    this.persist();
  }

  private async pickUp(id: string, line: string) {
    this.save.items.push(id);
    this.world?.removeItem(id);
    const isStar = STAR_IDS.includes(id);
    if (isStar) {
      sfx.star();
      this.ui.setStars(this.starCount(), STAR_IDS.length);
    } else sfx.pick();
    const before = this.lastTop;
    this.tracker.log("item_pickup", { item_id: id });
    const lines = [line];
    if (isStar) {
      const n = this.starCount();
      lines.push(n === STAR_IDS.length ? "That's all five! Let's go back to the Great Library!" : `${n} of ${STAR_IDS.length} Story Stars!`);
    }
    await this.ui.talk(PAGE, lines);
    await this.reactToCompass(before);
  }

  async talkTo(npc: Npc) {
    if (this.ui.busy) return;
    const who = { name: npc.name, sprite: npc.sprite };
    if (this.save.talked[npc.id]) {
      await this.ui.talk(who, [npc.again]);
      return;
    }
    const before = this.lastTop;
    this.tracker.log("npc_talk", { npc_id: npc.id });
    const res = await this.ui.talk(who, [npc.greet, npc.prompt], npc.options.map((o) => ({ id: o, label: optionLabel(o), art: o })));
    if (res.listened) this.tracker.log("npc_listen_complete", { npc_id: npc.id });
    this.tracker.log("dialogue_choice", { npc_id: npc.id, prompt_id: `${npc.id}_q1`, option_id: res.choice!, options_shown: npc.options });
    this.save.talked[npc.id] = res.choice!;
    this.world?.clearBang(npc.id);
    this.persist();
    await this.ui.talk(who, [npc.thanks]);
    await this.reactToCompass(before);
  }

  async libraryDoor() {
    if (this.ui.busy) return;
    const n = this.starCount();
    if (n < STAR_IDS.length) {
      await this.ui.talk(PAGE, [`The library door is locked. We need all ${STAR_IDS.length} Story Stars! We have ${n}.`]);
      return;
    }
    // Sprint 3 replaces this with the treasure chest + book loot.
    await this.ui.talk(PAGE, ["The Story Stars are glowing! The Great Library's treasure chest is almost ready…", "Come back soon to open it together!"]);
  }

  // ---------- Story Compass ----------
  private onProfile(p: SignalProfile, _e: GameEvent) {
    const top = p.topGenres[0];
    const changed = top !== this.lastTop;
    this.ui.setCompass(top, changed);
    this.lastTop = top;
  }

  /** After a meaningful choice, Page says out loud what the compass learned. */
  private async reactToCompass(before: Genre | undefined) {
    const now = this.lastTop;
    if (!now || now === before) return;
    await this.ui.talk(PAGE, [`Ooh! My Story Compass is glowing. I think you like ${GENRE_INFO[now].name.toLowerCase()} stories!`]);
  }

  private async explainCompass() {
    if (this.ui.busy) return;
    const top = this.tracker.profile.topGenres.slice(0, 3).map((g) => GENRE_INFO[g].name.toLowerCase());
    const lines = top.length
      ? [`My Story Compass points to ${top[0]} stories!`, ...(top.length > 1 ? [`It also likes ${top.slice(1).join(" and ")}.`] : []), "Keep exploring, and it will learn even more!"]
      : ["My Story Compass is still learning! Explore and make choices, and it will point to the stories you love."];
    await this.ui.talk(PAGE, lines);
  }
}

