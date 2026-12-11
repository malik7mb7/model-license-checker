// Plain-text output. Every string from model files was cleaned in analyze(); quotes and
// links from the built-in licence data are trusted.

import { TOPICS, VERIFIED } from "./licences.js";
import { formatCount } from "./analyze.js";
import { cleanText } from "./text.js";

export const DISCLAIMER = "Not legal advice. This report quotes licence text to help you read it; the full licence and your lawyer decide.";

export const TOPIC_LABELS = {
  commercial: "Commercial use",
  attribution: "Attribution",
  users: "User-count limit",
  regions: "Regional limits",
  restrictions: "Use restrictions",
  other: "Other conditions",
};

const ANSWER_LABELS = {
  yes: "YES",
  no: "NO",
  conditional: "WITH CONDITIONS",
  required: "REQUIRED",
  "none-stated": "NONE STATED",
  unknown: "UNKNOWN",
};

const RESULT_LABELS = { ok: "OK", condition: "CHECK", blocked: "BLOCKED", unknown: "UNKNOWN" };

function wrap(text, indent, width = 88, first = "") {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = first;
  let fresh = true;
  for (const w of words) {
    if (!fresh && indent.length + cur.length + 1 + w.length > width) {
      lines.push(indent + cur);
      cur = " ".repeat(first.length) + w;
    } else cur = fresh ? first + w : `${cur} ${w}`;
    fresh = false;
  }
  if (cur) lines.push(indent + cur);
  return lines;
}

/** Text lines for the six topics. */
export function formatFacts(facts, multimodal) {
  const lines = [];
  for (const t of TOPICS) {
    const f = facts[t];
    let label = ANSWER_LABELS[f.answer] ?? f.answer.toUpperCase();
    if (t === "users" && f.threshold) label = `ABOVE ${formatCount(f.threshold)} MONTHLY ACTIVE USERS`;
    if (t === "regions" && f.limits?.length) label = f.limits.map((l) => `${l.region}${l.scope ? ` (${l.scope} models)` : ""}`).join(", ");
    lines.push(`${TOPIC_LABELS[t]}: ${label}`);
    lines.push(...wrap(f.summary, "  "));
    if (t === "regions" && f.limits?.length && multimodal !== undefined) {
      lines.push(`  This model: ${multimodal === true ? "multimodal" : multimodal === false ? "text only" : "cannot tell from its files whether it is multimodal"}.`);
    }
    for (const c of f.clauses) {
      const q = /^["“]/.test(c.quote) ? c.quote : `"${c.quote}"`;
      lines.push(...wrap(`§ ${c.section}: ${q}`, "  "));
      lines.push(`    ${c.url}`);
    }
  }
  return lines;
}

export function formatReport(r) {
  const lines = [];
  lines.push(`Model: ${r.model || "(unnamed)"}`);
  if (r.path) lines.push(`Path: ${r.path}`);
  if (r.licence && r.status === "identified") {
    lines.push(`Licence: ${r.licence.name} (${r.licence.id})`);
    lines.push(`  Text: ${r.licence.url}`);
    if (r.licence.policy) lines.push(`  Use policy: ${r.licence.policy}`);
  } else {
    lines.push(`Licence: ${r.status === "conflict" ? "CONFLICT" : "UNKNOWN"}`);
    for (const why of r.reasons) lines.push(...wrap(why, "  "));
    for (const l of r.links) lines.push(`  Link given by the model: ${l}`);
  }
  const found = r.claims.map((c) => `${c.source} (${c.field}: ${c.value})`);
  if (found.length) lines.push(...wrap(`Found in: ${found.join("; ")}`, "  "));
  lines.push("");
  lines.push(...formatFacts(r.facts, r.facts.regions?.limits ? r.multimodal : undefined));
  if (r.notes.length) {
    lines.push("");
    for (const n of r.notes) lines.push(...wrap(`Note: ${cleanText(n, 1000)}`, ""));
  }
  if (r.gated?.prompt) lines.push(...wrap(`Gate text: "${r.gated.prompt}"`, "  "));
  if (r.verdicts.length) {
    const ctx = [];
    if (r.context.use) ctx.push(`${r.context.use} use`);
    if (r.context.users !== null) ctx.push(`${formatCount(r.context.users)} monthly active users`);
    if (r.context.region) ctx.push(`region ${String(r.context.region).toUpperCase()}`);
    lines.push("");
    lines.push(`For your situation (${ctx.join(", ")}):`);
    for (const v of r.verdicts) lines.push(...wrap(v.text, "  ", 88, RESULT_LABELS[v.result].padEnd(8)));
  }
  return lines;
}

/** Full text output for several reports. */
export function formatText(reports) {
  const lines = [DISCLAIMER, ""];
  reports.forEach((r, i) => {
    if (i) lines.push("", "-".repeat(60), "");
    lines.push(...formatReport(r));
  });
  lines.push("");
  lines.push(`Licence quotes checked against the official texts on ${VERIFIED}. Licences change: follow the links.`);
  lines.push(resultLine(reports));
  return lines.join("\n") + "\n";
}

export function exitCodeFor(reports) {
  if (reports.some((r) => r.exitCode === 1)) return 1;
  if (reports.some((r) => r.exitCode === 3)) return 3;
  return 0;
}

export function resultLine(reports) {
  const code = exitCodeFor(reports);
  if (code === 1) return "Result: the licence blocks the situation you described (exit 1).";
  if (code === 3) return "Result: unknown or conflicting licence information. Unknown is not OK: check by hand (exit 3).";
  if (!reports.some((r) => r.verdicts.length)) return "Result: licence identified (exit 0). Add --use, --users or --region to check your own situation.";
  const open = reports.reduce((n, r) => n + r.verdicts.filter((v) => v.result === "condition").length, 0);
  if (open) return `Result: licence identified; ${open} condition${open === 1 ? "" : "s"} above need${open === 1 ? "s" : ""} your own check (exit 0).`;
  return "Result: licence identified; nothing found that blocks the situation you described (exit 0).";
}
