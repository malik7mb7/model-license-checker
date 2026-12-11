// Optional, read-only lookup of one model's metadata on the Hugging Face Hub API.
// Used only when the user passes --online. No token, cookie or other credential is ever
// sent, and nothing is downloaded except the metadata JSON.

import { VERSION } from "./version.js";

export const HUB_API = "https://huggingface.co/api/models";
const MAX_BYTES = 5 * 1024 * 1024;
const REPO_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;

export class OnlineError extends Error {}

/** Is this a valid "org/name" Hub repo id? */
export function isRepoId(id) {
  return REPO_ID.test(id) && !id.includes("..") && !id.includes("--");
}

/** Read a response body as UTF-8, stopping (and cancelling) as soon as it passes `max` bytes. */
async function readCapped(res, max) {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel().catch(() => {});
        throw new OnlineError("The Hub answer is too large.");
      }
      chunks.push(value);
    }
  } catch (e) {
    if (e instanceof OnlineError) throw e;
    throw new OnlineError(`Could not read the Hub answer (${e.name === "TimeoutError" ? "timed out" : e.message}).`);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString("utf8");
}

/** GET the Hub API record of a model. Returns the parsed JSON object; throws OnlineError. */
export async function fetchHubInfo(id, { fetch = globalThis.fetch, timeout = 15000 } = {}) {
  if (!isRepoId(id)) throw new OnlineError(`"${id}" is not a Hub model id like org/name.`);
  const url = `${HUB_API}/${id}`;
  let res;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json", "user-agent": `model-license-checker/${VERSION}` },
      credentials: "omit",
      redirect: "manual",
      signal: AbortSignal.timeout(timeout),
    });
  } catch (e) {
    throw new OnlineError(`Could not reach the Hugging Face Hub (${e.name === "TimeoutError" ? "timed out" : e.message}).`);
  }
  if (res.status >= 300 && res.status < 400 || res.type === "opaqueredirect") {
    throw new OnlineError("The Hub answered with a redirect (the model may have been renamed); not followed. Use the current name.");
  }
  if (res.url) {
    let host = "";
    try {
      host = new URL(res.url).hostname;
    } catch {
      // keep empty
    }
    if (host && host !== "huggingface.co") throw new OnlineError("The Hub answered with a redirect to another site; not followed.");
  }
  if (res.status === 401 || res.status === 403 || res.status === 404) throw new OnlineError(`The Hub returned ${res.status}: the model does not exist, or it is private (no token is sent).`);
  if (res.status === 429) throw new OnlineError("The Hub rate-limited the request (429). Try again later.");
  if (!res.ok) throw new OnlineError(`The Hub returned ${res.status}.`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) throw new OnlineError("The Hub answer is too large.");
  const text = await readCapped(res, MAX_BYTES);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new OnlineError("The Hub answer is not valid JSON.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new OnlineError("The Hub answer is not a JSON object.");
  return data;
}
