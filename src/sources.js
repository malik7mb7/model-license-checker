// Find and read the files that can say something about a model's licence.
// Only files with known names are opened, each with a size limit. Secrets (.env, tokens,
// keys) are never opened, even when named directly. Links that point outside the model
// folder are refused, except Hugging Face cache links into the same repo's blobs/ folder.

import { closeSync, existsSync, lstatSync, openSync, readSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { splitFrontMatter } from "./frontmatter.js";
import { GgufError, readGgufGeneral } from "./gguf.js";

const LIMITS = { card: 1024 * 1024, licence: 512 * 1024, config: 1024 * 1024, modelfile: 256 * 1024, json: 5 * 1024 * 1024 };
const MAX_GGUF_FILES = 20;
const MAX_CACHE_MODELS = 1000;

const LICENCE_NAMES = new Set(["license", "license.txt", "license.md", "licence", "licence.txt", "licence.md", "license-model", "license_model", "license-model.txt", "license-model.md", "model_license", "model-license", "model_license.txt", "model_license.md", "model-license.md", "model-license.txt"]);
const POLICY_NAMES = new Set(["use_policy.md", "use_policy.txt", "use-policy.md", "acceptable_use_policy.md", "prohibited_use_policy.md"]);
const NOTICE_NAMES = new Set(["notice", "notice.txt", "notice.md"]);
// Code licences sit next to model licences in some repos (DeepSeek: LICENSE-CODE). They are not about the weights.
const CODE_LICENCE = /^licen[cs]e[-_]code(\.(txt|md))?$/i;
const SECRET = /^(\.env(\..*)?|\.netrc|\.npmrc|\.pypirc|token|stored_tokens|credentials(\.json)?|.*\.(pem|key|p12|pfx)|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?)$/i;
// Any name with a secret-like word in it, such as hf_token.txt or api-key.json.
const SECRET_WORD = /(^|[._-])(token|secrets?|credentials?|passwords?|passwd|api[_-]?keys?|access[_-]?keys?|private[_-]?key)([._-]|$)/i;

export class SourceError extends Error {}

/** Classify a file name: card, licence, policy, notice, config, modelfile, gguf, json, or null. */
export function fileKind(name) {
  const n = name.toLowerCase();
  if (SECRET.test(name) || SECRET_WORD.test(name)) return "secret";
  if (n === "readme.md") return "card";
  if (CODE_LICENCE.test(name)) return null;
  if (LICENCE_NAMES.has(n)) return "licence";
  if (POLICY_NAMES.has(n)) return "policy";
  if (NOTICE_NAMES.has(n)) return "notice";
  if (n === "config.json") return "config";
  if (n === "modelfile" || n.endsWith(".modelfile")) return "modelfile";
  if (n.endsWith(".gguf")) return "gguf";
  return null;
}

/** The Hugging Face hub cache folder: $HF_HUB_CACHE, $HF_HOME/hub, or ~/.cache/huggingface/hub. */
export function defaultCacheDir(env = process.env) {
  if (env.HF_HUB_CACHE) return env.HF_HUB_CACHE;
  // The older name, still honoured by huggingface_hub.
  if (env.HUGGINGFACE_HUB_CACHE) return env.HUGGINGFACE_HUB_CACHE;
  if (env.HF_HOME) return join(env.HF_HOME, "hub");
  return join(env.XDG_CACHE_HOME || join(homedir(), ".cache"), "huggingface", "hub");
}

/** The "models--org--name" folder that contains path, or null. */
export function cacheRepoOf(path) {
  const parts = resolve(path).split(sep);
  for (let i = parts.length - 1; i >= 0; i--) if (/^models--./.test(parts[i])) return parts.slice(0, i + 1).join(sep) || sep;
  return null;
}

/** "models--meta-llama--Llama-3.1-8B" -> "meta-llama/Llama-3.1-8B". */
export function repoIdFromCacheName(name) {
  return name.replace(/^models--/, "").split("--").join("/");
}

/** Folder name in the hub cache for "org/name". */
export function cacheNameForRepo(id) {
  return `models--${id.split("/").join("--")}`;
}

const isDir = (p) => {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
};

function pickSnapshot(repoDir) {
  const snaps = join(repoDir, "snapshots");
  if (!isDir(snaps)) return { dir: repoDir, note: null };
  let ref = null;
  try {
    // refs/main holds one commit hash; read at most 256 bytes of a regular file.
    const p = join(repoDir, "refs", "main");
    if (statSync(p).isFile()) {
      const fd = openSync(p, "r");
      try {
        const buf = Buffer.alloc(256);
        ref = buf.subarray(0, readSync(fd, buf, 0, 256, 0)).toString("utf8").trim();
      } finally {
        closeSync(fd);
      }
    }
  } catch {
    // no refs/main: fall back to the newest snapshot
  }
  if (ref && /^[A-Za-z0-9._-]{1,100}$/.test(ref) && ref !== "." && ref !== ".." && isDir(join(snaps, ref))) return { dir: join(snaps, ref), note: null };
  const all = readdirSync(snaps).filter((d) => isDir(join(snaps, d)));
  if (!all.length) return { dir: repoDir, note: "The cache folder has no snapshot." };
  all.sort((a, b) => statSync(join(snaps, b)).mtimeMs - statSync(join(snaps, a)).mtimeMs || a.localeCompare(b));
  return { dir: join(snaps, all[0]), note: all.length > 1 ? `No refs/main; used the newest snapshot ${all[0]}.` : null };
}

/**
 * Turn one path into the models to check. A path can be a model folder, a single file,
 * a cache repo folder (models--org--name), or a cache root (a folder of models--* folders).
 */
export function findTargets(path) {
  const abs = resolve(path);
  if (!existsSync(abs)) throw new SourceError(`Not found: ${path}`);
  const st = statSync(abs);
  if (st.isFile()) {
    if (fileKind(basename(abs)) === "secret") throw new SourceError(`Refusing to read ${basename(abs)}: it may hold secrets.`);
    return [{ label: basename(dirname(abs)) || abs, path, dir: dirname(abs), root: cacheRepoOf(abs) ?? dirname(abs), file: abs }];
  }
  if (!st.isDirectory()) throw new SourceError(`Not a file or folder: ${path}`);
  if (/^models--./.test(basename(abs))) {
    const { dir, note } = pickSnapshot(abs);
    return [{ label: repoIdFromCacheName(basename(abs)), path, dir, root: abs, note }];
  }
  const repo = cacheRepoOf(abs);
  if (repo) return [{ label: repoIdFromCacheName(basename(repo)), path, dir: abs, root: repo }];
  let base = abs;
  if (!readdirSync(abs).some((d) => /^models--./.test(d)) && isDir(join(abs, "hub"))) base = join(abs, "hub");
  const models = readdirSync(base).filter((d) => /^models--./.test(d) && isDir(join(base, d))).sort();
  if (models.length) {
    if (models.length > MAX_CACHE_MODELS) throw new SourceError(`More than ${MAX_CACHE_MODELS} models in ${path}; pass one model folder at a time.`);
    return models.map((m) => {
      const { dir, note } = pickSnapshot(join(base, m));
      return { label: repoIdFromCacheName(m), path: join(path, base === abs ? "" : "hub", m), dir, root: join(base, m), note };
    });
  }
  return [{ label: basename(abs), path, dir: abs, root: abs }];
}

function insideRoot(real, root) {
  let r;
  try {
    r = realpathSync(root);
  } catch {
    return false;
  }
  return real === r || real.startsWith(r.endsWith(sep) ? r : r + sep);
}

/** The real path of a file that may be read: inside `root`, not a secret even by its link target. */
function safeReal(file, root) {
  const real = realpathSync(file);
  if (!insideRoot(real, root)) throw new SourceError(`${basename(file)} links outside the model folder; not read.`);
  if (fileKind(basename(real)) === "secret") throw new SourceError(`${basename(file)} points to a file that may hold secrets; not read.`);
  return real;
}

/** Read at most `limit` bytes of a file that must resolve inside `root`. */
function readHead(file, root, limit) {
  const real = safeReal(file, root);
  const st = statSync(real);
  if (!st.isFile()) throw new SourceError(`${basename(file)} is not a regular file.`);
  const fd = openSync(real, "r");
  try {
    const size = Math.min(st.size, limit);
    const buf = Buffer.alloc(size);
    let got = 0;
    while (got < size) {
      const n = readSync(fd, buf, got, size - got, got);
      if (!n) break;
      got += n;
    }
    return { text: buf.subarray(0, got).toString("utf8"), truncated: st.size > limit };
  } finally {
    closeSync(fd);
  }
}

/** Extract the text of a LICENSE instruction from an Ollama Modelfile, or null. */
export function modelfileLicence(text) {
  // A plain line scan: no regular expression runs over the whole file.
  const s = String(text ?? "");
  let start = 0;
  while (start <= s.length) {
    let end = s.indexOf("\n", start);
    if (end === -1) end = s.length;
    const line = s.slice(start, end).trimStart();
    if (line.length > 7 && line.slice(0, 7).toUpperCase() === "LICENSE" && /\s/.test(line[7])) {
      const rest = line.slice(8).trimStart();
      if (rest.startsWith('"""')) {
        const from = start + (s.slice(start, end).length - rest.length) + 3;
        const close = s.indexOf('"""', from);
        if (close === -1) return null;
        return s.slice(from, close).trim() || null;
      }
      return rest.trim() || null;
    }
    start = end + 1;
  }
  return null;
}

function readOne(kind, file, root) {
  const name = basename(file);
  try {
    if (kind === "card") {
      const { text } = readHead(file, root, LIMITS.card);
      const { data, duplicates, unreadable } = splitFrontMatter(text);
      return { type: "card", file: name, data, ...(duplicates.length ? { duplicates } : {}), ...(unreadable.length ? { unreadable } : {}) };
    }
    if (kind === "licence" || kind === "policy" || kind === "notice") {
      const { text } = readHead(file, root, LIMITS.licence);
      return { type: kind === "licence" ? "licence-file" : kind, file: name, text };
    }
    if (kind === "config" || kind === "json") {
      const { text, truncated } = readHead(file, root, kind === "json" ? LIMITS.json : LIMITS.config);
      if (truncated) throw new SourceError(`${name} is too large to read.`);
      let data;
      try {
        data = JSON.parse(text.replace(/^\uFEFF/, ""));
      } catch {
        throw new SourceError(`${name} is not valid JSON.`);
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new SourceError(`${name} is not a JSON object.`);
      return { type: kind === "config" ? "config" : "hub-api", file: name, data };
    }
    if (kind === "modelfile") {
      const { text } = readHead(file, root, LIMITS.modelfile);
      return { type: "modelfile", file: name, text: modelfileLicence(text) };
    }
    if (kind === "gguf") {
      const real = safeReal(file, root);
      if (!statSync(real).isFile()) throw new SourceError(`${name} is not a regular file.`);
      return { type: "gguf", file: name, data: readGgufGeneral(real) };
    }
  } catch (e) {
    const msg = e instanceof SourceError || e instanceof GgufError ? e.message : `could not read ${name} (${e.code ?? e.message})`;
    return { type: kind, file: name, error: msg };
  }
  return null;
}

/** Read every known file of one target. */
export function readSources(target) {
  if (target.file) {
    const name = basename(target.file);
    let kind = fileKind(name);
    if (kind === "secret") return [{ type: "secret", file: name, error: "refused: this file may hold secrets" }];
    if (!kind && /\.json$/i.test(name)) kind = "json";
    if (!kind && /\.(txt|md)$/i.test(name)) kind = "licence";
    if (!kind) return [{ type: "unknown", file: name, error: "unknown file type; pass a model folder, README.md, LICENSE, config.json, a .gguf file, a Modelfile or a saved Hub API .json" }];
    const one = readOne(kind, target.file, target.root);
    return one ? [one] : [];
  }
  const out = [];
  let names;
  try {
    names = readdirSync(target.dir).sort();
  } catch (e) {
    return [{ type: "folder", file: target.dir, error: `could not list the folder (${e.code ?? e.message})` }];
  }
  let ggufs = 0;
  for (const name of names) {
    const kind = fileKind(name);
    if (!kind || kind === "secret") continue;
    const full = join(target.dir, name);
    try {
      if (lstatSync(full).isDirectory()) continue;
    } catch {
      continue;
    }
    if (kind === "gguf" && ++ggufs > MAX_GGUF_FILES) continue;
    const one = readOne(kind, full, target.root);
    if (one) out.push(one);
  }
  if (ggufs > MAX_GGUF_FILES) out.push({ type: "skipped", file: `${ggufs - MAX_GGUF_FILES} .gguf files`, note: `Only the first ${MAX_GGUF_FILES} .gguf files (by name) were read; ${ggufs - MAX_GGUF_FILES} more were skipped. Check them one at a time.` });
  return out;
}
