import { boundReceipt, owner } from "@/lib/server/agent-access";
import { artifactList, cowork, historyText, unwrap } from "@/lib/server/cowork";
import { fail, HttpError, limit, readJson } from "@/lib/server/sarvam";

export async function POST(req: Request) {
  try {
    const sid = owner(req); limit(req, "agent-review-status", 12);
    const id = boundReceipt((await readJson(req, 2500)).receipt, sid, "review");
    const [sessionResponse, filesResponse] = await Promise.all([cowork(`/v1/conversations/${id}`), cowork(`/v1/conversations/${id}/artifacts`)]);
    const session = unwrap(await sessionResponse.json()), files = artifactList(await filesResponse.json());
    const text = historyText(session);
    return Response.json({ text, files, state: session.activeResponseId ? "processing" : text || files.length ? "ready" : "empty" }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) { if (!(err instanceof HttpError)) return Response.json({ error: "Could not check the existing review yet." }, { status: 502 }); return fail(err); }
}
