import { sarvam, HttpError, fail, limit } from "@/lib/server/sarvam";
import { isLang } from "@/lib/languages";
import { dubbingLanguage, jobReceipt, uploadDestination, validateReflectionWav } from "@/lib/server/dubbing";

export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    limit(req, "dub", 2);
    if (Number(req.headers.get("content-length")) > 900000) throw new HttpError(413, "That audio is too large.");
    const form = await req.formData(), audio = form.get("audio"), from = form.get("from"), to = form.get("to");
    if (!isLang(from) || !isLang(to) || from === to) throw new HttpError(400, "Choose a different language for your family.");
    if (!(audio instanceof File) || audio.type !== "audio/wav" || audio.size > 832044) throw new HttpError(400, "Please record a short reflection first.");
    const bytes = new Uint8Array(await audio.arrayBuffer()); validateReflectionWav(bytes);
    const client = sarvam();
    const created = await client.dubbing.create({ src_lang: dubbingLanguage(from), target_langs: [dubbingLanguage(to)], export_options: ["audio", "srt"], voice_cloning: false, voice_id: "ishita", num_speakers: 1, pace_preset: "normal", editor_flow: false, job_name: "Manan reading reflection" });
    const job = created.data;
    if (!job?.job_id || job.processing_started) throw new HttpError(502, "Could not prepare the audio job.");
    const upload = await fetch(uploadDestination(job.upload_url), { method: "PUT", redirect: "error", signal: AbortSignal.timeout(20000), headers: { "Content-Type": "audio/wav", "x-ms-blob-type": "BlockBlob" }, body: bytes });
    if (!upload.ok) throw new HttpError(502, "Audio upload failed. Please try again later.");
    await client.dubbing.start(job.job_id);
    return Response.json({ receipt: jobReceipt(job.job_id, to), to }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    // Provider errors may contain signed URLs: keep those out of logs and replies.
    if (!(err instanceof HttpError)) return Response.json({ error: "Sarvam could not start this dub. Check Content Studio access and credits in Indus, then try later." }, { status: 502 });
    return fail(err);
  }
}
