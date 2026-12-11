export type Topic = "commercial" | "attribution" | "users" | "regions" | "restrictions" | "other";
export type Answer = "yes" | "no" | "conditional" | "required" | "none-stated" | "unknown";
export type Status = "identified" | "unknown" | "conflict";
export type Use = "commercial" | "research" | "personal";
export type VerdictResult = "ok" | "condition" | "blocked" | "unknown";

export interface Clause {
  section: string;
  /** Exact words from the licence text at `url`. */
  quote: string;
  url: string;
}

export interface Fact {
  answer: Answer;
  summary: string;
  clauses: Clause[];
  /** users: monthly active users above which a separate licence is needed. */
  threshold?: number;
  /** regions: the limits, e.g. [{ region: "EU", scope: "multimodal" }]. */
  limits?: { region: string; scope?: string }[];
  /** regions: whether this model looks multimodal (null: cannot tell). */
  multimodal?: boolean | null;
}

export type Facts = Record<Topic, Fact>;

export interface Licence {
  id: string;
  name: string;
  url: string;
  aliases: string[];
  text: RegExp[];
  facts: Facts;
  policy?: string;
  note?: string;
  released?: string;
}

export interface RecognisedLicence {
  id: string;
  name: string;
  url: string;
  recognisedOnly: true;
}

export interface Context {
  use?: Use;
  /** "EU" or a two-letter country code. */
  region?: string;
  /** Monthly active users. */
  users?: number;
}

export interface Source {
  type: string;
  file: string;
  error?: string;
  [key: string]: unknown;
}

export interface Verdict {
  topic: string;
  result: VerdictResult;
  text: string;
}

export interface Report {
  model: string;
  path: string;
  status: Status;
  reasons: string[];
  licence: { id: string; name: string; url: string; checked: boolean; policy: string | null } | null;
  links: string[];
  sources: { file: string; type: string; error?: string }[];
  claims: { source: string; field: string; value: string; licence: string | null }[];
  facts: Facts;
  multimodal: boolean | null;
  gated: { mode: string | null; euBlocked: boolean; prompt: string | null; source: string } | null;
  baseModels: string[];
  /** Base models with the licence this tool knows they use (from the repo name), or null. */
  baseLicences: { name: string; licence: string | null }[];
  notes: string[];
  context: { use: Use | null; region: string | null; users: number | null };
  verdicts: Verdict[];
  /** 0 nothing blocks, 1 blocked by the licence, 3 unknown or conflict. */
  exitCode: 0 | 1 | 3;
}

export interface Target {
  label: string;
  path: string;
  dir: string;
  root: string;
  file?: string;
  note?: string | null;
}

/** Check one path (model folder, file, or Hugging Face cache folder). One report per model. */
export function checkPath(path: string, context?: Context): Report[];
export function analyze(sources: Source[], target?: Partial<Target>, context?: Context): Report;
export function findTargets(path: string): Target[];
export function readSources(target: Target): Source[];
export function collectClaims(sources: Source[]): Report["claims"];
export function detectMultimodal(sources: Source[], licence?: Licence | null, names?: string[]): boolean | null;
/** The licence a base model is known to use, from its repo name (meta-llama, google gemma), or null. */
export function baseLicence(name: string): Licence | null;
/** Check and normalise a context; throws TypeError on a bad use, users or region. */
export function normaliseContext(context?: Context): Context;
/**
 * Classify licence text. `licence` is set only when the text has exactly one licence title,
 * every checked clause word for word, and no added non-commercial wording.
 */
export function classifyText(text: string): { licence: Licence | null; ids: string[]; problem: string | null };
export function explain(id: string): { id: string; name: string; url: string; checked: boolean; policy: string | null; note: string | null; facts: Facts } | null;
export function findLicence(name: string): Licence | RecognisedLicence | null;
export function identifyText(text: string): Licence | null;
export function isEu(region: string | null | undefined): boolean;
export function defaultCacheDir(env?: Record<string, string | undefined>): string;
export function fileKind(name: string): string | null;
export function splitFrontMatter(text: string): { data: Record<string, unknown> | null; body: string; duplicates: { key: string; value: unknown }[] };
export function readGgufGeneral(path: string): Record<string, string | number | boolean>;
/** Read-only GET of https://huggingface.co/api/models/<id>. No credentials are sent. */
export function fetchHubInfo(id: string, options?: { fetch?: typeof fetch; timeout?: number }): Promise<Record<string, unknown>>;
export function formatText(reports: Report[]): string;
export function exitCodeFor(reports: Report[]): 0 | 1 | 3;

export const LICENCES: Licence[];
export const RECOGNISED: RecognisedLicence[];
export const TOPICS: Topic[];
export const VERIFIED: string;
export const EU_COUNTRIES: string[];
export const USES: Use[];
export const DISCLAIMER: string;
export const VERSION: string;
