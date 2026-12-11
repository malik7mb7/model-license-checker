// Read the "general.*" metadata of a GGUF file (llama.cpp, Ollama) without loading it.
// Only the header is read, in small chunks, with hard limits on size and counts.
// Format: https://github.com/ggml-org/ggml/blob/master/docs/gguf.md

import { closeSync, openSync, readSync } from "node:fs";

const CHUNK = 1024 * 1024;
const MAX_SCAN = 64 * 1024 * 1024;
const MAX_KV = 100_000;
const MAX_STRING_KEEP = 64 * 1024;
const SIZES = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };

export class GgufError extends Error {}

class Reader {
  constructor(fd) {
    this.fd = fd;
    this.pos = 0;
    this.buf = Buffer.alloc(0);
    this.bufStart = 0;
  }
  ensure(n) {
    if (this.pos + n > MAX_SCAN) throw new GgufError("GGUF header is larger than the scan limit");
    if (this.pos >= this.bufStart && this.pos + n <= this.bufStart + this.buf.length) return;
    const size = Math.max(n, CHUNK);
    const b = Buffer.alloc(size);
    const got = readSync(this.fd, b, 0, size, this.pos);
    if (got < n) throw new GgufError("GGUF file ends inside its header");
    this.buf = b.subarray(0, got);
    this.bufStart = this.pos;
  }
  bytes(n) {
    this.ensure(n);
    const off = this.pos - this.bufStart;
    this.pos += n;
    return this.buf.subarray(off, off + n);
  }
  skip(n) {
    if (this.pos + n > MAX_SCAN) throw new GgufError("GGUF header is larger than the scan limit");
    this.pos += n;
  }
  u32() {
    return this.bytes(4).readUInt32LE(0);
  }
  u64() {
    const v = this.bytes(8).readBigUInt64LE(0);
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new GgufError("GGUF count is too large");
    return Number(v);
  }
  string() {
    const len = this.u64();
    if (len > MAX_STRING_KEEP) {
      this.skip(len);
      return null;
    }
    return this.bytes(len).toString("utf8");
  }
}

function readValue(r, type) {
  if (type === 8) return r.string();
  if (type === 9) {
    const itemType = r.u32();
    const n = r.u64();
    if (itemType === 8) for (let i = 0; i < n; i++) r.skip(r.u64());
    else if (SIZES[itemType]) r.skip(SIZES[itemType] * n);
    else throw new GgufError(`GGUF array of unsupported type ${itemType}`);
    return undefined;
  }
  const size = SIZES[type];
  if (!size) throw new GgufError(`GGUF value of unknown type ${type}`);
  const b = r.bytes(size);
  if (type === 7) return b[0] !== 0;
  if (type === 4) return b.readUInt32LE(0);
  if (type === 5) return b.readInt32LE(0);
  if (type === 10) return Number(b.readBigUInt64LE(0));
  return undefined;
}

/** Return an object of the file's "general.*" keys (strings, numbers, booleans). */
export function readGgufGeneral(path) {
  const fd = openSync(path, "r");
  try {
    const r = new Reader(fd);
    if (r.bytes(4).toString("latin1") !== "GGUF") throw new GgufError("not a GGUF file");
    const version = r.u32();
    if (version < 2 || version > 3) throw new GgufError(`unsupported GGUF version ${version}`);
    r.u64(); // tensor count
    const kvCount = r.u64();
    if (kvCount > MAX_KV) throw new GgufError("too many GGUF metadata entries");
    const out = Object.create(null);
    for (let i = 0; i < kvCount; i++) {
      const key = r.string();
      const type = r.u32();
      const value = readValue(r, type);
      if (key && key.startsWith("general.") && value !== undefined && value !== null) out[key] = value;
    }
    return out;
  } finally {
    closeSync(fd);
  }
}

/** Build a GGUF header with string/number metadata (used by tests and docs examples). */
export function buildGguf(meta) {
  const parts = [];
  const u32 = (n) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n);
    return b;
  };
  const u64 = (n) => {
    const b = Buffer.alloc(8);
    b.writeBigUInt64LE(BigInt(n));
    return b;
  };
  const str = (s) => {
    const b = Buffer.from(String(s), "utf8");
    return Buffer.concat([u64(b.length), b]);
  };
  const entries = Object.entries(meta);
  parts.push(Buffer.from("GGUF", "latin1"), u32(3), u64(0), u64(entries.length));
  for (const [k, v] of entries) {
    parts.push(str(k));
    if (typeof v === "number") parts.push(u32(4), u32(v));
    else if (Array.isArray(v)) parts.push(u32(9), u32(8), u64(v.length), ...v.map(str));
    else parts.push(u32(8), str(v));
  }
  return Buffer.concat(parts);
}
