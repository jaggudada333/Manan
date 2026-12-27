import { randomUUID } from "node:crypto";
import { agentIds, claimStart, owner, seal } from "@/lib/server/agent-access";
import { cowork, object, unwrap } from "@/lib/server/cowork";
import { fail, HttpError, limit, readJson } from "@/lib/server/sarvam";
import { reviewInput, reviewPrompt } from "@/lib/agent-input";
import { providerEvents } from "@/lib/agent-stream";

export const maxDuration = 300;
export async function POST(req: Request) {
  try {
    const sid = owner(req); limit(req, "agent-review-start", 2);
    const body = await readJson(req, 24000), input = reviewInput(body);
    if (!input) throw new HttpError(400, "Choose a short page and up to three recall items for the review.");
    const ids = agentIds(); claimStart("review", body.requestId);
    const session = unwrap(await (await cowork("/v1/conversations", { method: "POST", body: JSON.stringify({ agentId: ids.cowork, title: "Manan reading review", metadata: { app: "manan" } }) })).json());
    if (typeof session.id !== "string" || !/^[\w-]{1,160}$/.test(session.id)) throw new HttpError(502, "Cowork did not create a review session.");
    const receipt = seal({ kind: "review", owner: sid, id: session.id }, 3600000), controller = new AbortController();
    const stream = new ReadableStream<Uint8Array>({
      async start(output) {
        const encoder = new TextEncoder(); let closed = false;
        const send = (data: Record<string, unknown>) => { if (!closed) { try { output.enqueue(encoder.encode(`${JSON.stringify(data)}\n`)); } catch { closed = true; } } };
        send({ type: "receipt", receipt });
        const timer = setTimeout(() => controller.abort(), 240000);
        try {
          const response = await cowork("/v1/responses", { method: "POST", body: JSON.stringify({ id: session.id, agentId: ids.cowork, message: { id: randomUUID(), role: "user", parts: [{ type: "text", text: reviewPrompt(input) }] } }) }, controller.signal);
          if (!response.body) throw new Error("Empty review stream");
          let length = 0;
          for await (const event of providerEvents(response.body)) {
            if (closed) break;
            if (event.type === "text-delta" && typeof event.delta === "string") { length += event.delta.length; if (length > 24000) throw new Error("Review too long"); send({ type: "text", text: event.delta }); }
            else if (event.type === "data-file-shared") { const file = object(event.data); const id = file.artifactId || event.artifactId, name = file.filename || event.filename; if (typeof id === "string" && /^[\w-]{1,160}$/.test(id) && typeof name === "string") send({ type: "file", id, name: name.slice(0, 160) }); }
            else if (event.type === "error") throw new Error("Provider review error");
            // Never forward reasoning, tool arguments, system prompts or raw provider errors.
          }
          send({ type: "done" });
        } catch { send({ type: "error", message: "The review connection stopped. Use Check existing review before starting another paid request." }); }
        finally { clearTimeout(timer); if (!closed) { closed = true; output.close(); } }
      },
      cancel() { controller.abort(); },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (err) { if (!(err instanceof HttpError)) return Response.json({ error: "Could not start the review. Please try later." }, { status: 502 }); return fail(err); }
}
