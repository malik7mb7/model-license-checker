import { tree } from "./helpers.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseYamlSubset, splitFrontMatter } from "../src/frontmatter.js";
import { GgufError, buildGguf, readGgufGeneral } from "../src/gguf.js";
import { modelfileLicence } from "../src/sources.js";
import { cleanText, cleanUrl } from "../src/text.js";

test("front matter: scalars, quotes, lists, block scalars, nested maps", () => {
  const { data, body } = splitFrontMatter(`\uFEFF---
license: other
license_name: "qwen-research" # comment
license_link: 'https://example.com/it''s'
gated: true
tags: [chat, "a, b"]
base_model:
- org/base-one
- org/base-two
language:
  - en
extra_gated_prompt: >-
  First line
  second line.
extra_gated_fields:
  Country: country
  First Name: text
note: |
  keep
  lines
empty:
---
# Body
`);
  assert.equal(data.license, "other");
  assert.equal(data.license_name, "qwen-research");
  assert.equal(data.license_link, "https://example.com/it's");
  assert.equal(data.gated, true);
  assert.deepEqual(data.tags, ["chat", "a, b"]);
  assert.deepEqual(data.base_model, ["org/base-one", "org/base-two"]);
  assert.deepEqual(data.language, ["en"]);
  assert.equal(data.extra_gated_prompt, "First line second line.");
  assert.equal(data.extra_gated_fields.Country, "country");
  assert.equal(data.extra_gated_fields["First Name"], "text");
  assert.equal(data.note, "keep\nlines");
  assert.equal(data.empty, null);
  assert.equal(body, "# Body\n");
});

test("front matter: missing, unclosed and odd input", () => {
  assert.equal(splitFrontMatter("# no front matter").data, null);
  assert.equal(splitFrontMatter("---\nlicense: mit\n").data, null);
  assert.equal(splitFrontMatter("").data, null);
  const d = parseYamlSubset("license: mit\n  stray: indented\n: nokey\n__proto__: x\nconstructor: y");
  assert.equal(d.license, "mit");
  assert.equal(Object.getPrototypeOf(d), null);
  assert.equal(d.__proto__, "x");
  assert.equal(({}).polluted, undefined);
  assert.equal(parseYamlSubset("a: [ ]").a.length, 0);
  assert.equal(parseYamlSubset("a: ~").a, null);
  assert.equal(parseYamlSubset('a: "esc \\" q"').a, 'esc " q');
  assert.equal(parseYamlSubset("a: &anchor *alias").a, "&anchor *alias");
});

test("GGUF: reads general.* keys and skips the rest", () => {
  const { dir, cleanup } = tree();
  try {
    const p = join(dir, "m.gguf");
    writeFileSync(p, buildGguf({ "general.name": "Tiny", "general.license": "apache-2.0", "tokenizer.ggml.tokens": ["a", "b", "c"], "general.file_type": 7, "general.license.link": "https://example.com/l" }));
    const g = readGgufGeneral(p);
    assert.equal(g["general.name"], "Tiny");
    assert.equal(g["general.license"], "apache-2.0");
    assert.equal(g["general.file_type"], 7);
    assert.equal(g["general.license.link"], "https://example.com/l");
    assert.equal(g["tokenizer.ggml.tokens"], undefined);
  } finally {
    cleanup();
  }
});

test("GGUF: bad files fail cleanly", () => {
  const { dir, cleanup } = tree();
  try {
    const notGguf = join(dir, "a.gguf");
    writeFileSync(notGguf, "hello world, not a model");
    assert.throws(() => readGgufGeneral(notGguf), GgufError);
    const cut = join(dir, "b.gguf");
    writeFileSync(cut, buildGguf({ "general.license": "mit" }).subarray(0, 30));
    assert.throws(() => readGgufGeneral(cut), GgufError);
    const v1 = join(dir, "c.gguf");
    const b = buildGguf({});
    b.writeUInt32LE(1, 4);
    writeFileSync(v1, b);
    assert.throws(() => readGgufGeneral(v1), /version 1/);
    const huge = join(dir, "d.gguf");
    const h = buildGguf({ "general.license": "mit" });
    h.writeBigUInt64LE(10n ** 7n, 16);
    writeFileSync(huge, h);
    assert.throws(() => readGgufGeneral(huge), GgufError);
  } finally {
    cleanup();
  }
});

test("Modelfile LICENSE instruction", () => {
  assert.equal(modelfileLicence('FROM ./m.gguf\nLICENSE """\nMIT License\nPermission is hereby granted\n"""\n'), "MIT License\nPermission is hereby granted");
  assert.equal(modelfileLicence("FROM x\nlicense apache-2.0\n"), "apache-2.0");
  assert.equal(modelfileLicence("FROM x\n"), null);
});

test("cleanText removes control and direction characters; cleanUrl keeps only http(s)", () => {
  assert.equal(cleanText("a\u001b[31mred\nnext\u202Eevil"), "a [31mred next evil");
  assert.equal(cleanText("x".repeat(20), 10), "xxxxxxx...");
  assert.equal(cleanUrl("https://example.com/a"), "https://example.com/a");
  assert.equal(cleanUrl("javascript:alert(1)"), null);
  assert.equal(cleanUrl("https://user:pw@example.com/"), null);
  assert.equal(cleanUrl("not a url"), null);
});
