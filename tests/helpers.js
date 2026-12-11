// Test helpers. Every real network request is blocked: tests must never touch the network.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

globalThis.fetch = (url) => {
  throw new Error(`Network blocked in tests: ${url}`);
};

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, "..");
export const FIXTURES = join(HERE, "fixtures");
export const fx = (name) => join(FIXTURES, name);

export function capture() {
  let text = "";
  return { write: (s) => { text += s; }, get text() { return text; } };
}

/** Make a temporary folder tree from { "path/file": content }; returns { dir, cleanup }. */
export function tree(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "mlc-test-"));
  for (const [p, content] of Object.entries(files)) {
    const full = join(dir, p);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** A fake fetch: answers from `routes` (url -> Response factory) and logs every call. */
export function fakeFetch(routes = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const r = routes[String(url)];
    if (!r) return new Response("{}", { status: 404 });
    return r();
  };
  fn.calls = calls;
  return fn;
}

export const card = (meta, body = "# Made-up model card\n") => `---\n${meta}\n---\n${body}`;

/** The standard MIT licence text (https://opensource.org/license/mit), with a made-up copyright line. */
export const MIT_TEXT = `MIT License

Copyright (c) 2026 Example Org

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
