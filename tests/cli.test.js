import { ROOT, capture, card, fakeFetch, fx, tree } from "./helpers.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { main, parseArgs, parseCount } from "../src/cli.js";
import { VERSION } from "../src/version.js";

const API = "https://huggingface.co/api/models";

async function cli(argv, io = {}) {
  const stdout = capture();
  const stderr = capture();
  const code = await main(argv, { stdout, stderr, env: {}, ...io });
  return { code, out: stdout.text, err: stderr.text };
}

test("version in code matches package.json", () => {
  assert.equal(VERSION, JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version);
});

test("--help and --version", async () => {
  const h = await cli(["--help"]);
  assert.equal(h.code, 0);
  assert.match(h.out, /Usage:/);
  assert.match(h.out, /Not legal advice/);
  assert.match(h.out, /unknown is not OK/);
  assert.equal((await cli(["-v"])).out, `${VERSION}\n`);
});

test("usage errors exit 2", async () => {
  for (const argv of [[], ["frob"], ["check"], ["check", "--wat", "x"], ["check", "--use", "fun", "x"], ["check", "--users", "lots", "x"], ["check", "--region", "Europe", "x"], ["check", "--json=1", "x"], ["check", "--timeout", "0", "hf:a/b"], ["check", "--online", fx("apache-7b")], ["check", "hf:not-an-id"], ["check", "hf:a/../b"], ["explain"], ["explain", "nope"], ["list", "x"], ["check", "--use"], ["check", join(ROOT, "no-such-folder")]]) {
    const r = await cli(argv);
    assert.equal(r.code, 2, argv.join(" "));
    assert.ok(r.err.length > 0, argv.join(" "));
  }
});

test("parseCount and parseArgs", () => {
  assert.equal(parseCount("800M"), 800_000_000);
  assert.equal(parseCount("2.5k"), 2500);
  assert.equal(parseCount("1,000,000"), 1_000_000);
  assert.equal(parseCount("1b"), 1_000_000_000);
  assert.equal(parseCount("12"), 12);
  assert.equal(parseCount("-5"), null);
  assert.equal(parseCount("5x"), null);
  const o = parseArgs(["check", "--use=commercial", "--region", "de", "--users", "5M", "--", "--weird-folder"]);
  assert.deepEqual([o.use, o.region, o.users, o.positional], ["commercial", "DE", 5_000_000, ["--weird-folder"]]);
});

test("check prints the disclaimer, clauses and the result line", async () => {
  const r = await cli(["check", fx("research-3b"), "--use", "commercial"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /^Not legal advice\./);
  assert.match(r.out, /Commercial use: NO/);
  assert.match(r.out, /§ 2\.a: "FOR NON-COMMERCIAL PURPOSES ONLY"/);
  assert.match(r.out, /https:\/\/huggingface\.co\/Qwen\/Qwen2\.5-3B-Instruct\/blob\/main\/LICENSE/);
  assert.match(r.out, /BLOCKED Commercial use is not allowed/);
  assert.match(r.out, /Result: the licence blocks/);
});

test("several paths: blocked wins over unknown, unknown over OK", async () => {
  assert.equal((await cli(["check", fx("apache-7b"), fx("custom")])).code, 3);
  assert.equal((await cli(["check", fx("custom"), fx("nc-model"), "--use", "commercial"])).code, 1);
  const ok = await cli(["check", fx("apache-7b")]);
  assert.equal(ok.code, 0);
  assert.match(ok.out, /Add --use, --users or --region/);
});

test("--json output", async () => {
  const r = await cli(["check", "--json", fx("vision-11b"), "--region", "EU"]);
  const j = JSON.parse(r.out);
  assert.equal(j.tool, "model-license-checker");
  assert.match(j.disclaimer, /Not legal advice/);
  assert.equal(j.exitCode, 1);
  assert.equal(r.code, 1);
  assert.equal(j.reports[0].licence.id, "llama3.2");
  assert.equal(j.reports[0].facts.regions.limits[0].region, "EU");
});

test("explain and list", async () => {
  const e = await cli(["explain", "Llama 3.2"]);
  assert.equal(e.code, 0);
  assert.match(e.out, /Regional limits: EU \(multimodal models\)/);
  assert.match(e.out, /700,000,000/);
  const u = await cli(["explain", "bigcode-openrail-m"]);
  assert.equal(u.code, 3);
  assert.match(u.out, /UNKNOWN/);
  const j = JSON.parse((await cli(["explain", "mit", "--json"])).out);
  assert.equal(j.licence.facts.commercial.answer, "yes");
  const l = await cli(["list"]);
  assert.match(l.out, /qwen-research/);
  assert.match(l.out, /Recognised by name only/);
  assert.ok(JSON.parse((await cli(["list", "--json"])).out).licences.length > 30);
});

test("hf:<id> reads the local cache only, without --online", async () => {
  const rev = "d".repeat(40);
  const { dir, cleanup } = tree({ "models--acme--tiny/refs/main": rev, [`models--acme--tiny/snapshots/${rev}/README.md`]: card("license: mit") });
  const fetch = fakeFetch();
  try {
    const r = await cli(["check", "hf:acme/tiny", "--cache-dir", dir], { fetch });
    assert.equal(r.code, 0);
    assert.match(r.out, /Model: acme\/tiny/);
    assert.match(r.out, /Path: hf:acme\/tiny/);
    const missing = await cli(["check", "hf:acme/other", "--cache-dir", dir], { fetch });
    assert.equal(missing.code, 3);
    assert.match(missing.out, /Not in the local Hugging Face cache/);
    assert.equal(fetch.calls.length, 0);
    const viaEnv = await cli(["check", "hf:acme/tiny"], { fetch, env: { HF_HUB_CACHE: dir } });
    assert.equal(viaEnv.code, 0);
  } finally {
    cleanup();
  }
});

test("--online: one read-only GET to the Hub API, no credentials", async () => {
  const fetch = fakeFetch({
    [`${API}/acme/vision`]: () => new Response(JSON.stringify({ id: "acme/vision", gated: "manual", pipeline_tag: "image-text-to-text", cardData: { license: "llama3.2", extra_gated_eu_disallowed: true } }), { status: 200, headers: { "content-type": "application/json" } }),
  });
  const r = await cli(["check", "hf:acme/vision", "--online", "--region", "DE", "--cache-dir", join(ROOT, "no-cache-here")], { fetch, env: { HF_TOKEN: "hf_secret_value" } });
  assert.equal(r.code, 1);
  assert.equal(fetch.calls.length, 1);
  const c = fetch.calls[0];
  assert.equal(c.url, `${API}/acme/vision`);
  assert.equal(c.init.method, "GET");
  assert.equal(c.init.credentials, "omit");
  assert.equal(c.init.redirect, "manual");
  const headers = Object.keys(c.init.headers).map((h) => h.toLowerCase());
  assert.ok(!headers.includes("authorization") && !headers.includes("cookie"));
  assert.ok(!JSON.stringify(c.init.headers).includes("hf_secret_value"));
  assert.match(r.out, /BLOCKED This is a multimodal model/);
});

test("--online failures are unknown, never OK", async () => {
  const cases = {
    404: () => new Response("{}", { status: 404 }),
    429: () => new Response("{}", { status: 429 }),
    500: () => new Response("{}", { status: 500 }),
    badjson: () => new Response("not json", { status: 200 }),
    array: () => new Response("[]", { status: 200 }),
    throws: () => {
      throw new TypeError("fetch failed");
    },
    moved: () => new Response(null, { status: 307, headers: { location: "https://huggingface.co/api/models/acme/y" } }),
    redirect: () => {
      const res = new Response("{}", { status: 200 });
      Object.defineProperty(res, "url", { value: "https://evil.example/api" });
      return res;
    },
  };
  for (const [name, make] of Object.entries(cases)) {
    const fetch = fakeFetch({ [`${API}/acme/x`]: make });
    const r = await cli(["check", "hf:acme/x", "--online", "--cache-dir", join(ROOT, "no-cache-here")], { fetch });
    assert.equal(r.code, 3, name);
    assert.match(r.out, /Hub API:/, name);
  }
});

test("the installed command runs (real process)", async () => {
  const out = await new Promise((resolve, reject) => {
    execFile(process.execPath, [join(ROOT, "src", "cli.js"), "check", fx("gemma-2b")], (err, stdout) => {
      if (err && err.code !== 0) reject(err);
      else resolve(stdout);
    });
  });
  assert.match(out, /Gemma Terms of Use/);
});
