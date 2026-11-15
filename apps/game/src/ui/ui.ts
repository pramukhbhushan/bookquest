// DOM overlay: HUD, Story Compass, dialogue with picture choices, title screen.
// HTML (not canvas) so tap targets are big, text is readable by screen readers, and styles match the prototype.
import { GENRE_INFO, GENRES, type Genre } from "@bookquest/recs";
import { artCanvas, HEROES, ITEM_SPRITES, NPC_SPRITES, spriteCanvas, type Sprite } from "../art/sprites.ts";
import { isMuted, say, setMuted, sfx, stopSpeaking, unlockAudio } from "../systems/audio.ts";

export interface Speaker {
  name: string;
  /** Key in NPC_SPRITES or HEROES. */
  sprite: string;
}

export interface Choice {
  id: string;
  label: string;
  /** Prototype art key (64×40 scene). */
  art: string;
}

export interface TalkResult {
  choice?: string;
  /** True if no line was skipped before its voice finished (→ npc_listen_complete). */
  listened: boolean;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};

function spriteFor(key: string): Sprite | undefined {
  return NPC_SPRITES[key] ?? (HEROES as Record<string, Sprite>)[key];
}

export class UI {
  root: HTMLElement;
  busy = false;
  private starsText!: HTMLElement;
  private compassBtn!: HTMLButtonElement;
  private needle!: HTMLElement;
  private compassLabel!: HTMLElement;
  private announce: HTMLElement;
  onCompassTap?: () => void;

  constructor(root: HTMLElement) {
    this.root = root;
    this.announce = el("div", "sr");
    this.announce.setAttribute("aria-live", "polite");
    root.appendChild(this.announce);
  }

  // ---------- HUD ----------
  mountHud(totalStars: number) {
    const hud = el("div", "hud");
    const stars = el("div", "pill stars-pill");
    stars.setAttribute("aria-label", "Story Stars");
    const starCanvas = spriteCanvas(ITEM_SPRITES.star, 3);
    starCanvas.className = "px";
    this.starsText = el("span", "", `0/${totalStars}`);
    stars.append(starCanvas, this.starsText);

    this.compassBtn = el("button", "compass") as HTMLButtonElement;
    this.compassBtn.type = "button";
    this.compassBtn.setAttribute("aria-label", "Story Compass");
    const dial = el("div", "dial");
    GENRES.forEach((g, i) => {
      const a = (i / GENRES.length) * Math.PI * 2;
      const dot = el("i");
      dot.style.background = GENRE_INFO[g].color;
      dot.style.transform = `translate(${Math.sin(a) * 20}px, ${-Math.cos(a) * 20}px)`;
      dial.appendChild(dot);
    });
    this.needle = el("div", "needle spin");
    dial.appendChild(this.needle);
    this.compassLabel = el("small", "", "Story Compass");
    this.compassBtn.append(dial, this.compassLabel);
    this.compassBtn.addEventListener("click", () => this.onCompassTap?.());

    const sound = el("button", "icon-btn") as HTMLButtonElement;
    sound.type = "button";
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

    hud.append(stars, el("div", "spacer"), this.compassBtn, sound);
    this.root.appendChild(hud);
  }

  setStars(n: number, total: number) {
    this.starsText.textContent = `${n}/${total}`;
  }

  /** Point the compass at the strongest genre (or spin if we don't know yet). */
  setCompass(top: Genre | undefined, glow = false) {
    if (!top) {
      this.needle.classList.add("spin");
      this.compassLabel.textContent = "Story Compass";
      return;
    }
    this.needle.classList.remove("spin");
    const deg = (GENRES.indexOf(top) / GENRES.length) * 360;
    this.needle.style.transform = `rotate(${deg}deg)`;
    this.needle.style.background = GENRE_INFO[top].color;
    this.compassLabel.textContent = GENRE_INFO[top].name;
    if (glow) {
      this.compassBtn.classList.remove("glow");
      void this.compassBtn.offsetWidth;
      this.compassBtn.classList.add("glow");
    }
  }

  toast(text: string, color: string) {
    const t = el("div", "toast", "");
    t.textContent = text;
    t.style.setProperty("--c", color);
    this.root.appendChild(t);
    setTimeout(() => t.remove(), 2700);
  }

  // ---------- Title ----------
  title(hasSave: boolean): Promise<"new" | "continue"> {
    return new Promise((resolve) => {
      const wrap = el("div", "title");
      const box = el("div", "box");
      const heroes = el("div", "heroes");
      for (const k of ["pip", "juno", "rex"] as const) {
        const c = spriteCanvas(HEROES[k], 1);
        c.className = "px";
        heroes.appendChild(c);
      }
      box.append(el("h1", "", "Book Quest"), heroes, el("p", "", "Explore the Story Lands and find books you'll love!"));
      const go = (choice: "new" | "continue") => {
        unlockAudio();
        sfx.pick();
        wrap.remove();
        resolve(choice);
      };
      if (hasSave) {
        const cont = el("button", "big-btn", "Continue") as HTMLButtonElement;
        cont.addEventListener("click", () => go("continue"));
        const fresh = el("button", "big-btn alt", "New adventure") as HTMLButtonElement;
        fresh.addEventListener("click", () => go("new"));
        box.append(cont, fresh);
      } else {
        const play = el("button", "big-btn", "Play") as HTMLButtonElement;
        play.addEventListener("click", () => go("new"));
        box.append(play);
      }
      wrap.appendChild(box);
      this.root.appendChild(wrap);
      (box.querySelector("button") as HTMLButtonElement).focus();
    });
  }

  // ---------- Dialogue ----------
  /**
   * Show lines one at a time (spoken aloud), then optional picture choices.
   * Resolves with the chosen id. Tap targets are ≥ 56px.
   */
  talk(who: Speaker, lines: string[], choices?: Choice[], lineIds?: string[]): Promise<TalkResult> {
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
      const name = el("div", "name");
      name.textContent = who.name;
      const line = el("p", "line");
      textCol.append(name, line);
      const replay = el("button", "icon-btn", "🔊") as HTMLButtonElement;
      replay.type = "button";
      replay.setAttribute("aria-label", "Hear it again");
      head.append(portrait, textCol, replay);
      const row = el("div", "row");
      const next = el("button", "next", "▶") as HTMLButtonElement;
      next.type = "button";
      next.setAttribute("aria-label", "Next");
      row.appendChild(next);
      box.append(head, row);
      this.root.appendChild(box);

      let i = 0;
      let listened = true;
      let speaking = false;
      const finish = (result: TalkResult) => {
        stopSpeaking();
        box.remove();
        this.busy = false;
        resolve(result);
      };

      const showChoices = () => {
        row.remove();
        const grid = el("div", `grid ${choices!.length === 3 ? "c3" : "c4"}`);
        for (const ch of choices!) {
          const card = el("button", "card") as HTMLButtonElement;
          card.type = "button";
          card.setAttribute("aria-label", ch.label);
          const art = artCanvas(ch.art);
          card.append(art, Object.assign(el("span", "lbl"), { textContent: ch.label }));
          card.addEventListener("click", () => {
            if (grid.classList.contains("locked")) return;
            grid.classList.add("locked");
            card.classList.add("picked");
            sfx.pick();
            this.announce.textContent = ch.label;
            setTimeout(() => finish({ choice: ch.id, listened }), 450);
          });
          grid.appendChild(card);
        }
        box.appendChild(grid);
        (grid.querySelector("button") as HTMLButtonElement).focus({ preventScroll: true });
      };

      const show = () => {
        line.textContent = lines[i];
        this.announce.textContent = `${who.name}: ${lines[i]}`;
        speaking = true;
        void say(lines[i], lineIds?.[i]).then(() => {
          speaking = false;
        });
        const last = i === lines.length - 1;
        if (last && choices?.length) showChoices();
        else next.focus({ preventScroll: true });
      };

      next.addEventListener("click", () => {
        sfx.tap();
        if (speaking && !isMuted()) listened = false;
        i++;
        if (i >= lines.length) finish({ listened });
        else show();
      });
      replay.addEventListener("click", () => {
        void say(lines[i], lineIds?.[i]);
      });
      show();
    });
  }
}
