// Text-to-speech proxy: turns a line of dialogue into natural ElevenLabs audio.
// The game (browser) can't hold the ElevenLabs key, so it POSTs the text here and this
// function — running on Vercel with the secret key in an env var — streams back MP3 audio.
// If the key isn't set or ElevenLabs errors, it returns a non-200 and the game falls back
// to the device's built-in voice, so the game always works.

// Minimal request/response shapes (so this needs no @vercel/node dependency).
interface VercelRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface VercelResponse {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponse;
  json(body: unknown): VercelResponse;
  send(body: unknown): VercelResponse;
  end(): VercelResponse;
}

// Warm, bright, playful female default voice ("Jessica") — a default voice that works on
// all plans (premade "library" voices like Rachel are blocked for free accounts via the API).
// Override with ELEVENLABS_VOICE_ID.
const DEFAULT_VOICE = "cgSgspJ2msm6clMCkdW9";
// Flash is the lowest-latency model — important for a game that speaks often.
const MODEL = process.env.ELEVENLABS_MODEL_ID || "eleven_flash_v2_5";
const MAX_CHARS = 600;

function allowOrigin(res: VercelResponse, origin: string | undefined) {
  const allowed = (process.env.GAME_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (origin && (allowed.length === 0 || allowed.includes(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = (req.headers.origin as string | undefined) ?? undefined;
  allowOrigin(res, origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return res.status(503).json({ error: "voice not configured" });

  const body = (typeof req.body === "string" ? safeParse(req.body) : req.body) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, MAX_CHARS) : "";
  if (!text) return res.status(400).json({ error: "text required" });

  const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE;
  try {
    const el = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: MODEL,
        voice_settings: { stability: 0.4, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true },
      }),
    });
    if (!el.ok) {
      const detail = await el.text().catch(() => "");
      console.error("ElevenLabs error", el.status, detail.slice(0, 200));
      return res.status(502).json({ error: "tts failed" });
    }
    const audio = Buffer.from(await el.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800, immutable");
    return res.status(200).send(audio);
  } catch (e) {
    console.error("tts proxy error", e);
    return res.status(502).json({ error: "tts failed" });
  }
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
