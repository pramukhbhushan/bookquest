// DOM overlay: treasure meter HUD, dialogue with picture choices, chest loot, backpack, title.
// HTML (not canvas) so tap targets are big, text is readable by screen readers, and styles match the prototype.
import { GENRE_INFO, type Genre, type LootItem, type LootSlot } from "@bookquest/recs";
import { artCanvas, CHEST_SPRITES, HAT_SPRITES, HEROES, NPC_SPRITES, spriteCanvas, type Sprite } from "../art/sprites.ts";
import { isMuted, say, setMuted, sfx, stopSpeaking, unlockAudio } from "../systems/audio.ts";

export interface Speaker {
  name: string;
  sprite: string;
}
export interface Choice {
  id: string;
  label: string;
  sub?: string;
  art: string;
}
export interface TalkResult {
  choice?: string;
}

export const SLOT_INFO: Record<LootSlot, { badge: string; name: string }> = {
  golden: { badge: "🏆", name: "Golden Book" },
  friend: { badge: "🤝", name: "Friend's Pick" },
  mystery: { badge: "🥚", name: "Mystery Egg" },
};

export interface ShelfBook {
  id: string;
  title: string;
  author: string;
  genre: Genre;
  coverUrl: string | null;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const btn = (cls: string, text: string, label?: string) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  return b;
};

function spriteFor(key: string): Sprite | undefined {
  return NPC_SPRITES[key] ?? (HEROES as Record<string, Sprite>)[key];
}

/** A book cover: the real image if it loads, otherwise a pixel-art cover in the genre's color. */
export function coverEl(b: ShelfBook): HTMLElement {
  const c = el("div", "cover");
  c.style.setProperty("--c", GENRE_INFO[b.genre].color);
  c.appendChild(el("span", "", b.title));
  if (b.coverUrl) {
    const img = el("img");
    img.alt = "";
    img.loading = "lazy";
    img.src = b.coverUrl;
    img.onerror = () => img.remove();
    c.appendChild(img);
  }
  return c;
}

export class UI {
  root: HTMLElement;
  busy = false;
  private segs: HTMLElement[] = [];
  private progLabel!: HTMLElement;
  private pts!: HTMLElement;
  private meter!: HTMLElement;
  private chestIcon!: HTMLElement;
  private bagCount!: HTMLElement;
  private libBtn!: HTMLButtonElement;
  onLibrary?: () => void;
  onPlayAgain?: () => void;
  private hud!: HTMLElement;
  private announce: HTMLElement;
  onBackpack?: () => void;

  constructor(root: HTMLElement) {
    this.root = root;
    this.announce = el("div", "sr");
    this.announce.setAttribute("aria-live", "polite");
    root.appendChild(this.announce);
  }

  hudHeight() {
    return this.hud ? this.hud.getBoundingClientRect().bottom + 6 : 90;
  }

  // ---------- HUD: the treasure meter ----------
  mountHud(total: number) {
    this.hud = el("div", "hud");
    this.meter = el("div", "meter");
    this.meter.setAttribute("role", "progressbar");
    this.meter.setAttribute("aria-valuemin", "0");
    this.meter.setAttribute("aria-valuemax", String(total));
    this.progLabel = el("div", "meter-label", "Treasure meter");
    const bar = el("div", "segs");
    this.segs = Array.from({ length: total }, () => bar.appendChild(el("i", "seg")));
    const chest = spriteCanvas(CHEST_SPRITES.closed, 1);
    chest.className = "px";
    this.chestIcon = el("div", "meter-chest");
    this.chestIcon.appendChild(chest);
    const row = el("div", "meter-row");
    row.append(bar, this.chestIcon);
    this.meter.append(this.progLabel, row);

    const pts = el("div", "pill pts");
    this.pts = el("span", "", "0");
    pts.append(el("b", "coin", "●"), this.pts, el("small", "", "pts"));

    const bag = btn("icon-btn bag", "🎒", "My backpack");
    this.bagCount = el("span", "badge", "");
    bag.appendChild(this.bagCount);
    bag.addEventListener("click", () => {
      sfx.tap();
      this.onBackpack?.();
    });
    const sound = btn("icon-btn", "", "");
    const syncSound = () => {
      sound.textContent = isMuted() ? "🔇" : "🔊";
      sound.setAttribute("aria-label", isMuted() ? "Sound off" : "Sound on");
    };
    syncSound();
    sound.addEventListener("click", () => {
      setMuted(!isMuted());
      syncSound();
      sfx.tap();
    });
    const tools = el("div", "tools");
    this.libBtn = btn("icon-btn lib", "📚", "The Great Library");
    this.libBtn.hidden = true;
    this.libBtn.addEventListener("click", () => {
      if (this.busy) return;
      sfx.tap();
      this.onLibrary?.();
    });
    const replay = btn("icon-btn replay", "🔄", "Play again");
    replay.addEventListener("click", () => {
      sfx.tap();
      this.onPlayAgain?.();
    });
    tools.append(pts, this.libBtn, bag, replay, sound);
    this.hud.append(this.meter, tools);
    this.root.appendChild(this.hud);
  }

  setProgress(done: number, label: string) {
    this.segs.forEach((s, i) => {
      s.classList.toggle("on", i < done);
      s.classList.toggle("now", i === done);
    });
    this.progLabel.textContent = label;
    this.meter.setAttribute("aria-valuenow", String(done));
    this.pts.textContent = String(done * 10);
  }

  /** "+10" pops out of the meter, the chest wiggles. */
  celebrate(text = "+10") {
    const seg = this.segs.find((s) => s.classList.contains("now")) ?? this.segs[this.segs.length - 1];
    const r = (seg ?? this.meter).getBoundingClientRect();
    const p = el("div", "pop", text);
    p.style.left = `${r.left + r.width / 2}px`;
    p.style.top = `${r.bottom + 4}px`;
    this.root.appendChild(p);
    setTimeout(() => p.remove(), 950);
    this.chestIcon.classList.remove("wiggle");
    void this.chestIcon.offsetWidth;
    this.chestIcon.classList.add("wiggle");
  }

  setLibraryVisible(v: boolean) {
    this.libBtn.hidden = !v;
  }

  setBackpackCount(n: number) {
    this.bagCount.textContent = n ? String(n) : "";
  }

  toast(text: string, color: string) {
    const t = el("div", "toast", text);
    t.style.setProperty("--c", color);
    t.style.top = `${this.hudHeight() + 8}px`;
    this.root.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  /** Big pulsing prompt, e.g. "Tap the chest!". Resolves on tap (or call the returned cancel). */
  prompt(text: string): Promise<void> {
    return new Promise((resolve) => {
      const b = btn("big-btn prompt", text);
      b.addEventListener("click", () => {
        b.remove();
        resolve();
      });
      this.root.appendChild(b);
      this.clearPrompt = () => {
        b.remove();
        resolve();
      };
    });
  }
  clearPrompt = () => {};

  /** Close every dialog, panel, and prompt (used when restarting). Pending flows are cancelled by the controller. */
  reset() {
    stopSpeaking();
    this.root.querySelectorAll(".dialog, .panel, .after-bar, .prompt, .toast, .confirm").forEach((e) => e.remove());
    this.clearPrompt = () => {};
    this.busy = false;
  }

  /** Big yes/no question from a character. */
  confirm(who: Speaker, text: string): Promise<boolean> {
    return new Promise((resolve) => {
      const wasBusy = this.busy;
      this.busy = true;
      const box = el("div", "dialog confirm");
      box.setAttribute("role", "alertdialog");
      const head = el("div", "who");
      const portrait = el("div", "portrait");
      const s = spriteFor(who.sprite);
      if (s) {
        const c = spriteCanvas(s, 4);
        c.className = "px";
        portrait.appendChild(c);
      }
      const col = el("div");
      col.append(el("div", "name", who.name), el("p", "line", text));
      head.append(portrait, col, el("span"));
      const row = el("div", "row");
      const yes = btn("big-btn", "Yes, start over");
      const no = btn("big-btn alt", "No, keep going");
      const done = (v: boolean) => {
        stopSpeaking();
        box.remove();
        this.busy = wasBusy;
        resolve(v);
      };
      yes.addEventListener("click", () => done(true));
      no.addEventListener("click", () => done(false));
      row.append(no, yes);
      box.append(head, row);
      this.root.appendChild(box);
      void say(text);
      no.focus();
    });
  }

  // ---------- Title ----------
  title(returning: boolean): Promise<"play" | "new"> {
    return new Promise((resolve) => {
      const wrap = el("div", "title");
      const box = el("div", "box");
      const heroes = el("div", "heroes");
      for (const k of ["pip", "juno", "rex"] as const) {
        const c = spriteCanvas(HEROES[k], 1);
        c.className = "px";
        heroes.appendChild(c);
      }
      box.append(el("h1", "", "Book Quest"), heroes, el("p", "", "Pick pictures, fill the treasure meter, and find books you'll love!"));
      const go = (c: "play" | "new") => {
        unlockAudio();
        sfx.pick();
        wrap.remove();
        resolve(c);
      };
      const play = btn("big-btn", returning ? "Play again" : "Play");
      play.addEventListener("click", () => go("play"));
      box.append(play);
      if (returning) {
        const fresh = btn("big-btn alt", "New player");
        fresh.addEventListener("click", () => go("new"));
        box.append(fresh);
      }
      wrap.appendChild(box);
      this.root.appendChild(wrap);
      play.focus();
    });
  }

  // ---------- Dialogue ----------
  /** One spoken line (or a few), then optional picture choices. Tap targets are ≥ 56px. */
  talk(who: Speaker, lines: string[], choices?: Choice[]): Promise<TalkResult> {
    this.busy = true;
    return new Promise((resolve) => {
      const box = el("div", "dialog");
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-label", who.name);
      const head = el("div", "who");
      const portrait = el("div", "portrait");
      const s = spriteFor(who.sprite);
      if (s) {
        const c = spriteCanvas(s, 4);
        c.className = "px";
        portrait.appendChild(c);
      }
      const textCol = el("div");
      const line = el("p", "line");
      textCol.append(el("div", "name", who.name), line);
      const replay = btn("icon-btn", "🔊", "Hear it again");
      head.append(portrait, textCol, replay);
      const row = el("div", "row");
      const next = btn("next", "▶", "Next");
      row.appendChild(next);
      box.append(head, row);
      this.root.appendChild(box);

      let i = 0;
      const finish = (r: TalkResult) => {
        stopSpeaking();
        box.remove();
        this.busy = false;
        resolve(r);
      };
      const showChoices = () => {
        row.remove();
        const n = choices!.length;
        const grid = el("div", `grid ${n === 3 || n === 6 ? "c3" : "c4"}`);
        for (const ch of choices!) {
          const card = btn("card", "", ch.label);
          card.append(artCanvas(ch.art), el("span", "lbl", ch.label));
          if (ch.sub) card.appendChild(el("span", "sub", ch.sub));
          card.addEventListener("click", () => {
            if (grid.classList.contains("locked")) return;
            grid.classList.add("locked");
            card.classList.add("picked");
            sfx.pick();
            this.announce.textContent = `${ch.label}. Plus 10 points!`;
            setTimeout(() => finish({ choice: ch.id }), 420);
          });
          grid.appendChild(card);
        }
        box.appendChild(grid);
      };
      const show = () => {
        line.textContent = lines[i];
        this.announce.textContent = `${who.name}: ${lines[i]}`;
        void say(lines[i]);
        if (i === lines.length - 1 && choices?.length) showChoices();
        else next.focus({ preventScroll: true });
      };
      next.addEventListener("click", () => {
        sfx.tap();
        i++;
        if (i >= lines.length) finish({});
        else show();
      });
      replay.addEventListener("click", () => void say(lines[i]));
      show();
    });
  }

  // ---------- Treasure chest loot ----------
  showLoot(
    items: LootItem[],
    types: Genre[],
    h: {
      onInspect: (slot: LootSlot) => void;
      onSave: (slot: LootSlot) => void;
      onSwap: (slot: LootSlot) => LootItem | undefined;
      onPlayAgain: () => void;
      onBackpack: () => void;
      onLibrary: () => void;
      onClose: () => void;
      isSaved: (bookId: string) => boolean;
    },
  ) {
    this.busy = true;
    const panel = el("div", "panel loot");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Your treasure books");
    const close = btn("icon-btn close", "✕", "Close");
    close.addEventListener("click", () => {
      sfx.tap();
      panel.remove();
      this.busy = false;
      h.onClose();
    });
    const head = el("div", "loot-head");
    const chest = spriteCanvas(CHEST_SPRITES.open, 5);
    chest.className = "px";
    head.append(chest, el("h2", "", "You opened the treasure chest!"));
    const chips = el("div", "chips");
    for (const g of types) {
      const c = el("span", "chip", GENRE_INFO[g].name);
      c.style.setProperty("--c", GENRE_INFO[g].color);
      chips.appendChild(c);
    }
    const grid = el("div", "books");
    const swapped = new Set<LootSlot>();
    const render = (it: LootItem) => {
      const card = el("article", "book");
      card.dataset.slot = it.slot;
      const b = it.book;
      const badge = el("div", `slot ${it.slot}`, `${SLOT_INFO[it.slot].badge} ${SLOT_INFO[it.slot].name}`);
      const cover = btn("cover-btn", "", `Hear about ${b.title}`);
      cover.appendChild(coverEl({ ...b }));
      cover.addEventListener("click", () => h.onInspect(it.slot));
      const save = btn("small-btn", h.isSaved(b.id) ? "✓ In backpack" : "🎒 Save", "Save to my backpack");
      if (h.isSaved(b.id)) save.classList.add("done");
      save.addEventListener("click", () => {
        if (save.classList.contains("done")) return;
        h.onSave(it.slot);
        save.textContent = "✓ In backpack";
        save.classList.add("done");
      });
      const swap = btn("small-btn alt", "🔄 Swap", "Swap for a different book");
      if (swapped.has(it.slot)) swap.disabled = true;
      swap.addEventListener("click", () => {
        const next = h.onSwap(it.slot);
        if (!next) return;
        swapped.add(it.slot);
        card.replaceWith(render(next));
      });
      const actions = el("div", "book-actions");
      actions.append(save, swap);
      card.append(badge, cover, el("h3", "", b.title), el("p", "by", `by ${b.author}`), el("p", "because", b.reason), actions);
      return card;
    };
    for (const it of items) grid.appendChild(render(it));
    const foot = el("div", "loot-foot");
    const again = btn("big-btn", "Play again");
    again.addEventListener("click", () => {
      panel.remove();
      this.busy = false;
      h.onPlayAgain();
    });
    const lib = btn("big-btn library-btn", "📚 Explore the library");
    lib.addEventListener("click", () => h.onLibrary());
    const bag = btn("big-btn alt", "🎒 My backpack");
    bag.addEventListener("click", () => h.onBackpack());
    foot.append(again, lib, bag);
    const note = el("p", "note", "Grown-ups: these books are easy to find at a school or public library.");
    panel.append(close, head, el("p", "label", "Your story types"), chips, grid, foot, note);
    this.root.appendChild(panel);
    panel.scrollTop = 0;
  }

  /** After the chest is closed: big buttons for the library and another round. */
  showAfterChest(h: { onLibrary: () => void; onPlayAgain: () => void }) {
    this.busy = true;
    const bar = el("div", "after-bar");
    const lib = btn("big-btn library-btn", "📚 Go to the library");
    lib.addEventListener("click", () => h.onLibrary());
    const again = btn("big-btn alt", "Play again");
    again.addEventListener("click", () => {
      bar.remove();
      this.busy = false;
      h.onPlayAgain();
    });
    bar.append(lib, again);
    this.root.appendChild(bar);
    lib.focus();
  }

  // ---------- The Great Library: browse shelves, ⭐ books you want to read ----------
  showLibrary(m: {
    shelves: { id: string; title: string; color: string; books: (ShelfBook & { reason: string })[] }[];
    isStarred: (id: string) => boolean;
    onStar: (id: string, starred: boolean) => void;
    onInspect: (b: ShelfBook & { reason: string }) => void;
    onClose: () => void;
  }) {
    const wasBusy = this.busy;
    this.busy = true;
    const panel = el("div", "panel library");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "The Great Library");
    const close = btn("icon-btn close", "✕", "Close the library");
    const done = () => {
      stopSpeaking();
      panel.remove();
      this.busy = wasBusy;
      m.onClose();
    };
    close.addEventListener("click", done);

    const head = el("div", "lib-head");
    const owl = spriteCanvas(NPC_SPRITES.owl, 4);
    owl.className = "px";
    const words = el("div");
    words.append(el("h2", "", "📚 The Great Library"), el("p", "", "Check out the books in your library! Tap ⭐ on books you want to read."));
    head.append(owl, words);
    panel.append(close, head);

    // The same book can sit on two shelves; keep all of its stars in sync.
    const syncers = new Map<string, (() => void)[]>();
    for (const s of m.shelves) {
      if (!s.books.length) continue;
      const shelf = el("section", "lib-shelf");
      const title = el("h3", "shelf-title", s.title);
      title.style.setProperty("--c", s.color);
      const row = el("div", "shelf-row");
      for (const b of s.books) {
        const item = el("div", "lib-book");
        const cover = btn("cover-btn", "", `Hear about ${b.title}`);
        cover.appendChild(coverEl(b));
        cover.addEventListener("click", () => m.onInspect(b));
        const star = btn("star-btn", "", "");
        const sync = () => {
          const on = m.isStarred(b.id);
          star.textContent = on ? "⭐" : "☆";
          star.classList.toggle("on", on);
          star.setAttribute("aria-pressed", String(on));
          star.setAttribute("aria-label", on ? `${b.title}: I want to read this` : `Mark ${b.title}: I want to read this`);
        };
        sync();
        syncers.set(b.id, [...(syncers.get(b.id) ?? []), sync]);
        star.addEventListener("click", () => {
          m.onStar(b.id, !m.isStarred(b.id));
          for (const f of syncers.get(b.id) ?? []) f();
        });
        item.append(cover, star, el("p", "lib-title", b.title));
        row.appendChild(item);
      }
      shelf.append(title, row);
      panel.appendChild(shelf);
    }
    const ok = btn("big-btn", "Done");
    ok.addEventListener("click", done);
    panel.appendChild(ok);
    this.root.appendChild(panel);
    panel.scrollTop = 0;
    close.focus({ preventScroll: true });
  }

  // ---------- Backpack: rate books, earn hats, mark books you love ----------
  showBackpack(m: {
    saved: ShelfBook[];
    ratings: Record<string, "up" | "down" | "not_read">;
    hats: string[];
    hat?: string;
    shelf: ShelfBook[];
    favorites: string[];
    onRate: (id: string, v: "up" | "down" | "not_read") => string | undefined;
    onHat: (id: string | undefined) => void;
    onFavorite: (id: string) => void;
    onClose: () => void;
  }) {
    const wasBusy = this.busy;
    this.busy = true;
    const panel = el("div", "panel backpack");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "My backpack");
    const close = btn("icon-btn close", "✕", "Close backpack");
    const done = () => {
      panel.remove();
      this.busy = wasBusy;
      m.onClose();
    };
    close.addEventListener("click", done);
    panel.append(close, el("h2", "", "🎒 My backpack"));

    // Saved books + ratings
    if (m.saved.length) {
      panel.appendChild(el("p", "label", "Did you read it? Tell Page!"));
      const list = el("div", "saved");
      for (const b of m.saved) {
        const row = el("div", "saved-row");
        const rate = el("div", "rate");
        const opts: ["up" | "down" | "not_read", string, string][] = [
          ["up", "👍", "I liked it"],
          ["down", "👎", "Not for me"],
          ["not_read", "🤷", "Didn't read it yet"],
        ];
        for (const [v, icon, label] of opts) {
          const r = btn("rate-btn", icon, label);
          if (m.ratings[b.id] === v) r.classList.add("picked");
          r.addEventListener("click", () => {
            rate.querySelectorAll(".rate-btn").forEach((x) => x.classList.remove("picked"));
            r.classList.add("picked");
            const hat = m.onRate(b.id, v);
            if (hat) {
              this.celebrate("🎩!");
              renderHats();
            }
          });
          rate.appendChild(r);
        }
        const text = el("div", "saved-text");
        text.append(el("b", "", b.title), el("small", "", b.author));
        const cov = coverEl(b);
        cov.classList.add("mini");
        row.append(cov, text, rate);
        list.appendChild(row);
      }
      panel.appendChild(list);
    } else {
      panel.appendChild(el("p", "note", "Open a treasure chest and save books here!"));
    }

    // Hats
    const hatBox = el("div", "hats");
    const renderHats = () => {
      hatBox.replaceChildren();
      for (const id of Object.keys(HAT_SPRITES)) {
        const owned = m.hats.includes(id);
        const hb = btn("hat-btn", "", owned ? HAT_SPRITES[id].name : "Locked hat: rate a book to earn it");
        const c = spriteCanvas(HAT_SPRITES[id], 4);
        c.className = "px";
        hb.appendChild(c);
        if (!owned) hb.classList.add("locked");
        if (m.hat === id) hb.classList.add("picked");
        hb.addEventListener("click", () => {
          if (!owned) return;
          m.hat = m.hat === id ? undefined : id;
          m.onHat(m.hat);
          renderHats();
        });
        hatBox.appendChild(hb);
      }
    };
    renderHats();
    panel.append(el("p", "label", "My hats (rate books to earn more!)"), hatBox);

    // Books I already love
    panel.appendChild(el("p", "label", "Tap books you've read and loved"));
    const shelf = el("div", "shelf");
    for (const b of m.shelf) {
      const sb = btn("shelf-btn", "", b.title);
      sb.appendChild(coverEl(b));
      if (m.favorites.includes(b.id)) sb.classList.add("picked");
      sb.addEventListener("click", () => {
        sb.classList.toggle("picked");
        sfx.pick();
        m.onFavorite(b.id);
      });
      shelf.appendChild(sb);
    }
    panel.appendChild(shelf);
    const ok = btn("big-btn", "Done");
    ok.addEventListener("click", done);
    panel.appendChild(ok);
    this.root.appendChild(panel);
    close.focus();
  }
}
