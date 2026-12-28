import { agentIds, boundReceipt, owner } from "@/lib/server/agent-access";
import { fail, HttpError, limit } from "@/lib/server/sarvam";

const used = new Set<string>();
export async function GET(req: Request, context: { params: Promise<{ path: string[] }> }) {
  try {
    const sid = owner(req); limit(req, "agent-voice-url", 5);
    const lease = req.headers.get("x-manan-voice-lease"), id = boundReceipt(lease, sid, "voice"), ids = agentIds();
    const expected = `orgs/${ids.org}/workspaces/${ids.workspace}/apps/${ids.app}/url`;
    if ((await context.params).path.join("/") !== expected || new URL(req.url).searchParams.get("interaction_type") !== "call") throw new HttpError(400, "Unsupported voice session request.");
    if (used.has(id)) throw new HttpError(409, "This voice session already started. Start a new session if needed.");
    used.add(id); if (used.size > 1000) used.delete(used.values().next().value!);
    const key = process.env.SARVAM_VOICE_API_KEY?.trim(); if (!key) throw new HttpError(503, "Add the Voice Agents workspace key in the server configuration before starting voice sessions.");
    const result = await fetch(`https://apps.sarvam.ai/api/app-runtime/${expected}?interaction_type=call`, { headers: { "X-API-Key": key }, signal: AbortSignal.timeout(20000), cache: "no-store", redirect: "error" });
    if (result.status === 401 || result.status === 403) throw new HttpError(503, "The Voice Agents workspace key was rejected. Check its workspace and runtime permissions in Indus.");
    if (!result.ok) throw new HttpError(502, "Sarvam could not open the voice session. Check the agent's committed version, access and credits.");
    const data = await result.json(); const url = new URL(data.url);
    if (url.protocol !== "wss:" || !url.hostname.endsWith(".sarvam.ai") || typeof data.reference_id !== "string") throw new HttpError(502, "Unexpected voice session response.");
    return Response.json({ url: data.url, reference_id: data.reference_id }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) { if (!(err instanceof HttpError)) return Response.json({ error: "Voice connection failed. Please try later." }, { status: 502 }); return fail(err); }
}
