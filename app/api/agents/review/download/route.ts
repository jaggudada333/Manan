import { boundReceipt, owner } from "@/lib/server/agent-access";
import { artifactList, cowork, unwrap } from "@/lib/server/cowork";
import { fail, HttpError, limit, readJson } from "@/lib/server/sarvam";

export async function POST(req: Request) {
  try {
    const sid = owner(req); limit(req, "agent-review-download", 10);
    const body = await readJson(req, 2800), id = boundReceipt(body.receipt, sid, "review");
    if (typeof body.file !== "string" || !/^[\w-]{1,160}$/.test(body.file)) throw new HttpError(400, "Choose a review document.");
    const files = artifactList(await (await cowork(`/v1/conversations/${id}/artifacts`)).json());
    if (!files.some((file) => file.id === body.file)) throw new HttpError(403, "That document does not belong to this review.");
    const data = unwrap(await (await cowork(`/v1/conversations/${id}/artifacts/${body.file}/download-url`)).json());
    const value = data.downloadUrl || data.download_url || data.url, url = typeof value === "string" ? new URL(value) : null;
    if (!url || url.protocol !== "https:" || url.username || url.password) throw new HttpError(502, "No valid download link is ready yet.");
    return Response.json({ url: url.href }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) { if (!(err instanceof HttpError)) return Response.json({ error: "Could not open the review document yet." }, { status: 502 }); return fail(err); }
}
