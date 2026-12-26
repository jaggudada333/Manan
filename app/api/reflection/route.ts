import { isLang } from "@/lib/languages";
import { meaningfulText } from "@/lib/server/model-output";
import { HttpError, fail, limit, sarvam } from "@/lib/server/sarvam";

export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    limit(req, "reflection", 12);
    const form = await req.formData(), audio = form.get("audio"), lang = form.get("lang"), duration = Number(form.get("duration"));
    if (!(audio instanceof File) || !["audio/webm", "audio/mp4", "audio/wav", "audio/mpeg", "audio/ogg"].includes(audio.type.split(";")[0])) throw new HttpError(400, "Send a supported voice recording.");
    if (audio.size < 800 || audio.size > 4 * 1024 * 1024) throw new HttpError(400, "Send a voice recording under 4 MB.");
    if (!isLang(lang) || !Number.isFinite(duration) || duration < 500 || duration > 30000) throw new HttpError(400, "Record between half a second and 30 seconds in your selected language.");
    const reference = form.get("reference");
    if (reference !== null && (typeof reference !== "string" || reference.length > 16000)) throw new HttpError(400, "Page context is too long.");
    const result = await sarvam().dictate.transcribe({ file: audio, language_code: lang === "od-IN" ? "or-IN" : lang, mode: "codemix", style: { preset: "clean", rules: "Keep the speaker's meaning and language. Do not add facts or answer questions; this is a personal reading reflection." }, ...(reference ? { context: { reference: String(reference) } } : {}) });
    const text = meaningfulText(result.text, 1800);
    if (!text) throw new HttpError(422, "No spoken reflection was detected. Please record again.");
    return Response.json({ text, transcript: result.transcript, degraded: result.degraded ?? null });
  } catch (err) { return fail(err); }
}
