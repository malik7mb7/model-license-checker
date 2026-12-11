// Library entry point. See index.d.ts for the types.
import { analyze, normaliseContext } from "./analyze.js";
import { findTargets, readSources } from "./sources.js";

export { analyze, baseLicence, collectClaims, detectMultimodal, explain, isEu, normaliseContext, EU_COUNTRIES, USES } from "./analyze.js";
export { LICENCES, RECOGNISED, TOPICS, VERIFIED, classifyText, findLicence, identifyText } from "./licences.js";
export { findTargets, readSources, defaultCacheDir, fileKind } from "./sources.js";
export { splitFrontMatter } from "./frontmatter.js";
export { readGgufGeneral } from "./gguf.js";
export { fetchHubInfo } from "./online.js";
export { formatText, exitCodeFor, DISCLAIMER } from "./report.js";
export { VERSION } from "./version.js";

/** Check one path (model folder, file or cache folder). Returns one report per model found. */
export function checkPath(path, context = {}) {
  // Throws TypeError at once on a bad context, before any file is read.
  normaliseContext(context);
  return findTargets(path).map((t) => analyze(readSources(t), t, context));
}
