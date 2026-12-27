import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { HttpError } from "./sarvam";

const COOKIE = "manan_agent_owner";
function secret() { const key = process.env.AGENT_SIGNING_SECRET || process.env.SARVAM_API_KEY; if (!key) throw new HttpError(503, "Private study tools are not configured."); return key; }
function mac(payload: string) { return createHmac("sha256", secret()).update(`manan:agents:v1:${payload}`).digest(); }
export function seal(data: Record<string, unknown>, ttlMs = 3600000) { const payload = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + ttlMs })).toString("base64url"); return `${payload}.${mac(payload).toString("base64url")}`; }
export function unseal(value: unknown) {
  if (typeof value !== "string" || value.length > 2400) throw new HttpError(401, "Unlock private study tools again.");
  const [payload, signature, extra] = value.split("."), actual = Buffer.from(signature || "", "base64url"), expected = mac(payload || "");
  if (!payload || extra !== undefined || actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new HttpError(401, "Invalid study session.");
  let data: Record<string, unknown>;
  try { data = JSON.parse(Buffer.from(payload, "base64url").toString()); } catch { throw new HttpError(401, "Invalid study session."); }
  if (!data || typeof data !== "object" || typeof data.exp !== "number" || data.exp <= Date.now()) throw new HttpError(401, "This study session expired. Unlock the tools again.");
  return data;
}
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) throw new HttpError(403, "Use these tools from Manan.");
}
export function enabled() { return process.env.AGENT_TOOLS_ENABLED === "true" && (process.env.MANAN_AGENT_ACCESS_CODE?.length || 0) >= 16; }
export function owner(req: Request) {
  sameOrigin(req);
  if (!enabled()) throw new HttpError(503, "Private study tools are switched off on this server.");
  const token = req.headers.get("cookie")?.split(";").map((s) => s.trim()).find((s) => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const data = unseal(token);
  if (data.kind !== "owner" || typeof data.sid !== "string" || !/^[\w-]{1,80}$/.test(data.sid)) throw new HttpError(401, "Unlock private study tools again.");
  return data.sid;
}
export function unlock(code: unknown) {
  if (!enabled()) throw new HttpError(503, "Private study tools are switched off on this server.");
  const digest = (value: string) => createHmac("sha256", secret()).update(value).digest();
  if (typeof code !== "string" || code.length > 200 || !timingSafeEqual(digest(code), digest(process.env.MANAN_AGENT_ACCESS_CODE!))) throw new HttpError(401, "The access code is incorrect.");
  return seal({ kind: "owner", sid: randomUUID() });
}
export function ownerCookie(token: string) { return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api/agents; Max-Age=${token ? 3600 : 0}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`; }
type Budget = { day: string; starts: number; last: Record<string, number>; keys: Set<string> };
const shared = globalThis as typeof globalThis & { mananAgentBudget?: Budget };
// Conservative local guard, not a distributed/billing quota. The owner gate is mandatory.
export function claimStart(kind: "voice" | "review", requestId: unknown) {
  if (typeof requestId !== "string" || !/^[\w-]{16,80}$/.test(requestId)) throw new HttpError(400, "Missing request identifier.");
  const day = new Date().toISOString().slice(0, 10), now = Date.now();
  const budget = shared.mananAgentBudget?.day === day ? shared.mananAgentBudget : (shared.mananAgentBudget = { day, starts: 0, last: {}, keys: new Set() });
  const max = Math.min(20, Math.max(1, Number(process.env.AGENT_DAILY_START_LIMIT) || 4));
  if (budget.keys.has(requestId)) throw new HttpError(409, "This request already started. Check its existing result instead.");
  if (budget.starts >= max) throw new HttpError(429, "The private study allowance is used for today. Try again tomorrow.");
  if (now - (budget.last[kind] || 0) < 60000) throw new HttpError(429, "Wait a minute before starting another session of this kind.");
  budget.starts++; budget.last[kind] = now; budget.keys.add(requestId);
}
export function agentIds() {
  const org = process.env.SARVAM_VOICE_ORG_ID, workspace = process.env.SARVAM_VOICE_WORKSPACE_ID, app = process.env.SARVAM_VOICE_APP_ID, cowork = process.env.SARVAM_COWORK_AGENT_ID;
  if (![org, workspace, app, cowork].every((s) => typeof s === "string" && /^[\w-]{1,160}$/.test(s))) throw new HttpError(503, "Agent identifiers are not configured on this server.");
  return { org: org!, workspace: workspace!, app: app!, cowork: cowork! };
}
export function boundReceipt(value: unknown, sid: string, kind: string) { const data = unseal(value); if (data.kind !== kind || data.owner !== sid || typeof data.id !== "string" || !/^[\w-]{1,160}$/.test(data.id)) throw new HttpError(403, "This result belongs to a different study session."); return data.id; }
