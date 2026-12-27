import { enabled, owner, ownerCookie, sameOrigin, unlock } from "@/lib/server/agent-access";
import { fail, limit, readJson } from "@/lib/server/sarvam";

export async function GET(req: Request) { let unlocked = false; try { owner(req); unlocked = true; } catch {} return Response.json({ enabled: enabled(), unlocked }, { headers: { "Cache-Control": "no-store" } }); }
export async function POST(req: Request) { try { sameOrigin(req); limit(req, "agent-unlock", 5); const token = unlock((await readJson(req, 500)).code); return Response.json({ unlocked: true }, { headers: { "Set-Cookie": ownerCookie(token), "Cache-Control": "no-store" } }); } catch (err) { return fail(err); } }
export async function DELETE(req: Request) { try { sameOrigin(req); return Response.json({ unlocked: false }, { headers: { "Set-Cookie": ownerCookie(""), "Cache-Control": "no-store" } }); } catch (err) { return fail(err); } }
