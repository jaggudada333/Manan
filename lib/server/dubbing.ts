import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./sarvam";
import { isLang, type LangCode } from "../languages";

type Job = { id: string; to: LangCode; exp: number };
function signature(payload: string) {
  const key = process.env.DUBBING_TOKEN_SECRET || process.env.SARVAM_API_KEY;
  if (!key) throw new HttpError(503, "Audio sharing is not configured yet.");
  return createHmac("sha256", key).update(`manan:dubbing:v1:${payload}`).digest();
}
// A short-lived bearer receipt binds status access to a job created by this app.
export function jobReceipt(id: string, to: LangCode) {
  const payload = Buffer.from(JSON.stringify({ id, to, exp: Date.now() + 86400000 })).toString("base64url");
  return `${payload}.${signature(payload).toString("base64url")}`;
}
export function readReceipt(value: unknown): Job {
  if (typeof value !== "string" || value.length > 1600) throw new HttpError(400, "Missing audio job receipt.");
  const [payload, mac, extra] = value.split(".");
  const actual = Buffer.from(mac || "", "base64url"), expected = signature(payload || "");
  if (!payload || extra !== undefined || actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new HttpError(403, "Invalid audio job receipt.");
  let job: Job;
  try { job = JSON.parse(Buffer.from(payload, "base64url").toString()) as Job; }
  catch { throw new HttpError(403, "Invalid audio job receipt."); }
  if (typeof job.id !== "string" || !/^[\w-]{1,160}$/.test(job.id) || !isLang(job.to) || !Number.isFinite(job.exp) || job.exp <= Date.now()) throw new HttpError(410, "This audio job receipt has expired. Create a new dub if needed.");
  return job;
}
export function dubbingLanguage(code: LangCode) { return code === "od-IN" ? "or-IN" as const : code; }
export function validateReflectionWav(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.slice(at, at + 4));
  if (bytes.length < 44 || bytes.length > 832044 || tag(0) !== "RIFF" || tag(8) !== "WAVE" || tag(12) !== "fmt " || tag(36) !== "data" || view.getUint32(4, true) !== bytes.length - 8 || view.getUint32(16, true) !== 16 || view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 1 || view.getUint32(24, true) !== 16000 || view.getUint32(28, true) !== 32000 || view.getUint16(32, true) !== 2 || view.getUint16(34, true) !== 16 || view.getUint32(40, true) !== bytes.length - 44 || (bytes.length - 44) % 2) throw new HttpError(400, "Please record a new reflection before dubbing.");
  if ((bytes.length - 44) / 32000 < 1) throw new HttpError(400, "Record at least one second of speech.");
}
export function uploadDestination(value: string | undefined) {
  if (!value) throw new HttpError(502, "Sarvam did not provide an audio upload destination.");
  const url = new URL(value);
  const storageHost = /^[a-z0-9]+\.blob\.core\.windows\.net$/.test(url.hostname) || url.hostname === "saas-prod-studio-app.s3.amazonaws.com";
  if (url.protocol !== "https:" || !storageHost || url.username || url.password) throw new HttpError(502, "Unexpected audio upload destination.");
  return url;
}
export function downloadLink(value: string | undefined) {
  try { const url = new URL(value || ""); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}
