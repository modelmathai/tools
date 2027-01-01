// Looks things up in ModelMath's public model list. Nothing here uses the network: src/api.js downloads the list,
// and every question is answered on this computer.
import { clean, UserError } from "./util.js";

export const SITE = "https://modelmath.io";
export const TASKS = ["coding", "code_review", "reasoning", "chat", "long_context", "bulk", "vision"];
const SCORES = { aa_coding: "coding", aa_intelligence: "intelligence" };

const number = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const text = (v) => clean(v).replace(/\s+/g, " ").trim();

/** Keeps only the fields used here, and treats anything missing or odd as unknown, so a change to the list cannot turn into a wrong answer. */
export function readCatalog(json) {
  const models = (Array.isArray(json?.models) ? json.models : []).filter((m) => m && typeof m.id === "string").map((m) => {
    let priceIn = number(m.priceIn), priceOut = number(m.priceOut);
    // Models billed per song or image are listed at 0. That means "no price per token", not "no cost".
    if (priceIn === 0 && priceOut === 0) priceIn = priceOut = null;
    const scores = {};
    for (const k of Object.keys(SCORES)) { const v = number(m.benchmarks?.[k]?.value); if (v !== null) scores[k] = { value: v, source: text(m.benchmarks[k].source) }; }
    return {
      id: text(m.id), name: text(m.name) || text(m.id), provider: text(m.provider), released: text(m.released), context: number(m.context), maxOutput: number(m.maxOutput),
      priceIn, priceOut, scores, vision: m.vision === true, tools: m.tools === true, reasoning: m.reasoning === true, open: typeof m.hf === "string" && m.hf !== "",
      goodFor: (Array.isArray(m.goodFor) ? m.goodFor : []).map((g) => text(g?.tag)), aliases: Object.values(m.aliases ?? {}).filter((a) => typeof a === "string"),
      flags: (Array.isArray(m.flags) ? m.flags : []).map(text), freeId: typeof m.freeId === "string" ? text(m.freeId) : null,
    };
  });
  if (!models.length) throw new UserError("ModelMath's model list could not be read. It may have changed, so update this tool: npm install -g github:modelmathai/tools");
  return { updated: text(json.generatedAt), sources: (Array.isArray(json.sources) ? json.sources : []).filter((s) => s?.ok).map((s) => text(s.name)), models };
}

const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const tail = (s) => s.split("/").at(-1);

/** Finds a model by the names people and config files use: "Claude Opus 5.6", "claude-opus-5-6" or "anthropic/claude-opus-5.6". Never guesses. */
export function findModel(models, asked) {
  const q = text(asked), names = (m) => [m.id, tail(m.id), m.name, ...m.aliases, ...m.aliases.map(tail)].map(squash);
  const exact = models.find((m) => m.id === q.toLowerCase());
  if (exact) return exact;
  // Cloud services add a region, a date and a version, as in us.anthropic.claude-opus-5-6-20261221-v1:0
  const plain = tail(q.toLowerCase()).replace(/^(?:[a-z]{2,6}\.)?(?:anthropic|meta|mistral|amazon|cohere|deepseek)\./, "").replace(/(?:-v\d+(?::\d+)?)$/, "").replace(/[-@]20\d{6}$/, "").replace(/-latest$/, "");
  for (const want of new Set([q, tail(q), plain].map(squash))) {
    const hits = want ? models.filter((m) => names(m).includes(want)) : [];
    if (hits.length === 1) return hits[0];
    if (hits.length) throw new UserError(`"${q}" matches more than one model: ${hits.map((m) => m.id).join(", ")}. Use one of these ids.`);
  }
  const words = q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  const near = models.map((m) => ({ m, n: words.filter((w) => `${m.id} ${m.name}`.toLowerCase().includes(w)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 5);
  throw new UserError(`"${q}" is not in ModelMath's list. ${near.length ? `Similar names: ${near.map((x) => x.m.id).join(", ")}. These are different models, so do not treat one as the other.` : "It may be new, retired or misspelled."}`);
}

/** US dollars for one request. Without token counts, the price of a million tokens with three read for each one written. */
export const cost = (m, tokens) => (m.priceIn === null || m.priceOut === null ? null : tokens ? (m.priceIn * tokens.input + m.priceOut * tokens.output) / 1e6 : (3 * m.priceIn + m.priceOut) / 4);

// At the same cost, the better score comes first.
const byCost = (tokens, key) => (a, b) => cost(a, tokens) - cost(b, tokens) || (b.scores[key]?.value ?? -1) - (a.scores[key]?.value ?? -1) || a.id.localeCompare(b.id);
const scoreFor = (task) => (task === "coding" || task === "code_review" ? "aa_coding" : "aa_intelligence");

export function findModels(models, f, tokens) {
  const key = scoreFor(f.task);
  let hits = models.filter((m) =>
    (!f.task || m.goodFor.includes(f.task)) && (!f.needs || f.needs.every((n) => m[n])) && (!f.provider || squash(m.provider) === squash(f.provider)) &&
    (!f.open_weights || m.open) && (!f.min_context || (m.context ?? 0) >= f.min_context) && (f.min_score === undefined || (m.scores[key]?.value ?? -1) >= f.min_score) &&
    (f.max_input_price === undefined || (m.priceIn ?? Infinity) <= f.max_input_price) && (f.max_output_price === undefined || (m.priceOut ?? Infinity) <= f.max_output_price));
  const sort = f.sort ?? "cheapest";
  const all = hits.length;
  if (sort === "cheapest") hits = hits.filter((m) => cost(m, tokens) !== null).sort(byCost(tokens, key));
  if (sort === "best_score") hits = hits.filter((m) => m.scores[key]).sort((a, b) => b.scores[key].value - a.scores[key].value || byCost(tokens, key)(a, b));
  if (sort === "newest") hits.sort((a, b) => b.released.localeCompare(a.released) || a.id.localeCompare(b.id));
  return { hits, left: all - hits.length, key, sort };
}

/** Cheaper models that can do what this one does, and score about as well on the same test. */
export function findCheaper(models, current, { job, max_score_drop = 5, needs, open_weights }, tokens) {
  const now = cost(current, tokens);
  if (now === null) throw new UserError(`${current.name} has no price per token in ModelMath's list, so there is nothing to compare.`);
  const wanted = job === "coding" ? ["aa_coding", "aa_intelligence"] : ["aa_intelligence", "aa_coding"];
  const key = wanted.find((k) => current.scores[k]);
  const must = needs ?? ["vision", "tools", "reasoning"].filter((n) => current[n]);
  const able = models.filter((m) => m.id !== current.id && must.every((n) => m[n]) && (!open_weights || m.open) && cost(m, tokens) !== null && cost(m, tokens) < now);
  const hits = key ? able.filter((m) => m.scores[key] && m.scores[key].value >= current.scores[key].value - max_score_drop) : [];
  // When nothing is close enough, the best-scoring cheaper model still shows what the saving would cost in quality.
  const closest = key && !hits.length ? able.filter((m) => m.scores[key]).sort((a, b) => b.scores[key].value - a.scores[key].value || byCost(tokens, key)(a, b))[0] : null;
  return { hits: hits.sort(byCost(tokens, key)), closest, key, wanted: wanted[0], must, unscored: key ? able.filter((m) => !m.scores[key]).length : able.length };
}

export const scoreName = (key) => `Artificial Analysis ${SCORES[key]} score`;
