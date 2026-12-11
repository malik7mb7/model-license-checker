import { MIT_TEXT, card, tree } from "./helpers.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SourceError, cacheNameForRepo, defaultCacheDir, fileKind, findTargets, readSources, repoIdFromCacheName } from "../src/sources.js";
import { checkPath } from "../src/index.js";

test("fileKind", () => {
  assert.equal(fileKind("README.md"), "card");
  assert.equal(fileKind("readme.MD"), "card");
  assert.equal(fileKind("LICENSE"), "licence");
  assert.equal(fileKind("LICENCE.txt"), "licence");
  assert.equal(fileKind("LICENSE-MODEL"), "licence");
  assert.equal(fileKind("LICENSE-CODE"), null);
  assert.equal(fileKind("USE_POLICY.md"), "policy");
  assert.equal(fileKind("NOTICE"), "notice");
  assert.equal(fileKind("config.json"), "config");
  assert.equal(fileKind("Modelfile"), "modelfile");
  assert.equal(fileKind("q4.GGUF"), "gguf");
  for (const s of [".env", ".env.local", "token", "stored_tokens", "id_rsa", "server.key", "cert.pem", ".netrc", ".npmrc"]) assert.equal(fileKind(s), "secret", s);
  assert.equal(fileKind("model.safetensors"), null);
});

test("secrets are never read, even when named directly or present in the folder", () => {
  const { dir, cleanup } = tree({ ".env": "HF_TOKEN=should-never-be-read", token: "nope", "README.md": card("license: mit") });
  try {
    assert.throws(() => findTargets(join(dir, ".env")), SourceError);
    assert.throws(() => findTargets(join(dir, "token")), /secrets/);
    const srcs = readSources(findTargets(dir)[0]);
    assert.deepEqual(srcs.map((s) => s.file), ["README.md"]);
    assert.ok(!JSON.stringify(checkPath(dir)).includes("should-never-be-read"));
  } finally {
    cleanup();
  }
});

test("single files of each kind", () => {
  const { dir, cleanup } = tree({ "notes.txt": MIT_TEXT, "weights.bin": "x", "bad.json": "{nope", "list.json": "[1]" });
  try {
    assert.equal(checkPath(join(dir, "notes.txt"))[0].licence.id, "mit");
    const unknown = readSources(findTargets(join(dir, "weights.bin"))[0]);
    assert.match(unknown[0].error, /unknown file type/);
    assert.match(readSources(findTargets(join(dir, "bad.json"))[0])[0].error, /not valid JSON/);
    assert.match(readSources(findTargets(join(dir, "list.json"))[0])[0].error, /not a JSON object/);
  } finally {
    cleanup();
  }
  assert.throws(() => findTargets(join(dir, "missing")), /Not found/);
});

test("Hugging Face cache: repo folder, refs/main, snapshot and cache root", () => {
  const rev = "a".repeat(40);
  const old = "b".repeat(40);
  const { dir, cleanup } = tree({
    [`hub/models--acme--chat-7b/refs/main`]: `${rev}\n`,
    [`hub/models--acme--chat-7b/snapshots/${rev}/README.md`]: card("license: apache-2.0"),
    [`hub/models--acme--chat-7b/snapshots/${old}/README.md`]: card("license: llama2"),
    [`hub/models--acme--vision-3b/snapshots/${rev}/README.md`]: card("license: qwen-research"),
    "hub/version.txt": "1",
    token: "secret-token-value",
  });
  try {
    const repo = join(dir, "hub", "models--acme--chat-7b");
    const [t] = findTargets(repo);
    assert.equal(t.label, "acme/chat-7b");
    assert.equal(checkPath(repo)[0].licence.id, "apache-2.0");
    // A snapshot folder passed directly still knows its repo.
    assert.equal(findTargets(join(repo, "snapshots", old))[0].label, "acme/chat-7b");
    // Cache root (the folder above hub/ works too).
    for (const root of [join(dir, "hub"), dir]) {
      const reports = checkPath(root);
      assert.deepEqual(reports.map((r) => r.model), ["acme/chat-7b", "acme/vision-3b"]);
      assert.equal(reports[1].licence.id, "qwen-research");
    }
    // No refs/main: newest snapshot, with a note.
    const v = findTargets(join(dir, "hub", "models--acme--vision-3b"))[0];
    assert.equal(v.note, null);
    assert.ok(!JSON.stringify(checkPath(dir)).includes("secret-token-value"));
  } finally {
    cleanup();
  }
});

test("cache repo with a bad refs/main and several snapshots uses the newest, with a note", () => {
  const { dir, cleanup } = tree({
    "models--o--m/refs/main": "../../../etc\n",
    "models--o--m/snapshots/one/README.md": card("license: mit"),
    "models--o--m/snapshots/two/README.md": card("license: mit"),
  });
  try {
    const [t] = findTargets(join(dir, "models--o--m"));
    assert.match(t.note, /No refs\/main; used the newest snapshot/);
  } finally {
    cleanup();
  }
});

test("names and default cache folder", () => {
  assert.equal(repoIdFromCacheName("models--meta-llama--Llama-3.1-8B"), "meta-llama/Llama-3.1-8B");
  assert.equal(cacheNameForRepo("org/name"), "models--org--name");
  assert.equal(defaultCacheDir({ HF_HUB_CACHE: "/x/hub" }), "/x/hub");
  assert.equal(defaultCacheDir({ HF_HOME: "/y" }), join("/y", "hub"));
  assert.match(defaultCacheDir({}), /huggingface[\\/]hub$/);
});

test("links that leave the model folder are refused", (t) => {
  const { dir, cleanup } = tree({ "outside/LICENSE": "Qwen RESEARCH LICENSE AGREEMENT", "model/README.md": card("license: mit") });
  try {
    try {
      symlinkSync(join(dir, "outside", "LICENSE"), join(dir, "model", "LICENSE"), "file");
    } catch {
      t.skip("symbolic links are not allowed here");
      return;
    }
    // The refused file could name another licence, so the result is unknown, not MIT.
    const r = checkPath(join(dir, "model"))[0];
    assert.equal(r.status, "unknown");
    assert.equal(r.exitCode, 3);
    assert.match(r.reasons.join(" "), /links outside the model folder/);
  } finally {
    cleanup();
  }
});

test("Hub cache symlinks into the repo's blobs/ are followed", (t) => {
  const rev = "c".repeat(40);
  const { dir, cleanup } = tree({ "models--o--m/blobs/abc": card("license: gemma"), "models--o--m/refs/main": rev });
  try {
    mkdirSync(join(dir, "models--o--m", "snapshots", rev), { recursive: true });
    try {
      symlinkSync(join("..", "..", "blobs", "abc"), join(dir, "models--o--m", "snapshots", rev, "README.md"), "file");
    } catch {
      t.skip("symbolic links are not allowed here");
      return;
    }
    assert.equal(checkPath(join(dir, "models--o--m"))[0].licence.id, "gemma");
  } finally {
    cleanup();
  }
});

test("only the first part of a huge README is read", () => {
  const { dir, cleanup } = tree({ "README.md": card("license: mit", "x".repeat(3 * 1024 * 1024)) });
  try {
    assert.equal(checkPath(dir)[0].licence.id, "mit");
    writeFileSync(join(dir, "config.json"), `{"a":"${"y".repeat(2 * 1024 * 1024)}"}`);
    const r = checkPath(dir)[0];
    assert.equal(r.status, "unknown");
    assert.match(r.reasons.join(" "), /too large/);
  } finally {
    cleanup();
  }
});
