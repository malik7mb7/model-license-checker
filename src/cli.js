#!/usr/bin/env node
// model-license-checker command line.

import { realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { USES, analyze, explain } from "./analyze.js";
import { LICENCES, RECOGNISED, VERIFIED } from "./licences.js";
import { OnlineError, fetchHubInfo, isRepoId } from "./online.js";
import { DISCLAIMER, exitCodeFor, formatFacts, formatText } from "./report.js";
import { SourceError, cacheNameForRepo, defaultCacheDir, findTargets, readSources } from "./sources.js";
import { cleanText } from "./text.js";
import { VERSION } from "./version.js";

export const HELP = `model-license-checker ${VERSION}
Read a model's local files (model card, LICENSE, config.json, GGUF, Modelfile) and report
what its licence says about commercial use, attribution, user-count limits, regional
limits and use restrictions, quoting the exact clause. Not legal advice.

Usage:
  model-license-checker check <path>...       a model folder, a file, or a Hugging Face cache folder
  model-license-checker check hf:<org/name>   a model in the local Hugging Face cache
  model-license-checker explain <licence>     what the tool knows about a licence (e.g. llama3.2)
  model-license-checker list                  licences the tool knows

Options for check:
      --use <kind>         your use: ${USES.join(", ")}
      --users <n>          your monthly active users, e.g. 50000, 2.5M, 800M
      --region <code>      where you or your company are based: EU or a country code (e.g. DE, JO)
      --online             for hf:<org/name>, also read the Hub's public metadata (one GET, no token)
      --cache-dir <dir>    Hugging Face hub cache (default: $HF_HUB_CACHE, $HF_HOME/hub or ~/.cache/huggingface/hub)
      --timeout <ms>       time limit for --online (default 15000)
      --json               print JSON instead of text
  -h, --help               show this help
  -v, --version            show the version

Nothing is sent over the network unless you pass --online.

Exit codes: 0 licence identified and nothing blocks your situation, 1 the licence blocks
            your situation, 2 usage error, 3 licence unknown or sources disagree (unknown is not OK)
`;

export class UsageError extends Error {}

const VALUE = new Set(["--use", "--users", "--region", "--cache-dir", "--timeout"]);
const FLAGS = new Set(["--json", "--online", "-h", "--help", "-v", "--version"]);

/** "800M" -> 800000000, "2.5k" -> 2500, "1,000" -> 1000. */
export function parseCount(v) {
  const m = /^(\d+(?:\.\d+)?)\s*([kmb])?$/i.exec(String(v).replace(/[,_\s]/g, ""));
  if (!m) return null;
  const n = Number(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? "").toLowerCase()] ?? 1);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export function parseArgs(argv) {
  const o = { command: null, positional: [], json: false, online: false };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    if (a === "--") {
      for (const rest of argv.slice(i + 1)) {
        if (o.command === null) o.command = rest;
        else o.positional.push(rest);
      }
      break;
    }
    let v;
    if (a.startsWith("--") && a.includes("=")) [a, v] = [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)];
    if (FLAGS.has(a)) {
      if (v !== undefined) throw new UsageError(`${a} does not take a value`);
      if (a === "--json") o.json = true;
      else if (a === "--online") o.online = true;
      else if (a === "-h" || a === "--help") o.help = true;
      else o.version = true;
      continue;
    }
    if (VALUE.has(a)) {
      if (v === undefined) {
        v = argv[++i];
        if (v === undefined) throw new UsageError(`Missing value for ${a}`);
      }
      if (a === "--use") {
        const u = v.toLowerCase();
        if (!USES.includes(u)) throw new UsageError(`--use must be one of: ${USES.join(", ")}`);
        o.use = u;
      } else if (a === "--users") {
        const n = parseCount(v);
        if (n === null || n < 0) throw new UsageError("--users needs a number, e.g. 50000 or 2.5M");
        o.users = n;
      } else if (a === "--region") {
        if (!/^[A-Za-z]{2}$/.test(v)) throw new UsageError("--region needs EU or a two-letter country code, e.g. DE");
        o.region = v.toUpperCase();
      } else if (a === "--cache-dir") {
        if (!v.trim()) throw new UsageError("--cache-dir must not be empty");
        o.cacheDir = v;
      } else {
        const n = Number(v);
        if (!Number.isFinite(n) || n <= 0) throw new UsageError(`${a} needs a positive number`);
        o.timeout = Math.floor(n);
      }
      continue;
    }
    if (a.startsWith("-")) throw new UsageError(`Unknown option: ${a}`);
    if (o.command === null) o.command = a;
    else o.positional.push(a);
  }
  return o;
}

async function checkHub(id, o, io, ctx) {
  const cacheDir = o.cacheDir ?? defaultCacheDir(io.env ?? process.env);
  const repoDir = join(cacheDir, cacheNameForRepo(id));
  let sources = [];
  let target = { label: id, path: `hf:${id}` };
  let local = false;
  try {
    const [t] = findTargets(repoDir);
    sources = readSources(t);
    target = { ...t, path: `hf:${id}` };
    local = true;
  } catch (e) {
    if (!(e instanceof SourceError)) throw e;
  }
  if (o.online) {
    try {
      const data = await fetchHubInfo(id, { fetch: io.fetch ?? globalThis.fetch, timeout: o.timeout ?? 15000 });
      sources.push({ type: "hub-api", file: "Hub API", data });
    } catch (e) {
      if (!(e instanceof OnlineError)) throw e;
      sources.push({ type: "hub-api", file: "Hub API", error: e.message });
    }
  } else if (!local) {
    target.note = `Not in the local Hugging Face cache (${cacheDir}). Pass the model folder, or add --online to read the Hub's public metadata.`;
  }
  return analyze(sources, target, ctx);
}

/**
 * Run the CLI. Returns the exit code. `io` lets tests replace stdout, stderr, fetch and env.
 */
export async function main(argv, io = {}) {
  const out = io.stdout ?? process.stdout;
  const err = io.stderr ?? process.stderr;
  let o;
  try {
    o = parseArgs(argv);
    if (o.help || o.version) {
      out.write(o.help ? HELP : `${VERSION}\n`);
      return 0;
    }
    if (!o.command) throw new UsageError("Missing command: check, explain or list.");
    if (o.command === "list") {
      if (o.positional.length) throw new UsageError("list takes no arguments");
      return listLicences(o, out);
    }
    if (o.command === "explain") {
      if (o.positional.length !== 1) throw new UsageError("explain needs one licence name, e.g. explain llama3.2");
      return explainLicence(o.positional[0], o, out, err);
    }
    if (o.command !== "check") throw new UsageError(`Unknown command: ${o.command}`);
    if (!o.positional.length) throw new UsageError("check needs at least one path or hf:<org/name>");
    const hub = o.positional.filter((p) => p.startsWith("hf:"));
    for (const h of hub) if (!isRepoId(h.slice(3))) throw new UsageError(`"${cleanText(h, 200)}" is not a Hub model id like hf:org/name`);
    if (o.online && !hub.length) throw new UsageError("--online only applies to hf:<org/name> targets");
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    err.write(`${cleanText(e.message, 1000)}\nRun "model-license-checker --help" for usage.\n`);
    return 2;
  }

  const ctx = { use: o.use, region: o.region, users: o.users };
  const reports = [];
  const missing = [];
  for (const p of o.positional) {
    if (p.startsWith("hf:")) {
      reports.push(await checkHub(p.slice(3), o, io, ctx));
      continue;
    }
    let targets;
    try {
      targets = findTargets(p);
    } catch (e) {
      if (!(e instanceof SourceError)) throw e;
      err.write(`${cleanText(e.message, 1000)}\n`);
      // Keep checking the other paths; this one is reported as unknown.
      missing.push(p);
      reports.push(analyze([{ type: "path", file: p, error: e.message }], { label: p, path: p }, ctx));
      continue;
    }
    for (const t of targets) reports.push(analyze(readSources(t), t, ctx));
  }
  if (missing.length === o.positional.length) return 2;
  const code = exitCodeFor(reports);
  if (o.json) out.write(`${JSON.stringify({ tool: "model-license-checker", version: VERSION, disclaimer: DISCLAIMER, verified: VERIFIED, exitCode: code, reports }, null, 2)}\n`);
  else out.write(formatText(reports));
  return code;
}

function listLicences(o, out) {
  const rows = [...LICENCES.map((l) => ({ id: l.id, name: l.name, checked: true, url: l.url })), ...RECOGNISED.map((l) => ({ id: l.id, name: l.name, checked: false, url: l.url }))];
  if (o.json) {
    out.write(`${JSON.stringify({ verified: VERIFIED, licences: rows }, null, 2)}\n`);
    return 0;
  }
  const w = Math.max(...rows.map((r) => r.id.length));
  out.write(`Licences with checked clauses (quotes verified ${VERIFIED}):\n`);
  for (const r of rows.filter((x) => x.checked)) out.write(`  ${r.id.padEnd(w)}  ${r.name}\n`);
  out.write("\nRecognised by name only (every answer is \"unknown\"; read the text):\n");
  for (const r of rows.filter((x) => !x.checked)) out.write(`  ${r.id.padEnd(w)}  ${r.name}\n`);
  return 0;
}

function explainLicence(name, o, out, err) {
  const e = explain(name);
  if (!e) {
    err.write(`Unknown licence "${cleanText(name, 200)}". Run "model-license-checker list" to see the known ones.\n`);
    return 2;
  }
  if (o.json) {
    out.write(`${JSON.stringify({ disclaimer: DISCLAIMER, verified: VERIFIED, licence: e }, null, 2)}\n`);
    return e.checked ? 0 : 3;
  }
  const lines = [DISCLAIMER, "", `Licence: ${e.name} (${e.id})`, `  Text: ${e.url}`];
  if (e.policy) lines.push(`  Use policy: ${e.policy}`);
  if (e.note) lines.push(`  Note: ${e.note}`);
  lines.push("", ...formatFacts(e.facts));
  out.write(`${lines.join("\n")}\n`);
  return e.checked ? 0 : 3;
}

const isMain = (() => {
  try {
    return realpathSync(process.argv[1] ?? "") === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      process.stderr.write(`model-license-checker: ${cleanText(e?.message ?? e, 1000)}\n`);
      process.exitCode = 2;
    },
  );
}
