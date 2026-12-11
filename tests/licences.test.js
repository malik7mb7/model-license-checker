import "./helpers.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { LICENCES, RECOGNISED, TOPICS, classifyText, findLicence, identifyText, normKey } from "../src/licences.js";
import { explain } from "../src/analyze.js";

const ANSWERS = {
  commercial: ["yes", "no", "conditional", "unknown"],
  attribution: ["required", "none-stated", "unknown"],
  users: ["conditional", "none-stated", "unknown"],
  regions: ["conditional", "none-stated", "unknown"],
  restrictions: ["yes", "none-stated", "unknown"],
  other: ["yes", "none-stated", "unknown"],
};

test("every checked licence answers every topic with quoted, linked clauses", () => {
  for (const l of LICENCES) {
    assert.match(l.url, /^https:\/\//, l.id);
    assert.ok(l.text.length > 0, `${l.id} has a text fingerprint`);
    assert.deepEqual(Object.keys(l.facts).sort(), [...TOPICS].sort(), l.id);
    for (const t of TOPICS) {
      const f = l.facts[t];
      assert.ok(ANSWERS[t].includes(f.answer), `${l.id}.${t} = ${f.answer}`);
      assert.ok(f.summary.length > 10, `${l.id}.${t} summary`);
      if (!["none-stated", "unknown"].includes(f.answer)) assert.ok(f.clauses.length > 0, `${l.id}.${t} needs a clause`);
      for (const c of f.clauses) {
        assert.ok(c.section && c.quote.length > 10, `${l.id}.${t} clause`);
        assert.match(c.url, /^https:\/\//);
      }
    }
    if (l.facts.users.answer === "conditional") assert.ok(l.facts.users.threshold > 0, `${l.id} threshold`);
  }
});

test("key facts from the official texts", () => {
  const f = (id) => findLicence(id).facts;
  assert.equal(f("llama3.1").users.threshold, 700_000_000);
  assert.equal(f("llama4").users.threshold, 700_000_000);
  assert.equal(f("qwen").users.threshold, 100_000_000);
  assert.equal(f("tongyi-qianwen").users.threshold, 100_000_000);
  for (const id of ["qwen-research", "mrl", "mnpl", "cc-by-nc-4.0"]) assert.equal(f(id).commercial.answer, "no", id);
  for (const id of ["apache-2.0", "mit", "gemma", "deepseek", "creativeml-openrail-m", "openrail++"]) assert.equal(f(id).commercial.answer, "yes", id);
  for (const id of ["llama3.2", "llama3.3", "llama4"]) assert.deepEqual(f(id).regions.limits, [{ region: "EU", scope: "multimodal" }], id);
  for (const id of ["llama2", "llama3", "llama3.1"]) assert.equal(f(id).regions.answer, "none-stated", id);
  assert.match(f("llama3.1").attribution.clauses[0].quote, /Built with Llama/);
  assert.match(f("llama3").attribution.clauses[0].quote, /Built with Meta Llama 3/);
  assert.equal(f("llama2").other.answer, "yes");
  assert.equal(f("llama3.1").other.answer, "none-stated");
  assert.equal(f("gemma").restrictions.answer, "yes");
  assert.equal(f("apache-2.0").restrictions.answer, "none-stated");
});

test("findLicence understands Hub ids, names and spacing", () => {
  assert.equal(findLicence("llama3.2").id, "llama3.2");
  assert.equal(findLicence("Llama 3.2").id, "llama3.2");
  assert.equal(findLicence("Apache 2.0").id, "apache-2.0");
  assert.equal(findLicence("APACHE-2.0").id, "apache-2.0");
  assert.equal(findLicence("qwen-research").id, "qwen-research");
  assert.equal(findLicence("tongyi-qianwen").id, "tongyi-qianwen");
  assert.equal(findLicence("MRL").id, "mrl");
  assert.equal(findLicence("bigcode-openrail-m").recognisedOnly, true);
  assert.equal(findLicence("acme-licence"), null);
  assert.equal(findLicence(""), null);
  assert.equal(findLicence(undefined), null);
  assert.equal(normKey('  "MIT".  '), "mit");
});

test("classifyText tells similar titles apart", () => {
  const title = (t) => classifyText(t).ids;
  assert.deepEqual(title("Qwen RESEARCH LICENSE AGREEMENT\n"), ["qwen-research"]);
  assert.deepEqual(title("Qwen LICENSE AGREEMENT\nRelease Date"), ["qwen"]);
  assert.deepEqual(title("Tongyi Qianwen LICENSE AGREEMENT"), ["tongyi-qianwen"]);
  for (const [t, id] of [["LLAMA 2 COMMUNITY LICENSE AGREEMENT", "llama2"], ["META LLAMA 3 COMMUNITY LICENSE AGREEMENT", "llama3"], ["LLAMA 3.1 COMMUNITY LICENSE AGREEMENT", "llama3.1"], ["**LLAMA 3.3 COMMUNITY LICENSE AGREEMENT**", "llama3.3"], ["LLAMA 4 COMMUNITY LICENSE AGREEMENT", "llama4"]]) {
    assert.deepEqual(title(t), [id], t);
  }
  assert.deepEqual(title("CreativeML Open RAIL++-M License dated July 26, 2023"), ["openrail++"]);
  assert.deepEqual(title("CreativeML Open RAIL-M dated August 22, 2022"), ["creativeml-openrail-m"]);
  assert.deepEqual(title("Attribution-NonCommercial 4.0 International"), ["cc-by-nc-4.0"]);
  assert.deepEqual(title("Attribution-NonCommercial-ShareAlike 4.0 International"), []);
  assert.deepEqual(title("   Apache License\n   Version 2.0, January 2004"), ["apache-2.0"]);
  // A title alone is not enough: the checked clauses must be in the text too.
  assert.equal(identifyText("   Apache License\n   Version 2.0, January 2004"), null);
  assert.match(classifyText("Apache License\nVersion 2.0, January 2004").problem, /clause is missing or changed/);
  assert.equal(identifyText("Some custom licence"), null);
  assert.equal(identifyText(""), null);
});

test("recognised-only licences are all unknown, never guessed", () => {
  for (const r of RECOGNISED) {
    const e = explain(r.id);
    assert.equal(e.checked, false);
    for (const t of TOPICS) assert.equal(e.facts[t].answer, "unknown", `${r.id}.${t}`);
  }
});

test("explain returns a copy, not the shared data", () => {
  const e = explain("mit");
  e.facts.commercial.answer = "no";
  assert.equal(findLicence("mit").facts.commercial.answer, "yes");
  assert.equal(explain("nope"), null);
});
