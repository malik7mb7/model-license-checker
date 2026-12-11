// Decide which licence a model is under from its sources, then answer each question
// from the licence's checked clauses, and evaluate the user's own situation if given.
// Rules: sources that disagree give "conflict"; nothing found or an unchecked licence
// gives "unknown". Neither is ever reported as OK.

import { LICENCES, TOPICS, classifyText, findLicence, identifyText } from "./licences.js";
import { cleanText, cleanUrl } from "./text.js";

export const EU_COUNTRIES = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "EL", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
export const USES = ["commercial", "research", "personal"];

const MULTIMODAL_TASKS = new Set(["image-text-to-text", "image-to-text", "visual-question-answering", "document-question-answering", "video-text-to-text", "any-to-any", "audio-text-to-text", "text-to-image", "image-to-image", "text-to-video", "image-to-video", "zero-shot-image-classification", "image-feature-extraction"]);
const TEXT_TASKS = new Set(["text-generation", "text2text-generation", "fill-mask", "feature-extraction", "sentence-similarity", "text-classification", "token-classification", "question-answering", "summarization", "translation", "zero-shot-classification", "table-question-answering", "text-ranking"]);

// Links that name a licence on its publisher's site.
const LINK_HINTS = [
  [/mistral\.ai\/licen[cs]es\/MRL/i, "mrl"],
  [/mistral\.ai\/licen[cs]es\/MNPL/i, "mnpl"],
  [/gemma_4_license|gemma\.ai\/resources\/apache-2/i, "apache-2.0"],
  [/ai\.google\.dev\/gemma\/terms|gemma\.ai\/resources\/terms/i, "gemma"],
  [/deepseek[^\s]*\/LICENSE-MODEL/i, "deepseek"],
  [/apache\.org\/licenses\/LICENSE-2\.0/i, "apache-2.0"],
];

function claim(source, field, raw, licence) {
  return { source, field, raw: cleanText(raw, 200), licence: licence ?? null };
}

function firstLine(text) {
  return String(text ?? "").split(/\r?\n/, 50).map((l) => l.replace(/[#*_`>]/g, "").trim()).find(Boolean) ?? "";
}

/** Claims from licence text. Never echoes the text itself: it may not be a licence at all. */
function textClaims(file, field, text, out) {
  if (!String(text ?? "").trim()) return out.push(claim(file, field, "(empty file)", null));
  const r = classifyText(text);
  if (r.licence) return out.push(claim(file, field, r.licence.name, r.licence));
  if (r.ids.length > 1) {
    for (const id of r.ids) out.push(claim(file, field, `${findLicence(id).name} (title found in the text)`, findLicence(id)));
    return;
  }
  const c = claim(file, field, r.problem ? `text not accepted: ${r.problem}` : "text not recognised", null);
  // The title still names a licence: enough to see a conflict, not enough to trust the text.
  if (r.ids.length === 1) c.named = r.ids[0];
  out.push(c);
}

function asList(v) {
  if (v === undefined || v === null || v === "") return [];
  return Array.isArray(v) ? v : [v];
}

const UNREADABLE = "a licence field that could not be read";
const readable = (v) => (typeof v === "string" && v.trim() !== "") || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" && x.trim() !== ""));

/**
 * Fail closed: a licence key the reader could not turn into text (an empty value, a map, a
 * list of maps, true/false, another case or spelling such as "License" or "licence") gives a
 * claim with no licence, so the result is unknown instead of falling back to other files.
 */
function unreadableClaims(file, data, out) {
  for (const [key, value] of Object.entries(data)) {
    if (!/^licen[cs]e/i.test(key)) continue;
    if (key === "license_link") continue;
    if (!/^license(_name)?$/.test(key) || !readable(value)) out.push(claim(file, key, UNREADABLE, null));
  }
}

/** Claims made by card-like metadata (README front matter or Hub API cardData). */
function cardClaims(file, data, out) {
  if (!data) return;
  unreadableClaims(file, data, out);
  const names = asList(data.license_name);
  for (const raw of asList(data.license)) {
    if (typeof raw !== "string") continue;
    const k = raw.trim().toLowerCase();
    if (k === "other") {
      if (!names.length) out.push(claim(file, "license", "other", null));
    } else if (k !== "unknown") out.push(claim(file, "license", raw, findLicence(raw)));
  }
  for (const raw of names) if (typeof raw === "string") out.push(claim(file, "license_name", raw, findLicence(raw)));
  for (const raw of asList(data.license_link)) {
    if (typeof raw !== "string") continue;
    const hit = LINK_HINTS.find(([re]) => re.test(raw));
    if (hit) out.push(claim(file, "license_link", raw, findLicence(hit[1])));
  }
}

/** Every statement the sources make about the licence. */
export function collectClaims(sources) {
  const out = [];
  for (const s of sources) {
    if (s.error) continue;
    if (s.type === "card") {
      cardClaims(s.file, s.data, out);
      if ((s.unreadable ?? []).length) out.push(claim(s.file, "license", UNREADABLE, null));
      // A repeated licence key: YAML readers keep one value, so count every value given.
      for (const d of s.duplicates ?? []) if (/^license(_name|_link)?$/.test(d.key)) cardClaims(s.file, { [d.key]: d.value, ...(d.key === "license" ? { license_name: s.data?.license_name } : {}) }, out);
    }
    else if (s.type === "hub-api") {
      cardClaims(s.file, s.data.cardData, out);
      if (!s.data.cardData) for (const t of asList(s.data.tags)) if (typeof t === "string" && t.startsWith("license:")) {
        const v = t.slice(8);
        if (v !== "other" && v !== "unknown") out.push(claim(s.file, "tags", v, findLicence(v)));
      }
    } else if (s.type === "licence-file") {
      textClaims(s.file, "text", s.text, out);
    } else if (s.type === "gguf") {
      for (const key of ["general.license", "general.license.name"]) {
        const v = s.data[key];
        if (typeof v === "string" && v.trim()) out.push(claim(s.file, key, v, findLicence(v) ?? identifyText(v)));
      }
      const link = s.data["general.license.link"];
      if (typeof link === "string") {
        const hit = LINK_HINTS.find(([re]) => re.test(link));
        if (hit) out.push(claim(s.file, "general.license.link", link, findLicence(hit[1])));
      }
    } else if (s.type === "modelfile" && s.text) {
      // A one-line LICENSE may just name the licence ("apache-2.0").
      const byName = /\n/.test(s.text.trim()) ? null : findLicence(firstLine(s.text));
      if (byName) out.push(claim(s.file, "LICENSE", byName.name, byName));
      else textClaims(s.file, "LICENSE", s.text, out);
    }
  }
  return out;
}

// Names that mark a vision or other multimodal model.
const MULTIMODAL_NAME = /vision|[-_]vl\b|llava|multimodal|omni\b/i;

/**
 * true (multimodal), false (text only) or null (cannot tell). A licence that only covers
 * multimodal (Llama 4) or text-only (Llama 3.3) releases decides first. A pipeline_tag is
 * only a hint: a text task never overrides a vision base model or name.
 */
export function detectMultimodal(sources, licence = null, names = []) {
  if (licence?.multimodal === "always") return true;
  if (licence?.multimodal === "never") return false;
  if (names.some((n) => MULTIMODAL_NAME.test(String(n)))) return true;
  let result = null;
  for (const s of sources) {
    if (s.error) continue;
    const card = s.type === "card" ? s.data : s.type === "hub-api" ? { ...(s.data.cardData ?? {}), pipeline_tag: s.data.pipeline_tag ?? s.data.cardData?.pipeline_tag } : null;
    const task = typeof card?.pipeline_tag === "string" ? card.pipeline_tag : null;
    if (task && MULTIMODAL_TASKS.has(task)) return true;
    if (task && TEXT_TASKS.has(task)) result = false;
    if (s.type === "config" && s.data) {
      if (s.data.vision_config || s.data.audio_config || s.data.visual || s.data.vision_tower || s.data.mm_vision_tower) return true;
    }
  }
  return result;
}

function gateInfo(sources) {
  let gate = null;
  for (const s of sources) {
    if (s.error) continue;
    const d = s.type === "card" ? s.data : s.type === "hub-api" ? { ...(s.data.cardData ?? {}), gated: s.data.gated ?? s.data.cardData?.gated } : null;
    if (!d) continue;
    const keys = Object.keys(d).filter((k) => k.startsWith("extra_gated_"));
    const gated = d.gated === true || d.gated === "auto" || d.gated === "manual" || d.gated === "true";
    if (!gated && !keys.length) continue;
    gate = gate ?? { mode: null, euBlocked: false, prompt: null, source: s.file };
    if (typeof d.gated === "string" && d.gated !== "true") gate.mode = d.gated;
    if (d.extra_gated_eu_disallowed === true || d.extra_gated_eu_disallowed === "true" || d.extra_gated_eu_disallowed === "True") gate.euBlocked = true;
    if (typeof d.extra_gated_prompt === "string" && !gate.prompt) gate.prompt = cleanText(d.extra_gated_prompt, 300);
  }
  return gate;
}

function baseModels(sources) {
  const out = new Set();
  for (const s of sources) {
    if (s.error) continue;
    const d = s.type === "card" ? s.data : s.type === "hub-api" ? s.data.cardData : null;
    for (const b of asList(d?.base_model)) if (typeof b === "string") out.add(cleanText(b, 200));
    if (s.type === "gguf") {
      for (const [k, v] of Object.entries(s.data)) if (/^general\.base_model\.\d+\.(repo_url|name)$/.test(k) && typeof v === "string") out.add(cleanText(v, 200));
    }
  }
  return [...out].filter(Boolean);
}

// Base models whose licence can be told from the repo name. Only publishers that use one
// licence per model family are listed; anything else is "not known".
const BASE_LICENCE = [
  [/^meta-llama\/(?:Meta-)?Llama-4\b/i, "llama4"],
  [/^meta-llama\/(?:Meta-)?Llama-3\.3\b/i, "llama3.3"],
  [/^meta-llama\/(?:Meta-)?Llama-3\.2\b/i, "llama3.2"],
  [/^meta-llama\/(?:Meta-)?Llama-3\.1\b/i, "llama3.1"],
  [/^meta-llama\/Meta-Llama-3-/i, "llama3"],
  [/^meta-llama\/Llama-2-/i, "llama2"],
  [/^google\/(?:code|rec|shield|data|t)?gemma-(?:[123]|1\.1|2b|7b)/i, "gemma"],
  [/^google\/gemma-4/i, "apache-2.0"],
];

function baseRepo(b) {
  const m = /^(?:https?:\/\/huggingface\.co\/)?([\w.-]+\/[\w.-]+)/.exec(String(b));
  return m ? m[1] : String(b);
}

/** The licence a base model is known to use, or null. */
export function baseLicence(b) {
  const hit = BASE_LICENCE.find(([re]) => re.test(baseRepo(b)));
  return hit ? findLicence(hit[1]) : null;
}

const unknownFacts = (why) => Object.fromEntries(TOPICS.map((t) => [t, { answer: "unknown", summary: why, clauses: [] }]));

/**
 * Analyse one model. `target` = { label, path, note }; `ctx` = { use, region, users }.
 * Returns a plain report object (see index.d.ts).
 */
export function analyze(sources, target = {}, ctx = {}) {
  ctx = normaliseContext(ctx);
  const claims = collectClaims(sources);
  const recognised = claims.filter((c) => c.licence);
  const ids = [...new Set(recognised.map((c) => c.licence.id))];
  const notes = [];
  if (target.note) notes.push(target.note);
  const failed = sources.filter((s) => s.error);
  for (const s of sources) if (s.note) notes.push(cleanText(s.note, 300));
  for (const s of sources) if (s.duplicates?.length) notes.push(`${cleanText(s.file, 100)} gives these keys more than once: ${[...new Set(s.duplicates.map((d) => cleanText(d.key, 60)))].join(", ")}. YAML readers keep only one value; fix the card.`);

  let status;
  let licence = null;
  const reasons = [];
  const named = [...new Set([...ids, ...claims.filter((c) => c.named).map((c) => c.named)])];
  if (ids.length > 1 || named.length > 1) {
    status = "conflict";
    reasons.push(`The sources name different licences: ${claims.filter((c) => c.licence || c.named).map((c) => `${cleanText(c.source, 100)} (${c.field}) says ${c.licence?.id ?? c.named}`).join("; ")}.`);
  } else if (ids.length === 1) {
    licence = recognised[0].licence;
    if (licence.recognisedOnly) {
      status = "unknown";
      reasons.push(`${licence.name} is recognised by name, but this tool has no checked copy of its text. Read it: ${licence.url}`);
    } else status = "identified";
  } else {
    status = "unknown";
    if (!claims.some((c) => !c.licence) && !failed.length) reasons.push("No licence was found in the model files.");
  }
  // Any source this tool could not read or understand may say something else, so the
  // result cannot be "identified": it becomes unknown (a conflict stays a conflict).
  const unread = claims.filter((c) => !c.licence);
  if (unread.length) {
    if (status === "identified") status = "unknown";
    reasons.push(`${ids.length ? "A source says something this tool cannot check" : "The licence is not one this tool knows"}: ${unread.map((c) => `${cleanText(c.source, 100)} (${c.field}): "${c.raw}"`).join("; ")}.`);
  }
  if (failed.length) {
    if (status === "identified") status = "unknown";
    reasons.push(`Some files could not be read, so they may name another licence: ${failed.map((s) => `${cleanText(s.file, 200)}: ${cleanText(s.error, 300)}`).join("; ")}.`);
  }
  if (status !== "identified" && licence && !licence.recognisedOnly) reasons.push(`The other sources name ${licence.name}.`);

  const links = [];
  for (const s of sources) {
    const d = s.error ? null : s.type === "card" ? s.data : s.type === "hub-api" ? s.data.cardData : null;
    for (const l of asList(d?.license_link)) {
      const u = cleanUrl(l);
      if (u) links.push(u);
    }
    if (s.type === "gguf" && !s.error) {
      const u = cleanUrl(s.data["general.license.link"]);
      if (u) links.push(u);
    }
  }

  const facts = status === "identified" ? structuredClone(licence.facts) : unknownFacts(status === "conflict" ? "The sources disagree about the licence." : "The licence is unknown.");
  const bases = baseModels(sources);
  const names = [target.label, hubId(sources), ...bases].filter(Boolean);
  const multimodal = detectMultimodal(sources, status === "identified" ? licence : null, names);
  if (status === "identified" && facts.regions.limits) facts.regions.multimodal = multimodal;
  const gate = gateInfo(sources);
  const baseInfo = bases.map((b) => ({ name: b, licence: baseLicence(b) }));
  if (licence?.note && status === "identified") notes.push(licence.note);
  if (status === "identified" && sources.some((s) => s.type === "policy" && !s.error)) notes.push("A use-policy file is included. The licence makes such policies part of the terms; read it.");
  for (const b of baseInfo) {
    if (b.licence && licence && b.licence.id !== licence.id) notes.push(`Built from ${b.name}, which is published under ${b.licence.name}, not ${licence.name}. A model built from it usually stays under the base model's licence; check which licence really applies.`);
    else if (!b.licence) notes.push(`Built from ${b.name}. The base model's licence may also apply; this tool does not follow it. Check it separately.`);
  }
  if (gate) {
    notes.push(`The Hugging Face repo is gated${gate.mode ? ` (${gate.mode} approval)` : ""}: users must accept terms before download. Those terms may add conditions not covered here.`);
    if (gate.euBlocked) notes.push("The gate is set to refuse users in the European Union (extra_gated_eu_disallowed).");
  }

  const verdicts = evaluate(status, licence, facts, multimodal, gate, ctx, baseInfo);
  let exitCode = 0;
  if (status !== "identified") exitCode = 3;
  else if (verdicts.some((v) => v.result === "blocked")) exitCode = 1;
  else if (verdicts.some((v) => v.result === "unknown")) exitCode = 3;

  return {
    model: cleanText((target.file && hubId(sources)) || target.label || "", 200),
    path: cleanText(target.path ?? "", 400),
    status,
    reasons,
    licence: licence ? { id: licence.id, name: licence.name, url: licence.url, checked: !licence.recognisedOnly, policy: licence.policy ?? null } : null,
    links: [...new Set(links)],
    sources: sources.map((s) => ({ file: cleanText(s.file, 200), type: s.type, ...(s.error ? { error: cleanText(s.error, 300) } : {}) })),
    claims: claims.map((c) => ({ source: cleanText(c.source, 200), field: c.field, value: c.raw, licence: c.licence?.id ?? null })),
    facts,
    multimodal,
    gated: gate,
    baseModels: bases,
    baseLicences: baseInfo.map((b) => ({ name: b.name, licence: b.licence?.id ?? null })),
    notes,
    context: { use: ctx.use ?? null, region: ctx.region ?? null, users: ctx.users ?? null },
    verdicts,
    exitCode,
  };
}

function hubId(sources) {
  const s = sources.find((x) => x.type === "hub-api" && !x.error && typeof x.data.id === "string");
  return s ? s.data.id : null;
}

/** Is a region code (EU or a member state) in the European Union? */
export function isEu(region) {
  if (!region) return false;
  const r = String(region).toUpperCase();
  return r === "EU" || EU_COUNTRIES.includes(r);
}

const REGION = /^(?:EU|[A-Z]{2})$/;

/** Check and normalise a context object; throws TypeError on bad values. */
export function normaliseContext(ctx = {}) {
  const out = {};
  if (ctx.use !== undefined && ctx.use !== null) {
    const u = String(ctx.use).trim().toLowerCase();
    if (!USES.includes(u)) throw new TypeError(`use must be one of ${USES.join(", ")}`);
    out.use = u;
  }
  if (ctx.users !== undefined && ctx.users !== null) {
    if (typeof ctx.users !== "number" || !Number.isFinite(ctx.users) || ctx.users < 0 || !Number.isInteger(ctx.users)) throw new TypeError("users must be a whole number of monthly active users, such as 800000000");
    out.users = ctx.users;
  }
  if (ctx.region !== undefined && ctx.region !== null) {
    const r = String(ctx.region).trim().toUpperCase();
    if (!REGION.test(r)) throw new TypeError("region must be a two-letter country code or EU");
    out.region = r;
  }
  return out;
}

function evaluate(status, licence, facts, multimodal, gate, ctx, baseInfo = []) {
  const v = [];
  const has = ctx.use || ctx.region || ctx.users !== undefined && ctx.users !== null;
  if (!has) return v;
  if (status !== "identified") {
    v.push({ topic: "licence", result: "unknown", text: "The licence could not be identified, so nothing can be said about your use." });
    return v;
  }
  const users = ctx.users ?? null;
  if (ctx.use === "commercial") {
    const a = facts.commercial.answer;
    if (a === "no") v.push({ topic: "commercial", result: "blocked", text: "Commercial use is not allowed by this licence." });
    else if (a === "yes") v.push({ topic: "commercial", result: "ok", text: "Commercial use is allowed by the licence text; the other conditions above still apply." });
    else if (a === "conditional" && facts.users.threshold && users !== null && users <= facts.users.threshold) v.push({ topic: "commercial", result: "ok", text: "Commercial use is allowed: the only commercial condition is the user-count limit, checked below." });
    else if (a === "conditional") v.push({ topic: "commercial", result: "condition", text: `Commercial use is allowed with conditions: ${facts.commercial.summary}` });
    else v.push({ topic: "commercial", result: "unknown", text: "Unknown whether commercial use is allowed." });
  } else if (ctx.use && licence.limitedUse) {
    v.push({ topic: "use", result: "condition", text: `${ctx.use === "research" ? "Research" : "Personal"} use is allowed only within the licence's definition. ${licence.limitedUse.summary} The licence says: "${licence.limitedUse.clauses[0].quote}" (${licence.limitedUse.clauses[0].section})` });
  } else if (ctx.use) {
    v.push({ topic: "use", result: "ok", text: `${ctx.use === "research" ? "Research" : "Personal"} use: no clause in this licence forbids it; the use restrictions above still apply.` });
  }
  const t = facts.users;
  if (t.answer === "conditional" && t.threshold) {
    const onlyCommercial = licence.id === "qwen" || licence.id === "tongyi-qianwen";
    // Llama counts users on the model version's release date, not today.
    const atRelease = licence.id.startsWith("llama");
    if (onlyCommercial && ctx.use && ctx.use !== "commercial") v.push({ topic: "users", result: "ok", text: `The ${formatCount(t.threshold)} user limit applies to commercial use only.` });
    else if (users === null) {
      if (ctx.use === "commercial") v.push({ topic: "users", result: "condition", text: `Check your monthly active users: above ${formatCount(t.threshold)} you need a separate licence.` });
    } else if (users > t.threshold && onlyCommercial && !ctx.use) v.push({ topic: "users", result: "condition", text: `${formatCount(users)} monthly active users is above the ${formatCount(t.threshold)} limit. The limit applies only if you use the model commercially; then you must request a licence first. Add --use to check.` });
    else if (users > t.threshold && atRelease) v.push({ topic: "users", result: "condition", text: `${formatCount(users)} monthly active users is above the ${formatCount(t.threshold)} limit. The licence counts users on the model version's release date (${licence.released ?? "see the licence"}); if you had more then, you must request a licence from Meta first.` });
    else if (users > t.threshold) v.push({ topic: "users", result: "blocked", text: `${formatCount(users)} monthly active users is above the ${formatCount(t.threshold)} limit: you must request a licence first.` });
    else v.push({ topic: "users", result: "ok", text: `${formatCount(users)} monthly active users is not above the ${formatCount(t.threshold)} limit.` });
  }
  if (ctx.region) {
    const eu = isEu(ctx.region);
    const limits = facts.regions.limits ?? [];
    const euLimit = limits.find((l) => l.region === "EU");
    if (euLimit && eu) {
      if (multimodal === true) v.push({ topic: "regions", result: "blocked", text: "This is a multimodal model and you are in the EU: the licence does not grant you the rights (end users of a product that contains it are not affected)." });
      else if (multimodal === false) v.push({ topic: "regions", result: "ok", text: "The EU limit covers multimodal models only, and this model's files describe a text-only model." });
      else v.push({ topic: "regions", result: "unknown", text: "The EU limit covers multimodal models. The files do not say whether this model is multimodal; check before using it in the EU." });
    } else if (facts.regions.answer === "unknown") v.push({ topic: "regions", result: "unknown", text: "Unknown whether the licence limits regions." });
    else v.push({ topic: "regions", result: "ok", text: `No regional limit for ${String(ctx.region).toUpperCase()} in the licence text.` });
    if (gate?.euBlocked && eu) v.push({ topic: "regions", result: "condition", text: "The Hugging Face gate refuses downloads from the EU for this repo." });
  }
  for (const b of baseInfo) {
    if (b.licence && b.licence.id === licence.id) continue;
    if (b.licence) v.push({ topic: "base-model", result: "unknown", text: `Built from ${b.name}, which is published under ${b.licence.name}, but this model's files say ${licence.name}. The base model's licence usually still applies; read it before relying on this result.` });
    else v.push({ topic: "base-model", result: "condition", text: `Built from ${b.name}, whose licence this tool does not check. It may add conditions; read it.` });
  }
  return v;
}

export function formatCount(n) {
  return Number(n).toLocaleString("en-US");
}

/** Facts for a licence id, for "explain". */
export function explain(id) {
  const l = findLicence(id);
  if (!l) return null;
  return { id: l.id, name: l.name, url: l.url, checked: !l.recognisedOnly, policy: l.policy ?? null, note: l.note ?? null, facts: l.recognisedOnly ? unknownFacts("This licence is recognised by name only; this tool has no checked copy of its text.") : structuredClone(l.facts) };
}

export { LICENCES };
