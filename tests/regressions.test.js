// Regression tests for cases where an earlier version said OK (exit 0) when it should not
// have, leaked file contents, or ran slowly on crafted input. All inputs are made up.
import { MIT_TEXT, capture, card, fakeFetch, tree } from "./helpers.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkPath } from "../src/index.js";
import { analyze, baseLicence, normaliseContext } from "../src/analyze.js";
import { LICENCES, classifyText } from "../src/licences.js";
import { splitFrontMatter } from "../src/frontmatter.js";
import { buildGguf } from "../src/gguf.js";
import { defaultCacheDir, fileKind, modelfileLicence } from "../src/sources.js";
import { fetchHubInfo, OnlineError } from "../src/online.js";
import { main } from "../src/cli.js";
import { cleanText } from "../src/text.js";

const one = (path, ctx) => checkPath(path, ctx)[0];
const withTree = (files, fn) => {
  const t = tree(files);
  let result;
  try {
    result = fn(t.dir);
  } catch (e) {
    t.cleanup();
    throw e;
  }
  if (result && typeof result.then === "function") return result.finally(t.cleanup);
  t.cleanup();
  return result;
};
const trySymlink = (t, target, path) => {
  try {
    symlinkSync(target, path, "file");
    return true;
  } catch {
    t.skip("symbolic links are not allowed here");
    return false;
  }
};

// ---------------------------------------------------------------- sources that cannot be checked

test("a LICENSE that names an unknown licence makes an Apache card unknown, not OK", () => {
  withTree({ "README.md": card("license: apache-2.0"), LICENSE: "FAIR Noncommercial Research License\nYou may not use this commercially.\n" }, (dir) => {
    const r = one(dir, { use: "commercial" });
    assert.equal(r.status, "unknown");
    assert.equal(r.exitCode, 3);
    assert.equal(r.verdicts[0].result, "unknown");
  });
});

test("an unknown licence name next to an Apache header is unknown, not Apache", () => {
  const apacheHeader = "\n   Apache License\n   Version 2.0, January 2004\n   http://www.apache.org/licenses/\n";
  withTree({ "README.md": card("license: other\nlicense_name: acme-noncommercial"), LICENSE: apacheHeader }, (dir) => {
    const r = one(dir, { use: "commercial" });
    assert.equal(r.status, "unknown");
    assert.equal(r.licence, null);
    assert.equal(r.exitCode, 3);
    assert.match(r.reasons.join(" "), /acme-noncommercial/);
  });
});

test("a refused symlink makes the result unknown", (t) => {
  withTree({ "outside/secret.txt": "PRIVATE-WORDS", "model/README.md": card("license: mit") }, (dir) => {
    if (!trySymlink(t, join(dir, "outside", "secret.txt"), join(dir, "model", "LICENSE"))) return;
    const r = one(join(dir, "model"), { use: "commercial" });
    assert.equal(r.status, "unknown");
    assert.equal(r.exitCode, 3);
    assert.ok(!JSON.stringify(r).includes("PRIVATE-WORDS"));
  });
});

// ---------------------------------------------------------------- modified licence texts

test("Commons Clause on top of MIT is not MIT", () => {
  const text = `"Commons Clause" License Condition v1.0\n\nthe License does not grant to you, the right to Sell the Software.\n\nLicense: MIT\n\n${MIT_TEXT}`;
  const r = classifyText(text);
  assert.equal(r.licence, null);
  withTree({ LICENSE: text }, (dir) => {
    const rep = one(dir, { use: "commercial" });
    assert.equal(rep.status, "unknown");
    assert.equal(rep.exitCode, 3);
  });
});

test("an MIT text with a non-commercial title or extra words is not MIT", () => {
  const nc = MIT_TEXT.replace("MIT License", "MIT License (Non-Commercial)");
  assert.equal(classifyText(nc).licence, null);
  assert.match(classifyText(nc).problem, /non-commercial/);
  const extra = `${MIT_TEXT}\nYou may not use the weights to train other models.\n`;
  assert.equal(classifyText(extra).licence, null);
  assert.match(classifyText(extra).problem, /adds to or changes the standard MIT/);
  const shortened = "MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of these model weights, to use them for NON-COMMERCIAL purposes only.\n";
  assert.equal(classifyText(shortened).licence, null);
  assert.equal(classifyText(MIT_TEXT).licence.id, "mit");
});

test("an Apache-headed licence with a non-commercial condition is not Apache", () => {
  const apache = LICENCES.find((l) => l.id === "apache-2.0");
  const quotes = Object.values(apache.facts).flatMap((f) => f.clauses).map((c) => c.quote).join("\n\n");
  const ok = `Apache License\nVersion 2.0, January 2004\n\n${quotes}\n`;
  assert.equal(classifyText(ok).licence.id, "apache-2.0");
  assert.equal(classifyText(`${ok}\nAdditional condition: the model may be used for non-commercial purposes only.\n`).licence, null);
});

test("a text with two licence titles is a conflict", () => {
  withTree({ LICENSE: "Apache License\nVersion 2.0, January 2004\n\nLLAMA 3.2 COMMUNITY LICENSE AGREEMENT\n" }, (dir) => {
    const r = one(dir);
    assert.equal(r.status, "conflict");
    assert.equal(r.exitCode, 3);
  });
});

test("a title-only LICENSE that disagrees with the card is a conflict", () => {
  withTree({ "README.md": card("license: apache-2.0"), LICENSE: "LLAMA 3.1 COMMUNITY LICENSE AGREEMENT\n" }, (dir) => {
    assert.equal(one(dir).status, "conflict");
  });
});

// ---------------------------------------------------------------- base models

test("an Apache card built from a Llama 3.2 vision model is not OK for commercial use in the EU", () => {
  const meta = "license: apache-2.0\nbase_model:\n- meta-llama/Llama-3.2-11B-Vision-Instruct\nbase_model_relation: quantized\npipeline_tag: text-generation";
  withTree({ "README.md": card(meta) }, (dir) => {
    const r = one(dir, { use: "commercial", region: "DE" });
    assert.equal(r.licence.id, "apache-2.0");
    assert.equal(r.multimodal, true);
    const base = r.verdicts.find((v) => v.topic === "base-model");
    assert.equal(base.result, "unknown");
    assert.match(base.text, /Llama 3\.2 Community License/);
    assert.equal(r.exitCode, 3);
    assert.deepEqual(r.baseLicences, [{ name: "meta-llama/Llama-3.2-11B-Vision-Instruct", licence: "llama3.2" }]);
    // Without a situation to check, it is a note, not a verdict.
    const plain = one(dir);
    assert.equal(plain.exitCode, 0);
    assert.ok(plain.notes.some((n) => n.includes("published under Llama 3.2")));
  });
});

test("base model licences: known families, same licence, and unknown publishers", () => {
  assert.equal(baseLicence("meta-llama/Llama-3.1-8B-Instruct").id, "llama3.1");
  assert.equal(baseLicence("meta-llama/Meta-Llama-3-8B").id, "llama3");
  assert.equal(baseLicence("meta-llama/Llama-2-7b-hf").id, "llama2");
  assert.equal(baseLicence("https://huggingface.co/meta-llama/Llama-4-Scout-17B-16E").id, "llama4");
  assert.equal(baseLicence("google/gemma-2-2b").id, "gemma");
  assert.equal(baseLicence("example-org/tiny-base"), null);
  withTree({ "README.md": card("license: llama3.1\nbase_model: meta-llama/Llama-3.1-8B") }, (dir) => {
    assert.equal(one(dir, { use: "commercial", users: 10 }).verdicts.find((v) => v.topic === "base-model"), undefined);
  });
  withTree({ "README.md": card("license: mit\nbase_model: example-org/tiny-base") }, (dir) => {
    const r = one(dir, { use: "commercial" });
    assert.equal(r.verdicts.find((v) => v.topic === "base-model").result, "condition");
    assert.equal(r.exitCode, 0);
  });
});

// ---------------------------------------------------------------- multimodal detection

test("Llama 4 is always multimodal and Llama 3.3 always text-only, whatever the pipeline_tag says", () => {
  withTree({ "README.md": card("license: llama4\npipeline_tag: text-generation\nbase_model: meta-llama/Llama-4-Scout-17B-16E-Instruct") }, (dir) => {
    const r = one(dir, { use: "commercial", region: "DE" });
    assert.equal(r.multimodal, true);
    assert.equal(r.verdicts.find((v) => v.topic === "regions").result, "blocked");
    assert.equal(r.exitCode, 1);
  });
  withTree({ "README.md": card("license: llama3.3\npipeline_tag: image-text-to-text") }, (dir) => {
    const r = one(dir, { region: "FR" });
    assert.equal(r.multimodal, false);
    assert.equal(r.exitCode, 0);
  });
  withTree({ "Llama-3.2-11B-Vision/README.md": card("license: llama3.2\npipeline_tag: text-generation") }, (dir) => {
    assert.equal(one(join(dir, "Llama-3.2-11B-Vision"), { region: "FR" }).multimodal, true);
  });
});

// ---------------------------------------------------------------- slow inputs

test("crafted Modelfile and front matter are read in linear time", () => {
  const n = 256 * 1024;
  const timed = (fn) => {
    const t = performance.now();
    fn();
    return performance.now() - t;
  };
  assert.ok(timed(() => modelfileLicence("\n".repeat(n))) < 1000);
  assert.ok(timed(() => modelfileLicence(`${" ".repeat(n)}\nx`)) < 1000);
  assert.ok(timed(() => splitFrontMatter(`---\nlicense: a${" ".repeat(n)}b\n---\n`)) < 1000);
  assert.ok(timed(() => splitFrontMatter(`---\ncardData:\n  a${" ".repeat(n)}b\n---\n`)) < 1000);
  assert.ok(timed(() => splitFrontMatter(`---\nx: |\n${"  \n".repeat(n / 4)}  y\n---\n`)) < 1000);
  assert.equal(modelfileLicence('FROM x\nlicense """\nApache License\n"""\n'), "Apache License");
  assert.equal(modelfileLicence("FROM x\nLICENSE apache-2.0\n"), "apache-2.0");
  assert.equal(modelfileLicence('LICENSE """never closed'), null);
});

// ---------------------------------------------------------------- secrets

test("a LICENSE link to .env and secret-like file names are never read or echoed", (t) =>
  withTree({ ".env": "HFTOKEN=hf_should_never_appear", "README.md": card("license: mit"), "hf_token.txt": "hf_should_never_appear" }, (dir) => {
    assert.equal(fileKind("hf_token.txt"), "secret");
    assert.equal(fileKind("api-key.json"), "secret");
    assert.equal(fileKind("tokenizer.json"), null);
    assert.equal(fileKind("special_tokens_map.json"), null);
    const direct = capture();
    return main(["check", join(dir, "hf_token.txt")], { stdout: direct, stderr: capture() }).then((code) => {
      assert.equal(code, 2);
      assert.ok(!direct.text.includes("hf_should_never_appear"));
      if (!trySymlink(t, ".env", join(dir, "LICENSE"))) return;
      const r = one(dir);
      assert.equal(r.status, "unknown");
      assert.match(r.reasons.join(" "), /may hold secrets/);
      assert.ok(!JSON.stringify(r).includes("hf_should_never_appear"));
    });
  }));

// ---------------------------------------------------------------- licence data

test("DeepSeek other conditions include remote restriction (7) and PRC law (14)", () => {
  const d = LICENCES.find((l) => l.id === "deepseek");
  assert.equal(d.facts.other.answer, "yes");
  assert.deepEqual(d.facts.other.clauses.map((c) => c.section), ["7", "14", "14"]);
  assert.match(d.facts.other.clauses[2].quote, /Hangzhou DeepSeek/);
});

test("Qwen RESEARCH puts \"Built with Qwen\" in 4.b, the Qwen licence in 5.b", () => {
  const built = (id) => LICENCES.find((l) => l.id === id).facts.attribution.clauses.find((c) => c.quote.includes("Built with Qwen")).section;
  assert.equal(built("qwen-research"), "4.b");
  assert.equal(built("qwen"), "5.b");
});

test("research use of MRL and non-production use of MNPL are CHECK, quoting the definitions", () => {
  for (const [id, re] of [["mrl", /solely for \(a\) personal, scientific or academic research/], ["mnpl", /excludes live, real-world conditions/]]) {
    withTree({ "README.md": card(`license: other\nlicense_name: ${id}`) }, (dir) => {
      const v = one(dir, { use: "research" }).verdicts.find((x) => x.topic === "use");
      assert.equal(v.result, "condition");
      assert.match(v.text, re);
    });
  }
});

// ---------------------------------------------------------------- user counts

test("Qwen user count without --use is a CHECK; Llama above 700M is a CHECK about the release date", () => {
  withTree({ "README.md": card("license: other\nlicense_name: qwen") }, (dir) => {
    const v = one(dir, { users: 200_000_000 }).verdicts.find((x) => x.topic === "users");
    assert.equal(v.result, "condition");
    assert.match(v.text, /only if you use the model commercially/);
    assert.equal(one(dir, { use: "commercial", users: 200_000_000 }).exitCode, 1);
  });
  withTree({ "README.md": card("license: llama3.1\npipeline_tag: text-generation") }, (dir) => {
    const r = one(dir, { use: "commercial", users: 800_000_000 });
    assert.equal(r.verdicts.find((x) => x.topic === "users").result, "condition");
    assert.equal(r.exitCode, 0);
  });
});

// ---------------------------------------------------------------- files

test("a .gguf that is not a regular file is refused; more than 20 .gguf files leave a note", () => {
  withTree({ "README.md": card("license: mit") }, (dir) => {
    mkdirSync(join(dir, "folder.gguf"));
    assert.equal(one(dir).status, "identified");
    for (let i = 0; i < 22; i++) writeFileSync(join(dir, `m${String(i).padStart(2, "0")}.gguf`), buildGguf({ "general.license": "mit" }));
    const r = one(dir);
    assert.equal(r.status, "identified");
    assert.ok(r.notes.some((n) => /2 more were skipped/.test(n)));
  });
});

test("a huge refs/main is not read whole; the newest snapshot is used", () => {
  withTree({ "models--o--m/refs/main": "a".repeat(10 * 1024 * 1024), "models--o--m/snapshots/abc/README.md": card("license: mit") }, (dir) => {
    const r = one(join(dir, "models--o--m"));
    assert.equal(r.licence.id, "mit");
  });
});

test("HUGGINGFACE_HUB_CACHE is honoured after HF_HUB_CACHE", () => {
  assert.equal(defaultCacheDir({ HUGGINGFACE_HUB_CACHE: "/old/hub" }), "/old/hub");
  assert.equal(defaultCacheDir({ HF_HUB_CACHE: "/new/hub", HUGGINGFACE_HUB_CACHE: "/old/hub" }), "/new/hub");
});

test("one missing path does not drop the other reports", async () => {
  await withTree({ "a/README.md": card("license: cc-by-nc-4.0") }, async (dir) => {
    const out = capture();
    const err = capture();
    const code = await main(["check", join(dir, "a"), join(dir, "missing"), "--use", "commercial"], { stdout: out, stderr: err });
    assert.equal(code, 1);
    assert.match(out.text, /Model: a/);
    assert.match(out.text, /Not found/);
    assert.match(err.text, /Not found/);
    assert.equal(await main(["check", join(dir, "missing")], { stdout: capture(), stderr: capture() }), 2);
  });
});

// ---------------------------------------------------------------- YAML and text

test("U+2028 cannot hide a key or reach the report; YAML escapes are decoded; duplicate keys are reported", () => {
  const { data } = splitFrontMatter("---\nlicense: mit x\n---\n");
  assert.equal(data.license, "mit x");
  assert.equal(cleanText("a b c"), "a b c");
  assert.equal(splitFrontMatter('---\nk: "\\x41\\u00e9\\U0001F600\\e\\N\\q"\n---\n').data.k, "Aé\u{1F600}\x1b\x85\\q");
  withTree({ "README.md": card("license: mit\nlicense: cc-by-nc-4.0") }, (dir) => {
    const r = one(dir);
    assert.equal(r.status, "conflict");
    assert.ok(r.notes.some((n) => n.includes("more than once: license")));
  });
});

test("library context is checked: use casing, user counts, region", () => {
  assert.deepEqual(normaliseContext({ use: "Commercial", region: "de", users: 5 }), { use: "commercial", region: "DE", users: 5 });
  assert.throws(() => normaliseContext({ use: "business" }), TypeError);
  assert.throws(() => normaliseContext({ users: "800M" }), TypeError);
  assert.throws(() => normaliseContext({ users: -1 }), TypeError);
  assert.throws(() => normaliseContext({ region: "Germany" }), TypeError);
  assert.throws(() => checkPath(".", { users: "800M" }), TypeError);
  assert.throws(() => analyze([], {}, { use: "x" }), TypeError);
});

// ---------------------------------------------------------------- online

test("--online reads the body with a byte cap and stops early", async () => {
  let pulled = 0;
  const big = new ReadableStream({
    pull(c) {
      pulled++;
      c.enqueue(new Uint8Array(1024 * 1024).fill(32));
      if (pulled > 60) c.close();
    },
  });
  const fetch = fakeFetch({ "https://huggingface.co/api/models/a/b": () => new Response(big, { status: 200 }) });
  await assert.rejects(fetchHubInfo("a/b", { fetch }), (e) => e instanceof OnlineError && /too large/.test(e.message));
  assert.ok(pulled <= 8, `read ${pulled} MB before stopping`);
  // Multi-byte characters are counted as bytes, not UTF-16 units.
  const wide = JSON.stringify({ id: "a/b", x: "é".repeat(3 * 1024 * 1024) });
  const f2 = fakeFetch({ "https://huggingface.co/api/models/a/b": () => new Response(wide, { status: 200 }) });
  await assert.rejects(fetchHubInfo("a/b", { fetch: f2 }), /too large/);
});
