// A licence claim the front-matter reader cannot read, extra terms added to a known licence
// text, and the result line when conditions are open (release 0.1.0 checks). All inputs are made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { card, fx, tree } from "./helpers.js";
import { checkPath } from "../src/index.js";
import { splitFrontMatter } from "../src/frontmatter.js";
import { formatText, resultLine } from "../src/report.js";
import { classifyText } from "../src/licences.js";

const APACHE = readFileSync(fx("apache-7b/LICENSE"), "utf8");
const one = (files, ctx = { use: "commercial" }) => {
  const t = tree(files);
  try {
    return checkPath(t.dir, ctx)[0];
  } finally {
    t.cleanup();
  }
};

// ---------- MLC-01: every spelling of the licence key is read, or the result is unknown ----------

test("quoted keys, next-line values, folded values and lists are read", () => {
  for (const meta of [
    '"license": cc-by-nc-4.0',
    "'license': cc-by-nc-4.0",
    "license:\n  cc-by-nc-4.0",
    "license: >\n  cc-by-nc-4.0",
    "license:\n  - cc-by-nc-4.0",
    "license:\n- cc-by-nc-4.0",
    "license: [cc-by-nc-4.0]",
  ]) {
    const { data } = splitFrontMatter(card(meta));
    const value = Array.isArray(data.license) ? data.license[0] : data.license;
    assert.equal(value, "cc-by-nc-4.0", meta);
    const r = one({ "README.md": card(meta), LICENSE: APACHE });
    assert.notEqual(r.exitCode, 0, meta);
    assert.equal(r.status, "conflict", meta);
  }
});

test("a licence field that cannot be read makes the result unknown, never YES", () => {
  for (const meta of [
    "license:",
    "license: {name: cc-by-nc-4.0}",
    "license:\n  name: cc-by-nc-4.0",
    "License: cc-by-nc-4.0",
    "licence: cc-by-nc-4.0",
    '"license" : cc-by-nc-4.0',
    "license: true",
    "license:\n  - name: cc-by-nc-4.0",
    "license:\n  -",
  ]) {
    const r = one({ "README.md": card(meta), LICENSE: APACHE });
    assert.equal(r.exitCode, 3, `${meta} -> ${r.status}`);
    assert.notEqual(r.status, "identified", meta);
    assert.doesNotMatch(formatText([r]), /Commercial use: YES/, meta);
  }
  // A plain card next to the same LICENSE is still fine.
  assert.equal(one({ "README.md": card("license: apache-2.0"), LICENSE: APACHE }).exitCode, 0);
});

// ---------- MLC-02: extra terms added to a known licence text ----------

test("a known licence text with restrictive terms added is not accepted", () => {
  for (const rider of [
    "Additional terms: This model may be used only by accredited universities. Any use by a for-profit company requires a paid licence from the author.",
    "This model is for academic use only.",
    "Use by a for-profit organisation is not covered.",
    "Commercial deployment requires a separate license.",
  ]) {
    const r = classifyText(`${APACHE}\n\n${rider}\n`);
    assert.equal(r.licence, null, rider);
    assert.equal(one({ "README.md": card("license: apache-2.0"), LICENSE: `${APACHE}\n\n${rider}\n` }).exitCode, 3, rider);
  }
  const ended = `${APACHE}\nEND OF TERMS AND CONDITIONS\n\nAPPENDIX: How to apply the Apache License to your work.\nlimitations under the License.\n\nAlso, you must not use the model to compete with us.\n`;
  assert.equal(classifyText(ended).licence, null);
  assert.ok(classifyText(`${APACHE}\nEND OF TERMS AND CONDITIONS\n\nAPPENDIX: How to apply the Apache License to your work.\nlimitations under the License.\n`).licence);
});

// ---------- MLC-03: the last line says when conditions are still open ----------

test("the result line counts the conditions left to check", () => {
  const r = checkPath(fx("text-1b"), { use: "commercial", users: 800_000_000 })[0];
  const open = r.verdicts.filter((v) => v.result === "condition").length;
  assert.ok(open > 0);
  assert.equal(resultLine([r]), `Result: licence identified; ${open} condition${open === 1 ? "" : "s"} above need${open === 1 ? "s" : ""} your own check (exit 0).`);
  const clean = checkPath(fx("apache-7b"), { use: "commercial" })[0];
  assert.match(resultLine([clean]), /nothing found that blocks/);
});
