import { sarvam, HttpError, fail, limit, readJson } from "@/lib/server/sarvam";
import { downloadLink, dubbingLanguage, readReceipt } from "@/lib/server/dubbing";

export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    limit(req, "dub-status", 30);
    const job = readReceipt((await readJson(req, 2000)).receipt), client = sarvam();
    const live = (await client.dubbing.getLiveStatus(job.id)).data;
    const exported = (await client.dubbing.getExportStatus(job.id)).data;
    const exports = exported.exports.filter((item) => item.target_language === dubbingLanguage(job.to) && !item.is_stale);
    const link = (kind: string) => downloadLink(exports.find((item) => item.export_type === kind && item.status === "completed")?.download_url);
    const audio = link("audio"), subtitles = link("srt");
    const failed = ["failed", "partial_failure", "deleted"].includes(live.status) || exports.some((item) => item.status === "failed");
    return Response.json({ state: audio && subtitles ? "ready" : failed ? "failed" : "processing", progress: Math.max(0, Math.min(100, live.progress || 0)), audio, subtitles, to: job.to }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (!(err instanceof HttpError)) return Response.json({ error: "Could not check the dub yet. Try checking again shortly." }, { status: 502 });
    return fail(err);
  }
}
