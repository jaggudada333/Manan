import { randomUUID } from "node:crypto";
import { agentIds, claimStart, owner, seal } from "@/lib/server/agent-access";
import { fail, HttpError, limit, readJson } from "@/lib/server/sarvam";
import { pageLines } from "@/lib/reading-guide";
import { langName } from "@/lib/languages";

export async function POST(req: Request) {
  try {
    const sid = owner(req); limit(req, "agent-voice-start", 3);
    const body = await readJson(req, 14000), lines = pageLines(body.lines);
    if (!lines || lines.join("\n").length > 8000 || !["hi-IN", "mr-IN", "en-IN"].includes(String(body.to)) || typeof body.book !== "string" || body.book.length > 200) throw new HttpError(400, "Load a short page and choose Hindi, Marathi or English first.");
    if (!process.env.SARVAM_VOICE_API_KEY?.trim()) throw new HttpError(503, "Add the Voice Agents workspace key in the server configuration before starting voice sessions.");
    const ids = agentIds(); claimStart("voice", body.requestId);
    const language = langName(String(body.to)), id = randomUUID();
    const greeting = body.to === "hi-IN" ? "नमस्ते! इस पन्ने से आपने क्या समझा, अपने शब्दों में बताइए।" : body.to === "mr-IN" ? "नमस्कार! या पानातून काय समजले ते तुमच्या शब्दांत सांगा." : "Hello! Tell me in your own words what you understood from this page.";
    return Response.json({ lease: seal({ kind: "voice", owner: sid, id }, 120000), config: { org_id: ids.org, workspace_id: ids.workspace, app_id: ids.app, user_identifier: `manan-${sid}`, user_identifier_type: "custom", input_sample_rate: 16000, output_sample_rate: 16000, initial_language_name: language, initial_bot_message: greeting, agent_variables: { page_text: lines.map((text, i) => `[${i + 1}] ${text}`).join("\n"), reader_language: language, book_title: body.book || "Not provided" } } }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) { return fail(err); }
}
