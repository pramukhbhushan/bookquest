// Story flow for the quest trail: 8 picture questions → treasure chest → backpack, ratings, hats.
import { GENRE_INFO, type LootItem, type LootSlot } from "@bookquest/recs";
import { HAT_ORDER } from "./art/sprites.ts";
import { coverUrl, STOPS } from "./content/trail.ts";
import { bookById, libraryShelves, shelfBooks, storyTypes, treasure } from "./picks.ts";
import type { TrailScene } from "./scenes/TrailScene.ts";
import { say, sfx } from "./systems/audio.ts";
import { writeSave, type RatingValue, type SaveData } from "./systems/save.ts";
import { Tracker } from "./systems/tracker.ts";
import { SEG_W } from "./world/trail.ts";
import type { ShelfBook, UI } from "./ui/ui.ts";

export const PAGE = { name: "Page the Owl", sprite: "owl" };
const N = STOPS.length;

export class GameController {
  save: SaveData;
  ui: UI;
  tracker: Tracker;
  trail?: TrailScene;
  private loot: LootItem[] = [];
  private swappedOut: string[] = [];
  private lastSeg = 0;
  private waitingForChest = false;
  /** Bumped on every restart; an interrupted quest sees a different id and stops. */
  private questId = 0;
  private chestOpen = false;
  /** Page greets returning players once per visit, not on every restart. */
  private greeted = false;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(save: SaveData, ui: UI) {
    this.save = save;
    this.ui = ui;
    this.tracker = new Tracker(save, () => this.persist());
    ui.mountHud(N);
    ui.setBackpackCount(save.backpack.length);
    ui.onBackpack = () => void this.openBackpack();
    ui.onLibrary = () => void this.openLibrary();
    ui.onPlayAgain = () => void this.requestPlayAgain();
  }

  persist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void writeSave(this.save), 500);
  }

  attachTrail(t: TrailScene) {
    this.trail = t;
    this.lastSeg = 0;
    void this.runQuest();
  }

  private answered() {
    return STOPS.filter((s) => this.save.answers[s.id]).length;
  }

  private progress() {
    const done = this.answered();
    this.ui.setProgress(done, done < N ? `Treasure meter · stop ${done + 1} of ${N}` : "Treasure time!");
    return done;
  }

  // ---------- the quest ----------
  private async runQuest() {
    const id = ++this.questId;
    const stale = () => id !== this.questId;
    this.chestOpen = false;
    const s = this.save;
    const returning = Boolean(s.character && s.grade !== undefined);
    // A new quest keeps who you are and your grade; the story questions are asked fresh.
    s.answers = returning ? { hero: s.character!, grade: `grade${s.grade}` } : {};
    if (returning) this.trail!.setCharacter(s.character!);
    this.progress();
    this.ui.setLibraryVisible(false); // the library opens after the chest, so the quest stays short

    // "Welcome back / did you read…?" only when coming back later, not on a restart in the same visit.
    const greet = returning && !this.greeted;
    this.greeted = true;
    if (greet) {
      const unrated = s.backpack.filter((b) => !s.ratings[b]);
      if (unrated.length) {
        await this.ui.talk(PAGE, ["Welcome back! Did you read any of your treasure books? Tell me in your backpack, and earn a hat!"]);
        await this.openBackpack();
      } else {
        await this.ui.talk(PAGE, ["Welcome back! Let's find even more books!"]);
      }
      if (stale()) return;
    }

    for (const [i, stop] of STOPS.entries()) {
      if (s.answers[stop.id]) continue;
      await this.trail!.walkTo(this.trail!.layout.stopX[i]);
      if (stale()) return;
      const res = await this.ui.talk(
        stop.speaker,
        [stop.line],
        stop.options.map((o) => ({ id: o.id, label: o.label, sub: o.sub, art: o.id })),
      );
      if (stale() || !res.choice) return;
      const choice = res.choice;
      s.answers[stop.id] = choice;
      if (stop.kind === "character") {
        s.character = choice;
        this.trail!.setCharacter(choice);
        this.tracker.log("character_pick", { character_id: choice });
      } else if (stop.kind === "grade") {
        s.grade = Number(choice.replace("grade", "")) as 0 | 1 | 2;
      }
      this.tracker.log("dialogue_choice", { prompt_id: stop.id, option_id: choice, options_shown: stop.options.map((o) => o.id) }, stop.theme.name);
      this.progress();
      this.ui.celebrate();
      sfx.star();
      this.persist();
    }

    this.tracker.log("quest_complete", { quest_id: "treasure_trail" });
    await this.trail!.walkTo(this.trail!.chestTileX);
    if (stale()) return;
    this.waitingForChest = true;
    void say("You filled the treasure meter! Tap the chest!");
    await this.ui.prompt("✨ Tap the chest! ✨");
    this.waitingForChest = false;
    if (stale()) return;
    this.openTreasure();
  }

  /** 🔄 in the HUD: restart any time. Mid-quest, Page checks first so a stray tap doesn't lose progress. */
  private async requestPlayAgain() {
    const base = this.save.character ? 2 : 0;
    const midQuest = !this.chestOpen && this.answered() > base;
    if (midQuest && !(await this.ui.confirm(PAGE, "Start a new quest? Your treasure meter will start over."))) return;
    this.playAgain();
  }

  /** Banner when the hero walks into a new place. */
  onWalkProgress(tileX: number) {
    const seg = Math.floor(tileX / SEG_W);
    if (seg === this.lastSeg) return;
    this.lastSeg = seg;
    const th = this.trail?.layout.segThemes[seg];
    if (th) this.ui.toast(th.name, th.color);
  }

  onChestTap() {
    if (this.waitingForChest) this.ui.clearPrompt();
  }

  // ---------- treasure chest ----------
  private openTreasure() {
    const s = this.save;
    this.chestOpen = true;
    this.trail!.openChest();
    sfx.star();
    this.loot = treasure(s);
    this.swappedOut = [];
    this.tracker.log("chest_open", { book_ids: this.loot.map((l) => l.book.id), slot_types: this.loot.map((l) => l.slot) });
    s.chests.push({ bookIds: this.loot.map((l) => l.book.id), genres: this.loot.map((l) => l.book.genre) });
    s.quests += 1;
    this.persist();
    const golden = this.loot[0]?.book;
    if (golden) void say(`Your Golden Book is ${golden.title}! ${golden.reason}.`);
    this.ui.showLoot(this.loot, storyTypes(s), {
      isSaved: (id) => s.backpack.includes(id),
      onInspect: (slot) => {
        const b = this.item(slot)?.book;
        if (!b) return;
        void say(`${b.title}, by ${b.author}. ${b.reason}.`);
        this.tracker.log("book_inspect", { book_id: b.id, slot });
      },
      onSave: (slot) => {
        const b = this.item(slot)?.book;
        if (!b || s.backpack.includes(b.id)) return;
        s.backpack.push(b.id);
        sfx.pick();
        this.ui.setBackpackCount(s.backpack.length);
        this.tracker.log("book_save", { book_id: b.id, slot });
      },
      onSwap: (slot) => this.swap(slot),
      onPlayAgain: () => this.playAgain(),
      onBackpack: () => void this.openBackpack(),
      onLibrary: () => void this.openLibrary(),
      onClose: () => {
        void say("Check out the books in your library!");
        this.ui.showAfterChest({ onLibrary: () => void this.openLibrary(), onPlayAgain: () => this.playAgain() });
      },
    });
    this.ui.setLibraryVisible(true);
  }

  private playAgain() {
    this.questId++; // stop any quest still in progress
    this.waitingForChest = false;
    this.ui.reset();
    this.trail!.scene.restart({ game: this });
  }

  // ---------- the Great Library: browse more books, ⭐ the ones you want to read ----------
  openLibrary(): Promise<void> {
    const s = this.save;
    const shelves = libraryShelves(s).map((sh) => ({
      id: sh.id,
      title: sh.genre ? GENRE_INFO[sh.genre].name : "⭐ Picked for you",
      color: sh.genre ? GENRE_INFO[sh.genre].color : "#5a3df0",
      books: sh.books.map(({ book, reason }) => ({ ...this.toShelf(book.id)!, reason })),
    }));
    void say("Check out the books in your library! Tap the star on books you want to read.");
    this.tracker.log("zone_enter", {}, "library");
    return new Promise((resolve) => {
      this.ui.showLibrary({
        shelves,
        isStarred: (id) => s.backpack.includes(id),
        onStar: (id, on) => {
          if (on && !s.backpack.includes(id)) {
            s.backpack.push(id);
            sfx.pick();
            this.tracker.log("book_save", { book_id: id, source: "library" });
          } else if (!on && !s.ratings[id]) {
            s.backpack = s.backpack.filter((x) => x !== id);
            sfx.tap();
          }
          this.ui.setBackpackCount(s.backpack.length);
          this.persist();
        },
        onInspect: (b) => {
          void say(`${b.title}, by ${b.author}. ${b.reason}.`);
          this.tracker.log("book_inspect", { book_id: b.id, source: "library" });
        },
        onClose: () => resolve(),
      });
    });
  }

  private item(slot: LootSlot) {
    return this.loot.find((l) => l.slot === slot);
  }

  private swap(slot: LootSlot): LootItem | undefined {
    const old = this.item(slot);
    if (!old) return undefined;
    this.swappedOut.push(old.book.id);
    const exclude = [...this.loot.map((l) => l.book.id), ...this.swappedOut];
    const fresh = treasure(this.save, exclude);
    const next = fresh.find((l) => l.slot === slot) ?? fresh[0];
    if (!next) return undefined;
    const replacement: LootItem = { slot, book: next.book };
    this.loot = this.loot.map((l) => (l.slot === slot ? replacement : l));
    const chest = this.save.chests[this.save.chests.length - 1];
    chest.bookIds.push(replacement.book.id);
    this.tracker.log("book_reroll", { book_id: old.book.id, new_book_id: replacement.book.id, slot });
    this.persist();
    sfx.pick();
    void say(`How about ${replacement.book.title}?`);
    return replacement;
  }

  // ---------- backpack: ratings → hats, books I love ----------
  private toShelf(id: string): ShelfBook | undefined {
    const b = bookById(id);
    return b && { id: b.id, title: b.title, author: b.author, genre: b.genre, coverUrl: coverUrl(b) };
  }

  openBackpack(): Promise<void> {
    const s = this.save;
    return new Promise((resolve) => {
      this.ui.showBackpack({
        saved: [...s.backpack].reverse().map((id) => this.toShelf(id)).filter((b): b is ShelfBook => Boolean(b)),
        ratings: s.ratings,
        hats: s.hats,
        hat: s.hat,
        shelf: shelfBooks(s).map((b) => this.toShelf(b.id)!),
        favorites: s.favorites,
        onRate: (id, v) => this.rate(id, v),
        onHat: (id) => {
          s.hat = id;
          this.trail?.setHat(id);
          this.persist();
        },
        onFavorite: (id) => {
          const i = s.favorites.indexOf(id);
          if (i >= 0) s.favorites.splice(i, 1);
          else {
            s.favorites.push(id);
            this.tracker.log("favorite_book_pick", { book_id: id });
          }
          this.persist();
        },
        onClose: () => resolve(),
      });
    });
  }

  /** Any rating (👍, 👎, or didn't read) earns the same reward, so kids answer honestly. */
  private rate(id: string, v: RatingValue): string | undefined {
    const s = this.save;
    const first = !s.ratings[id];
    s.ratings[id] = v;
    this.tracker.log("book_rating", { book_id: id, value: v });
    sfx.pick();
    let earned: string | undefined;
    if (first) {
      const next = HAT_ORDER.find((h) => !s.hats.includes(h));
      if (next) {
        s.hats.push(next);
        s.hat = next;
        this.trail?.setHat(next);
        earned = next;
        void say("You earned a new hat! Thanks for telling me!");
      } else void say("Thanks for telling me!");
    }
    this.persist();
    return earned;
  }
}
