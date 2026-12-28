import "server-only";
import { HttpError } from "./sarvam";

// This is a Cowork-created agent. The managed_agents origin selects a different,
// versioned runtime and incorrectly rejects this agent as not deployed.
const BASE = "https://chat.sarvamclaw.sarvam.ai";
export async function cowork(path: string, init: RequestInit = {}, signal?: AbortSignal) {
  const key = process.env.SARVAM_API_KEY; if (!key) throw new HttpError(503, "Reading reviews are not configured.");
  const result = await fetch(`${BASE}${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, signal: signal || AbortSignal.timeout(20000), cache: "no-store", redirect: "error" });
  if (!result.ok) throw new HttpError(result.status === 429 ? 429 : 502, result.status === 429 ? "Sarvam is busy. Check your existing result shortly." : "Cowork could not complete this request. Check agent access and credits in Indus.");
  return result;
}
export function object(value: unknown): Record<string, unknown> { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
export function unwrap(value: unknown) { const data = object(value); return Object.keys(object(data.data)).length ? object(data.data) : data; }
export type ReviewFile = { id: string; name: string };
export function artifactList(value: unknown): ReviewFile[] {
  const root = object(value), list = Array.isArray(value) ? value : Array.isArray(root.data) ? root.data : root.artifacts || object(root.data).artifacts || root.items;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const file = object(item), id = file.artifactId || file.id, name = file.filename || file.originalName || file.name;
    return typeof id === "string" && /^[\w-]{1,160}$/.test(id) && typeof name === "string" && /\.(docx|md|txt)$/i.test(name) ? [{ id, name: name.slice(0, 160) }] : [];
  }).slice(0, 5);
}
export function historyText(value: unknown) {
  const root = unwrap(value), list = root.messages;
  if (!Array.isArray(list)) return "";
  return list.filter((message) => object(message).role === "assistant").flatMap((message) => {
    const parts = object(message).parts;
    return Array.isArray(parts) ? parts.filter((p) => object(p).type === "text").map((p) => typeof object(p).text === "string" ? object(p).text : "") : [];
  }).join("\n\n").slice(0, 24000);
}
