// Shared by the "Can I run it?" and "Replace my AI" pages, the model pages and the MCP tools. Pure functions, no DOM.
// Every size is a file size from Hugging Face when a ready-made 4-bit file exists. Otherwise it is an estimate and marked as one.

/** GB per billion parameters in a typical 4-bit file (Q4_K_M averages a little over 4 bits). */
const GB_PER_B = 0.6;
/** Room for the conversation and the app that runs the model, on top of the file. */
const RUN_OVERHEAD_GB = 2;

/** Memory needed to run a model at 4-bit with a normal-length chat. Long documents need more. Null when its size is unknown. */
export function memoryNeed4bit(info) {
  if (!info) return null;
  if (info.gguf?.gb) return { gb: Math.ceil(info.gguf.gb * 1.05 + RUN_OVERHEAD_GB), basis: "file" };
  if (info.params) {
    // Some models ship already compressed, so the 4-bit size is never larger than the original download.
    const est = Math.min(info.params * GB_PER_B, info.fileGB ?? Infinity);
    return { gb: Math.ceil(est * 1.05 + RUN_OVERHEAD_GB), basis: "estimate" };
  }
  return null;
}

/** What a computer can give a model. macOS keeps part of the memory for itself, and so does Windows or Linux. */
export const MACHINES = {
  mac: { label: "Mac (Apple chip)", field: "Memory", sizes: [8, 16, 24, 32, 36, 48, 64, 96, 128, 256, 512], start: 32, usable: (gb) => gb * (gb > 36 ? 0.75 : 0.67), note: "macOS lets a model use about two thirds of the memory, or three quarters on Macs with more than 36 GB." },
  gpu: { label: "PC with a graphics card", field: "Graphics card memory", sizes: [4, 6, 8, 12, 16, 24, 32, 48, 96], start: 12, usable: (gb) => gb * 0.95, note: "This is the memory on the card, not the PC's own memory. A larger model can spill into the PC's memory, but it becomes slow." },
  cpu: { label: "PC without a graphics card", field: "Memory", sizes: [8, 16, 32, 64, 128], start: 16, usable: (gb) => Math.max(0, gb - 5), note: "Models run on the processor, which is slow. Small models work best." },
};

/** "fits", "tight" (closes other apps, short chats) or "no". */
export function fitOn(need, kind, gb) {
  if (!need) return "unknown";
  const room = MACHINES[kind].usable(gb);
  return need.gb <= room * 0.85 ? "fits" : need.gb <= room ? "tight" : "no";
}

/** The name Ollama uses for a model's 4-bit file. Null when there is no single file, or the name isn't safe to put in a command. */
export const ollamaName = (m) => (m.gguf && !m.gguf.split && /^[\w.-]+\/[\w.-]+$/.test(m.gguf.repo) && /^[\w-]+$/.test(m.gguf.tag) ? `hf.co/${m.gguf.repo}:${m.gguf.tag}` : null);

/**
 * Up to three open models to try on this computer, one per maker. Comfortable fits come first, then the best score.
 * Most small models have no score, so after the scored ones we take the largest. Models that can't use tools (mostly
 * translators and older ones) and models over a year old are left out.
 */
export function localPicks(rows, kind, gb, { coding = false, now = Date.now() } = {}) {
  const score = (m) => (coding ? m.coding : null) ?? m.score ?? -1;
  const makers = new Set();
  return rows
    .map((m) => ({ ...m, fit: fitOn(m.needGB == null ? null : { gb: m.needGB }, kind, gb) }))
    .filter((m) => (m.fit === "fits" || m.fit === "tight") && m.tools && ollamaName(m) && now - Date.parse(m.released) < 366 * 864e5)
    .sort((a, b) => Number(b.fit === "fits") - Number(a.fit === "fits") || score(b) - score(a) || b.needGB - a.needGB || (b.released ?? "").localeCompare(a.released ?? ""))
    .filter((m) => !makers.has(m.provider) && makers.add(m.provider))
    .slice(0, 3);
}

/** The smallest common Mac and graphics card that run it, for one-line summaries. */
export function smallestMachine(need) {
  if (!need) return null;
  const first = (kind) => MACHINES[kind].sizes.find((gb) => fitOn(need, kind, gb) !== "no") ?? null;
  return { mac: first("mac"), gpu: first("gpu") };
}

/** Work people pay for, with typical tokens per run. Only the balance of input to output matters for the saving. */
export const JOBS = {
  chat: { label: "Chat and writing", tin: 1500, tout: 500, score: "aa_intelligence" },
  coding: { label: "Coding", tin: 60000, tout: 8000, score: "aa_coding" },
  docs: { label: "Reading long documents", tin: 100000, tout: 1500, score: "aa_intelligence", context: 128000 },
  extract: { label: "Sorting or extracting data", tin: 2000, tout: 300, score: "aa_intelligence" },
};
export const SCORE_NAMES = { aa_intelligence: "intelligence index", aa_coding: "coding agent index" };

export const jobCost = (m, job) => (m.priceIn == null || m.priceOut == null ? null : (job.tin * m.priceIn + job.tout * m.priceOut) / 1e6);
const scoreOf = (m, key) => m.benchmarks?.[key]?.value ?? null;

/**
 * Open-weight models that cost less for the same tokens. `spend` is dollars a month on the current model and
 * `share` (0 to 1) is how much of that work moves. A model is listed only if nothing else is both cheaper and better.
 */
export function replacements(models, current, { job: jobId = "chat", spend = 0, share = 0.5, vision = false, limit = 4 } = {}) {
  const job = JOBS[jobId] ?? JOBS.chat;
  const now = jobCost(current, job);
  let key = job.score;
  if (scoreOf(current, key) == null) {
    const other = key === "aa_coding" ? "aa_intelligence" : "aa_coding";
    if (scoreOf(current, other) != null) key = other;
  }
  const mine = scoreOf(current, key);
  const pool = models
    .filter((m) => m.hf && m.id !== current.id && m.priceIn > 0 && m.priceOut > 0 && (!vision || m.vision) && (!job.context || (m.context ?? 0) >= job.context))
    .map((m) => ({ m, cost: jobCost(m, job), score: scoreOf(m, key) }))
    .filter((x) => now != null && x.cost < now);
  const scored = pool.filter((x) => x.score != null).sort((a, b) => b.score - a.score || a.cost - b.cost);
  const best = [];
  for (const x of scored) if (!best.length || x.cost < best[best.length - 1].cost) best.push(x);
  const moved = Math.max(0, spend) * Math.min(1, Math.max(0, share));
  return {
    job: jobId, scoreKey: key, currentScore: mine, moved,
    unscored: pool.length - scored.length,
    results: best.slice(0, limit).map((x) => {
      const cheaper = 1 - x.cost / now;
      const kept = mine == null ? null : x.score / mine;
      return { id: x.m.id, name: x.m.name, provider: x.m.provider, score: x.score, kept, level: kept == null ? "unknown" : kept >= 0.95 ? "close" : kept >= 0.75 ? "lower" : "basic", cheaper, saved: moved * cheaper };
    }),
  };
}

/** A license id in plain words. Only MIT and Apache 2.0 are called fine for commercial use. */
export function licenseName(id) {
  if (!id) return "";
  if (id === "mit") return "MIT license";
  if (id === "apache-2.0") return "Apache 2.0 license";
  if (/(^|-)nc(-|$)/.test(id)) return "Non-commercial license";
  return "Maker's own license";
}
