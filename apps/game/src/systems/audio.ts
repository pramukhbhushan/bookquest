// Sound effects (prototype's square-wave blips) and spoken lines.
// Voice, in order of preference:
//   1. a pre-recorded file if we have one (RECORDED),
//   2. a natural ElevenLabs voice via our own /api/tts endpoint (the line of text is sent there;
//      the secret key stays server-side), cached per line so each is fetched once,
//   3. the device's built-in speech voice (on-device, robotic) if the endpoint is unavailable.
let ac: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem("bq-muted") === "1";
} catch {
  /* ignore */
}

/** iOS/Safari need audio started from a tap. Call on the first user gesture. */
export function unlockAudio() {
  try {
    ac = ac ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ac.state === "suspended") void ac.resume();
  } catch {
    /* no audio */
  }
}

export function isMuted() {
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("bq-muted", m ? "1" : "0");
  } catch {
    /* ignore */
  }
  if (m) stopSpeaking();
}

export function blip(f: number, d: number) {
  if (muted || !ac) return;
  try {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "square";
    o.frequency.value = f;
    g.gain.value = 0.035;
    o.connect(g);
    g.connect(ac.destination);
    const t = ac.currentTime;
    o.frequency.setValueAtTime(f * 1.5, t + d / 2);
    g.gain.setValueAtTime(0.035, t + d * 0.8);
    g.gain.linearRampToValueAtTime(0, t + d);
    o.start(t);
    o.stop(t + d);
  } catch {
    /* ignore */
  }
}

export const sfx = {
  tap: () => blip(520, 0.06),
  step: () => blip(220, 0.03),
  pick: () => {
    blip(660, 0.12);
    setTimeout(() => blip(880, 0.1), 110);
  },
  star: () => {
    blip(523, 0.1);
    setTimeout(() => blip(659, 0.1), 110);
    setTimeout(() => blip(784, 0.18), 220);
  },
  bump: () => blip(140, 0.08),
};

/** Recorded voice lines, by line id → file under /audio. Empty until the team records lines. */
const RECORDED: Record<string, string> = {};

let voice: SpeechSynthesisVoice | null | undefined;
function pickVoice(): SpeechSynthesisVoice | null {
  if (voice !== undefined) return voice;
  const voices = typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : [];
  const local = voices.filter((v) => v.localService && v.lang.toLowerCase().startsWith("en"));
  voice = local.find((v) => /samantha|karen|moira|tessa|zira|aria|jenny/i.test(v.name)) ?? local[0] ?? null;
  if (!voices.length) voice = undefined; // voices load async in Chrome; try again next time
  return voice ?? null;
}

let currentAudio: HTMLAudioElement | null = null;

// ---- ElevenLabs natural voice (via our /api/tts proxy) ----
const TTS_URL = ((import.meta.env?.VITE_TTS_URL as string | undefined) ?? "/api/tts").replace(/\/$/, "");
// Once the endpoint is missing or the key isn't set, stop trying for the rest of the session.
let ttsDisabled = false;
// Cache each spoken line's audio so we fetch it only once (object URLs, keyed by text).
const ttsCache = new Map<string, string>();
const ttsInflight = new Map<string, Promise<string | null>>();

async function fetchTtsUrl(text: string): Promise<string | null> {
  if (ttsDisabled || typeof fetch === "undefined") return null;
  const cached = ttsCache.get(text);
  if (cached) return cached;
  const pending = ttsInflight.get(text);
  if (pending) return pending;
  const job = (async () => {
    try {
      const res = await fetch(TTS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 503) ttsDisabled = true; // not deployed / not configured
        return null;
      }
      const url = URL.createObjectURL(await res.blob());
      ttsCache.set(text, url);
      return url;
    } catch {
      return null; // network/offline — fall back to the device voice this time
    } finally {
      ttsInflight.delete(text);
    }
  })();
  ttsInflight.set(text, job);
  return job;
}

function playUrl(url: string): Promise<void> {
  return new Promise((resolve) => {
    currentAudio = new Audio(url);
    currentAudio.onended = () => resolve();
    currentAudio.onerror = () => resolve();
    currentAudio.play().catch(() => resolve());
  });
}

/** Speak a line. Resolves when finished (or immediately if muted/unavailable). */
export async function say(text: string, lineId?: string): Promise<void> {
  stopSpeaking();
  if (muted) return;
  const file = lineId ? RECORDED[lineId] : undefined;
  if (file) return playUrl(`audio/${file}`);

  // Natural ElevenLabs voice if available; it's fetched once per line and cached.
  const ttsUrl = await fetchTtsUrl(text);
  if (muted) return; // user may have muted while the audio was fetching
  if (ttsUrl) return playUrl(ttsUrl);

  // Fall back to the device's built-in speech voice.
  if (typeof speechSynthesis === "undefined") return;
  const v = pickVoice();
  if (!v) return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text.replace(/[…]/g, "..."));
    u.voice = v;
    u.rate = 0.95;
    u.pitch = 1.1;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  try {
    speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
  currentAudio?.pause();
  currentAudio = null;
}
