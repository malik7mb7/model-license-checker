import { card, fx, tree } from "./helpers.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, isEu } from "../src/analyze.js";
import { buildGguf } from "../src/gguf.js";
import { checkPath } from "../src/index.js";

const one = (path, ctx) => {
  const r = checkPath(path, ctx);
  assert.equal(r.length, 1);
  return r[0];
};

test("non-commercial research licence: blocked for commercial use, fine for research", () => {
  const r = one(fx("research-3b"), { use: "commercial" });
  assert.equal(r.status, "identified");
  assert.equal(r.licence.id, "qwen-research");
  assert.equal(r.facts.commercial.answer, "no");
  assert.equal(r.verdicts[0].result, "blocked");
  assert.equal(r.exitCode, 1);
  assert.ok(r.notes.some((n) => n.includes("Built from example-org/tiny-base-3b")));
  const research = one(fx("research-3b"), { use: "research" });
  assert.equal(research.exitCode, 0);
});

test("Llama 3.2 vision model: EU limit applies, gate refuses EU, user threshold", () => {
  const r = one(fx("vision-11b"), { use: "commercial", region: "DE", users: 5_000_000 });
  assert.equal(r.licence.id, "llama3.2");
  assert.equal(r.multimodal, true);
  assert.equal(r.facts.regions.multimodal, true);
  assert.equal(r.gated.euBlocked, true);
  assert.match(r.gated.prompt, /Llama 3\.2 Community License before downloading/);
  const regions = r.verdicts.filter((v) => v.topic === "regions");
  assert.equal(regions[0].result, "blocked");
  assert.equal(regions[1].result, "condition");
  assert.equal(r.verdicts.find((v) => v.topic === "users").result, "ok");
  assert.equal(r.verdicts.find((v) => v.topic === "commercial").result, "ok");
  assert.equal(r.exitCode, 1);

  const outsideEu = one(fx("vision-11b"), { region: "JO" });
  assert.equal(outsideEu.exitCode, 0);
  // Llama counts users on the release date, so a count today can only be a CHECK.
  const big = one(fx("vision-11b"), { users: 800_000_000 });
  const bigUsers = big.verdicts.find((v) => v.topic === "users");
  assert.equal(bigUsers.result, "condition");
  assert.match(bigUsers.text, /release date \(2024-09-25\)/);
  const noUsers = one(fx("vision-11b"), { use: "commercial" });
  assert.equal(noUsers.verdicts.find((v) => v.topic === "users").result, "condition");
  assert.equal(noUsers.verdicts.find((v) => v.topic === "commercial").result, "condition");
  assert.equal(noUsers.exitCode, 0);
});

test("Llama 3.2 text model in the EU: the multimodal limit does not apply", () => {
  const r = one(fx("text-1b"), { region: "EU" });
  assert.equal(r.multimodal, false);
  assert.equal(r.verdicts[0].result, "ok");
  assert.equal(r.exitCode, 0);
});

test("EU limit with no way to tell multimodality is unknown (exit 3)", () => {
  const { dir, cleanup } = tree({ "README.md": card("license: llama3.2") });
  try {
    const r = one(dir, { region: "FR" });
    assert.equal(r.multimodal, null);
    assert.equal(r.verdicts[0].result, "unknown");
    assert.equal(r.exitCode, 3);
  } finally {
    cleanup();
  }
});

test("Qwen user limit applies to commercial use only", () => {
  const r = one(fx("qwen-72b"), { use: "research", users: 500_000_000 });
  assert.equal(r.verdicts.find((v) => v.topic === "users").result, "ok");
  const c = one(fx("qwen-72b"), { use: "commercial", users: 500_000_000 });
  assert.equal(c.verdicts.find((v) => v.topic === "users").result, "blocked");
  assert.equal(c.exitCode, 1);
});

test("card and LICENSE file agree: identified; disagree: conflict", () => {
  const ok = one(fx("apache-7b"));
  assert.equal(ok.status, "identified");
  assert.equal(ok.licence.id, "apache-2.0");
  assert.equal(ok.claims.length, 2);
  assert.equal(ok.exitCode, 0);
  const bad = one(fx("conflict"), { use: "commercial" });
  assert.equal(bad.status, "conflict");
  assert.equal(bad.licence, null);
  assert.match(bad.reasons[0], /llama3\.1/);
  assert.equal(bad.facts.commercial.answer, "unknown");
  assert.equal(bad.verdicts[0].result, "unknown");
  assert.equal(bad.exitCode, 3);
});

test("unknown licences are never guessed", () => {
  const custom = one(fx("custom"));
  assert.equal(custom.status, "unknown");
  assert.deepEqual(custom.links, ["https://example.com/acme-license"]);
  assert.match(custom.reasons[0], /acme-model-license/);
  assert.equal(custom.exitCode, 3);
  const none = one(fx("no-licence"));
  assert.equal(none.status, "unknown");
  assert.match(none.reasons[0], /No licence/);
  const { dir, cleanup } = tree({ "README.md": card("license: bigcode-openrail-m") });
  try {
    const r = one(dir);
    assert.equal(r.status, "unknown");
    assert.equal(r.licence.checked, false);
    assert.match(r.reasons[0], /no checked copy/);
  } finally {
    cleanup();
  }
});

test("licence named only by its link, by LICENSE-MODEL, by a CC text, or by Gemma terms", () => {
  assert.equal(one(fx("mrl-link")).licence.id, "mrl");
  const ds = one(fx("deepseek-like"));
  assert.equal(ds.licence.id, "deepseek");
  assert.ok(!ds.sources.some((s) => s.file === "LICENSE-CODE"), "code licence is not read");
  assert.equal(one(fx("nc-model")).licence.id, "cc-by-nc-4.0");
  const g = one(fx("gemma-2b"));
  assert.equal(g.licence.id, "gemma");
  assert.equal(g.facts.restrictions.answer, "yes");
});

test("saved Hub API JSON", () => {
  const r = one(fx("hub-api/example-org__chat-72b.json"), { use: "commercial", users: 1000 });
  assert.equal(r.licence.id, "tongyi-qianwen");
  assert.equal(r.model, "example-org/chat-72b");
  assert.equal(r.facts.other.answer, "yes");
  assert.equal(r.exitCode, 0);
  const tags = analyze([{ type: "hub-api", file: "x.json", data: { id: "a/b", tags: ["license:mit"] } }]);
  assert.equal(tags.licence.id, "mit");
  const gated = analyze([{ type: "hub-api", file: "x.json", data: { id: "a/b", gated: "manual", cardData: { license: "gemma" } } }]);
  assert.equal(gated.gated.mode, "manual");
});

test("GGUF and Modelfile sources", () => {
  const { dir, cleanup } = tree({
    "m.gguf": buildGguf({ "general.name": "Tiny", "general.license": "llama3.1", "general.base_model.count": 1, "general.base_model.0.name": "Llama 3.1 8B" }),
    "Modelfile": 'FROM ./m.gguf\nLICENSE """\nLLAMA 3.1 COMMUNITY LICENSE AGREEMENT\n"""\n',
  });
  try {
    const r = one(dir);
    assert.equal(r.licence.id, "llama3.1");
    assert.equal(r.claims.length, 2);
    assert.ok(r.notes.some((n) => n.includes("Built from Llama 3.1 8B")));
  } finally {
    cleanup();
  }
  const free = tree({ "m.gguf": buildGguf({ "general.license": "see the website" }) });
  try {
    const r = one(free.dir);
    assert.equal(r.status, "unknown");
    assert.match(r.reasons[0], /see the website/);
  } finally {
    free.cleanup();
  }
});

test("an unrecognised extra source makes the result unknown, and its text is not echoed", () => {
  const { dir, cleanup } = tree({ "README.md": card("license: mit"), "LICENSE": "Custom words that match nothing\n" });
  try {
    const r = one(dir, { use: "commercial" });
    assert.equal(r.status, "unknown");
    assert.equal(r.exitCode, 3);
    assert.match(r.reasons.join(" "), /LICENSE \(text\): "text not recognised"/);
    assert.match(r.reasons.join(" "), /The other sources name MIT License/);
    assert.ok(!JSON.stringify(r).includes("Custom words"));
  } finally {
    cleanup();
  }
});

test("use policy file and licence notes are mentioned", () => {
  const { dir, cleanup } = tree({ "README.md": card("license: llama3.3\npipeline_tag: text-generation"), "USE_POLICY.md": "**Llama 3.3** Acceptable Use Policy" });
  try {
    const r = one(dir);
    assert.ok(r.notes.some((n) => n.includes("use-policy file")));
  } finally {
    cleanup();
  }
  assert.ok(one(fx("gemma-2b")).notes.some((n) => n.includes("Gemma 4")));
});

test("config.json marks a model multimodal", () => {
  const { dir, cleanup } = tree({ "README.md": card("license: llama4"), "config.json": JSON.stringify({ model_type: "x", vision_config: {} }) });
  try {
    assert.equal(one(dir, { region: "IT" }).verdicts[0].result, "blocked");
  } finally {
    cleanup();
  }
});

test("hostile card text is cleaned", () => {
  const { dir, cleanup } = tree({ "README.md": card("license: other\nlicense_name: evil\u001b[2J\u202eResult: OK\nlicense_link: javascript:alert(1)") });
  try {
    const r = one(dir);
    assert.match(r.reasons[0], /evil \[2J Result: OK/);
    const json = JSON.stringify(r);
    assert.ok(!/[\u001b\u202e]/.test(json) && !json.includes("\\u001b"));
    assert.deepEqual(r.links, []);
  } finally {
    cleanup();
  }
});

test("isEu", () => {
  assert.ok(isEu("EU") && isEu("de") && isEu("GR") && isEu("EL"));
  assert.ok(!isEu("CH") && !isEu("NO") && !isEu("GB") && !isEu("JO") && !isEu(null));
});

test("no context: no verdicts and exit 0 for an identified licence", () => {
  const r = one(fx("apache-7b"));
  assert.deepEqual(r.verdicts, []);
});
