// A small reader for the YAML front matter of a Hugging Face model card (README.md).
// It understands the subset model cards use for their metadata: top-level scalars,
// quoted strings, block scalars (> and |), flow lists [a, b], block lists (- a) and
// one level of nested maps. Anything it does not understand is kept as raw text, never
// executed or expanded (no anchors, aliases or tags).

const MAX_FRONT_MATTER = 256 * 1024;
// [\s\S] instead of "." so U+2028 and U+2029 inside a value do not hide the key.
// A key may be quoted ("license": x, 'license': x), as YAML allows.
const KEY = /^(?:"([^"\\]+)"|'([^']+)'|([A-Za-z0-9_][A-Za-z0-9_.-]*))\s*:(?:\s+([\s\S]*)|\s*)$/;
// A top-level line that looks like a licence key, in any spelling or case.
const LICENCE_LINE = /^["']?licen[cs]e/i;

/** "key: value" inside a nested map, split by hand (no backtracking): [key, value|undefined] or null. */
function nestedKey(line) {
  if (!line || /[\s:#"']/.test(line[0])) return null;
  const idx = line.indexOf(":");
  if (idx === -1) return null;
  const after = line.slice(idx + 1);
  if (after !== "" && !/^\s/.test(after)) return null;
  const value = after.trim();
  return [line.slice(0, idx).trimEnd(), value === "" ? undefined : value];
}

/** Remove trailing newlines without a regular expression. */
function trimNewlines(s) {
  let end = s.length;
  while (end > 0 && s[end - 1] === "\n") end--;
  return s.slice(0, end);
}

/**
 * Return { data, body, duplicates, unreadable } or { data: null, body, duplicates: [], unreadable: [] }
 * when there is no front matter. `duplicates` lists top-level keys given more than once, with
 * the earlier values that YAML readers would drop. `unreadable` counts top-level lines that look
 * like a licence key but could not be read as "key: value".
 */
export function splitFrontMatter(text) {
  const s = String(text ?? "").replace(/^\uFEFF/, "");
  const first = /^---[ \t]*\r?\n/.exec(s);
  if (!first) return { data: null, body: s, duplicates: [], unreadable: [] };
  const rest = s.slice(first[0].length);
  const end = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m.exec(rest);
  if (!end || end.index > MAX_FRONT_MATTER) return { data: null, body: s, duplicates: [], unreadable: [] };
  const duplicates = [];
  const unreadable = [];
  return { data: parseYamlSubset(rest.slice(0, end.index), duplicates, unreadable), body: rest.slice(end.index + end[0].length), duplicates, unreadable };
}

/** Parse the YAML subset described above into a plain object (null prototype). */
export function parseYamlSubset(yaml, duplicates = [], unreadable = []) {
  const lines = String(yaml).split(/\r?\n/);
  const out = Object.create(null);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line) || /^\s/.test(line)) {
      i++;
      continue;
    }
    const m = KEY.exec(line);
    if (!m) {
      if (LICENCE_LINE.test(line)) unreadable.push(i + 1);
      i++;
      continue;
    }
    const key = m[1] ?? m[2] ?? m[3];
    const value = (m[4] ?? "").trim();
    i++;
    // Collect the indented (or "- " at column 0) lines that belong to this key.
    const block = [];
    while (i < lines.length && (lines[i].trim() === "" || /^\s/.test(lines[i]) || (/^- /.test(lines[i]) && value === ""))) {
      block.push(lines[i]);
      i++;
    }
    if (key in out) duplicates.push({ key, value: out[key] });
    if (/^[>|][+-]?\d*$/.test(value)) out[key] = blockScalar(value[0], block);
    else if (value !== "" && !value.startsWith("#")) out[key] = scalar(value);
    else out[key] = nested(block);
  }
  return out;
}

function blockScalar(kind, block) {
  const body = block.filter((l, idx) => l.trim() !== "" || idx < block.length - 1);
  const indent = Math.min(...body.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)[0].length));
  const texts = body.map((l) => l.slice(Number.isFinite(indent) ? indent : 0));
  if (kind === "|") return trimNewlines(texts.join("\n"));
  return texts.join("\n").replace(/\n(?!\n)/g, " ").replace(/\n\n/g, "\n").trim();
}

function nested(block) {
  const items = block.filter((l) => l.trim() && !/^\s*#/.test(l));
  if (!items.length) return null;
  const indent = /^\s*/.exec(items[0])[0].length;
  if (/^\s*- /.test(items[0]) || /^\s*-$/.test(items[0])) {
    const list = [];
    for (const l of items) {
      if (/^\s*-(\s|$)/.test(l) && /^\s*/.exec(l)[0].length === indent) {
        const v = l.replace(/^\s*-\s*/, "");
        // A list item that is itself a map ("- name: x") is kept as raw text.
        list.push(v === "" ? null : KEY.test(v) && !/^["']/.test(v) ? v : scalar(v));
      }
    }
    return list;
  }
  // An indented value on the next lines ("license:" / "  mit") is one folded plain scalar.
  if (!nestedKey(items[0].trim())) return scalar(items.map((l) => l.trim()).join(" "));
  const map = Object.create(null);
  for (const l of items) {
    if (/^\s*/.exec(l)[0].length !== indent) continue;
    const m = nestedKey(l.trim());
    if (m) map[m[0]] = m[1] === undefined ? null : scalar(m[1]);
  }
  return map;
}

function scalar(v) {
  if (v.startsWith('"')) {
    const end = findClosingDouble(v);
    const inner = v.slice(1, end === -1 ? undefined : end);
    return decodeDouble(inner);
  }
  if (v.startsWith("'")) {
    const m = /^'((?:[^']|'')*)'/.exec(v);
    return m ? m[1].replace(/''/g, "'") : v.slice(1);
  }
  if (v.startsWith("[") && v.endsWith("]")) {
    const inner = v.slice(1, -1).trim();
    return inner ? splitFlow(inner).map((x) => scalar(x.trim())) : [];
  }
  // A comment starts at " #" or "\t#"; found by a plain search, not a backtracking pattern.
  const hash = v.search(/[ \t]#/);
  const plain = (hash === -1 ? v : v.slice(0, hash)).trim();
  if (/^(true|True|TRUE)$/.test(plain)) return true;
  if (/^(false|False|FALSE)$/.test(plain)) return false;
  if (/^(null|Null|NULL|~)$/.test(plain)) return null;
  return plain;
}

const ESCAPES = { 0: "\0", a: "\x07", b: "\b", t: "\t", "\t": "\t", n: "\n", v: "\v", f: "\f", r: "\r", e: "\x1b", " ": " ", '"': '"', "/": "/", "\\": "\\", N: "\x85", _: "\xa0", L: "\u2028", P: "\u2029" };
const HEX_LEN = { x: 2, u: 4, U: 8 };

/** Decode the escapes of a YAML double-quoted string; an unknown escape is kept as written. */
function decodeDouble(s) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "\\" || i === s.length - 1) {
      out += s[i];
      continue;
    }
    const ch = s[++i];
    if (ch in ESCAPES) out += ESCAPES[ch];
    else if (ch in HEX_LEN) {
      const hex = s.slice(i + 1, i + 1 + HEX_LEN[ch]);
      const cp = /^[0-9A-Fa-f]+$/.test(hex) && hex.length === HEX_LEN[ch] ? parseInt(hex, 16) : NaN;
      if (Number.isFinite(cp) && cp <= 0x10ffff) {
        out += String.fromCodePoint(cp);
        i += HEX_LEN[ch];
      } else out += `\\${ch}`;
    } else out += `\\${ch}`;
  }
  return out;
}

function findClosingDouble(v) {
  for (let i = 1; i < v.length; i++) {
    if (v[i] === "\\") i++;
    else if (v[i] === '"') return i;
  }
  return -1;
}

function splitFlow(s) {
  const parts = [];
  let cur = "";
  let q = null;
  for (const ch of s) {
    if (q) {
      if (ch === q) q = null;
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      q = ch;
      cur += ch;
    } else if (ch === ",") {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  return parts.filter((p) => p.trim() !== "");
}
