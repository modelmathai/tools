// A helper for AI assistants such as Claude Code, Cursor and VS Code. They start `modelmath mcp` and ask it about models.
// It speaks the Model Context Protocol over stdin and stdout, in the 2026-07-28 version and the older ones that begin with `initialize`.
// It only reads: it has no key, changes no files, and does not send the questions anywhere.
import { createInterface } from "node:readline";
import { cost, findCheaper, findModel, findModels, scoreName, SITE, TASKS } from "./catalog.js";
import { clean, UserError } from "./util.js";

const MODERN = ["2026-07-28"], LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const META = "io.modelcontextprotocol/";
const CAPABILITIES = { tools: {} };
const INSTRUCTIONS = "Current prices, limits and test scores of AI models, from ModelMath. Use it whenever someone asks which model to use, what a model costs, or how to spend less, because your own knowledge of models and prices is out of date. Pass on any warning in the answer, and say so when a model has no score.";

const int = (description, minimum, maximum) => ({ type: "integer", minimum, maximum, description });
const TOKENS = {
  input_tokens: int("Tokens sent in one request. Give both token counts to rank by the real cost of a request.", 0, 1e9),
  output_tokens: int("Tokens written in one request, including thinking.", 0, 1e9),
};
const MONTH = int("Requests in a month, for the monthly cost. Needs both token counts.", 1, 1e9);
const NEEDS = { type: "array", items: { type: "string", enum: ["vision", "tools", "reasoning"] }, description: "What the model must support: vision (reads images), tools (calls tools, needed for agents), reasoning (thinks first)." };
const OPEN = { type: "boolean", description: "Only open-weight models, which people can download and run themselves." };

export const TOOLS = [
  {
    name: "find_models", title: "Find a model",
    description: "Find AI models that fit a task, needs and price limit. Cheapest first unless you ask for another order. Example: the cheapest model that is good at coding and reads images.",
    properties: {
      task: { type: "string", enum: TASKS, description: "Only models that ModelMath lists as good for this. Coding, code_review and reasoning need strong test scores. Leave out to see every model." },
      needs: NEEDS, provider: { type: "string", description: "Only this company, such as anthropic, openai, google or mistralai." }, open_weights: OPEN,
      min_context: int("Smallest context window, in tokens.", 0, 1e9),
      min_score: { type: "number", minimum: 0, maximum: 100, description: "Lowest score allowed: the coding score for coding and code_review, otherwise the intelligence score. Leaves out models with no score." },
      max_input_price: { type: "number", minimum: 0, description: "US dollars per million input tokens." }, max_output_price: { type: "number", minimum: 0, description: "US dollars per million output tokens." },
      sort: { type: "string", enum: ["cheapest", "best_score", "newest"] }, ...TOKENS, limit: int("How many to list. Default 5.", 1, 20),
    },
    run: find,
  },
  {
    name: "find_cheaper", title: "Find a cheaper match",
    description: "Given the model in use, find cheaper ones with the same abilities and a similar score on the same independent test.",
    properties: {
      model: { type: "string", description: "The model in use, by name or id, such as claude-opus-5-6." },
      job: { type: "string", enum: ["coding", "general"], description: "Which score to compare. Default general." },
      max_score_drop: { type: "number", minimum: 0, maximum: 100, description: "How many points lower a match may score. Default 5." },
      needs: { ...NEEDS, description: NEEDS.description + " Default: everything the current model supports. Give a shorter list, or an empty one, if the work needs less." },
      open_weights: OPEN, ...TOKENS, requests_per_month: MONTH, limit: int("How many to list. Default 5.", 1, 20),
    },
    required: ["model"], run: cheaper,
  },
  {
    name: "compare_models", title: "Compare models and costs",
    description: "Price, context window, abilities and scores of 1 to 6 models, side by side. With token counts, also what each would cost per request and per month.",
    properties: {
      models: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 6, description: "Names or ids, such as claude-sonnet-5.6 or GPT-6.3 Astra." },
      ...TOKENS, requests_per_month: MONTH,
    },
    required: ["models"], run: compare,
  },
];

const usd = (n) => (n === 0 ? "$0" : n >= 100 ? `$${Math.round(n).toLocaleString("en-US")}` : n >= 1 ? `$${n.toFixed(2)}` : `$${Number(n.toPrecision(4)).toFixed(10).replace(/0+$/, "").replace(/\.(\d?)$/, (_, d) => `.${d.padEnd(2, "0")}`)}`);
const size = (n) => (n === null ? "unknown" : n >= 1e6 ? `${Number((n / 1e6).toFixed(2))}M` : `${Math.round(n / 1000)}K`);
const price = (m) => (m.priceIn === null || m.priceOut === null ? "no price per token listed" : `${usd(m.priceIn)} in, ${usd(m.priceOut)} out`);
const LABELS = { vision: "reading images", tools: "calling tools", reasoning: "thinking first" };

function card(m, tokens, perMonth) {
  const c = cost(m, tokens), scores = ["aa_coding", "aa_intelligence"].filter((k) => m.scores[k]).map((k) => `${k === "aa_coding" ? "coding" : "intelligence"} ${m.scores[k].value}`);
  const lines = [`${m.name} (${m.id})`, `  Price per million tokens: ${price(m)}`];
  if (tokens && c !== null) lines.push(`  Cost: ${usd(c)} per request${perMonth ? `, ${usd(c * perMonth)} per month` : ""}`);
  lines.push(`  Scores: ${scores.join(", ") || "none, so its quality is unknown"}`);
  lines.push(`  Context: ${size(m.context)}. Longest answer: ${size(m.maxOutput)}. Supports: ${Object.keys(LABELS).filter((n) => m[n]).map((n) => LABELS[n]).join(", ") || "text only"}. ${m.open ? "Open weights. " : ""}Released ${m.released || "on an unknown date"}`);
  if (m.freeId) lines.push(`  OpenRouter also offers it at no cost, with daily limits, as ${m.freeId}`);
  for (const f of m.flags) lines.push(`  Warning: ${f}`);
  lines.push(`  ${SITE}/models/${m.id}`);
  return lines.join("\n");
}

function tokensOf(a) {
  if ((a.input_tokens === undefined) !== (a.output_tokens === undefined)) throw new UserError("Give both input_tokens and output_tokens, or neither.");
  return a.input_tokens === undefined ? null : { input: a.input_tokens, output: a.output_tokens };
}

function footer(catalog, tokens, ranked) {
  const age = (Date.now() - Date.parse(catalog.updated)) / 86_400_000;
  return [
    ranked && !tokens ? "Ranked for three tokens read per token written. Give token counts for your own mix." : "",
    `Prices are list prices in US dollars. Data collected ${catalog.updated.slice(0, 10) || "on an unknown date"} from ${catalog.sources.join(", ") || "public sources"}. The company's own price can differ, and discounts such as caching are not included.`,
    age > 3 ? `Warning: this list is ${Math.floor(age)} days old, so prices may have changed.` : "",
    "Scores are from Artificial Analysis. They show general strength, so test on your own work before switching.",
  ].filter(Boolean).join("\n");
}

function find(a, catalog) {
  const tokens = tokensOf(a), { hits, left, key, sort } = findModels(catalog.models, a, tokens), shown = hits.slice(0, a.limit ?? 5);
  const why = !left ? "" : ` ${left} more fit but ${sort === "best_score" ? "have no score" : "have no price per token"}.`;
  if (!shown.length) return `No model fits all of that.${why} Loosen a limit and try again.`;
  const order = { cheapest: "cheapest first", best_score: `highest ${scoreName(key)} first`, newest: "newest first" }[sort];
  const parts = [`${hits.length} ${hits.length === 1 ? "model fits" : "models fit"}, ${order}${hits.length > shown.length ? `. Showing ${shown.length}` : ""}.${why}`, ...shown.map((m) => card(m, tokens))];
  // The very cheapest models are often untested, so also name the cheapest one with evidence behind it.
  const tested = sort === "cheapest" && !shown.some((m) => m.scores[key]) && hits.find((m) => m.scores[key]);
  if (tested) parts.push(`None of these has the ${scoreName(key)}. The cheapest that does:\n\n${card(tested, tokens)}`);
  return [...parts, footer(catalog, tokens, sort === "cheapest")].join("\n\n");
}

function cheaper(a, catalog) {
  const tokens = tokensOf(a), now = findModel(catalog.models, a.model), drop = a.max_score_drop ?? 5;
  const { hits, closest, key, wanted, must, unscored } = findCheaper(catalog.models, now, a, tokens), shown = closest ? [closest] : hits.slice(0, a.limit ?? 5);
  const month = a.requests_per_month;
  if (month && !tokens) throw new UserError("A monthly cost also needs input_tokens and output_tokens.");
  const parts = [`In use now:\n${card(now, tokens, month)}`];
  const able = must.length ? ` supporting ${must.map((n) => LABELS[n]).join(", ")}` : "";
  if (!key) parts.push(`${now.name} has no score here, so a match of similar quality cannot be named. ${unscored} cheaper models${able} exist. Use find_models to look through them, and test before switching.`);
  else {
    if (key !== wanted) parts.push(`${now.name} has no ${scoreName(wanted)}, so this compares the ${scoreName(key)} instead.`);
    const near = `within ${drop} points on the ${scoreName(key)}`;
    parts.push(hits.length ? `${hits.length} cheaper ${hits.length === 1 ? "match" : "matches"}${able}, ${near}, cheapest first:` : `No cheaper match${able} is ${near}.${closest ? " The closest is:" : ""}`);
    for (const m of shown) {
      const less = (1 - cost(m, tokens) / cost(now, tokens)) * 100, d = m.scores[key].value - now.scores[key].value;
      parts.push(`${less < 1 ? "Less than 1" : Math.floor(less + 1e-6)}% cheaper, ${d === 0 ? "same score" : `${Number(Math.abs(d).toFixed(1))} ${Math.abs(d) === 1 ? "point" : "points"} ${d > 0 ? "higher" : "lower"}`}\n${card(m, tokens, month)}`);
    }
    if (unscored) parts.push(`${unscored} more cheaper ${unscored === 1 ? "model has" : "models have"} no such score, so ${unscored === 1 ? "it is" : "they are"} not listed.`);
  }
  return [...parts, footer(catalog, tokens, true)].join("\n\n");
}

function compare(a, catalog) {
  const tokens = tokensOf(a);
  if (a.requests_per_month && !tokens) throw new UserError("A monthly cost also needs input_tokens and output_tokens.");
  const found = [], missing = [];
  for (const name of a.models) { try { const m = findModel(catalog.models, name); if (!found.includes(m)) found.push(m); } catch (e) { if (!(e instanceof UserError)) throw e; missing.push(e.message); } }
  if (!found.length) throw new UserError(missing.join("\n"));
  return [...found.map((m) => card(m, tokens, a.requests_per_month)), ...missing, footer(catalog, tokens, false)].join("\n\n");
}

/** Checks the arguments against the tool's own description, and names what to fix so the assistant can try again. */
function checkArgs(tool, args) {
  const bad = (m) => { throw new UserError(m); };
  if (args === null || typeof args !== "object" || Array.isArray(args)) bad("The arguments must be an object.");
  const check = (v, s, name) => {
    if (s.type === "array") { if (!Array.isArray(v)) bad(`${name} must be a list.`); if (v.length < (s.minItems ?? 0) || v.length > (s.maxItems ?? 50)) bad(`${name} must have ${s.minItems ?? 0} to ${s.maxItems ?? 50} items.`); v.forEach((x) => check(x, s.items, `Each item in ${name}`)); return; }
    if (s.type === "integer" ? !Number.isInteger(v) : typeof v !== s.type || Number.isNaN(v)) bad(`${name} must be ${s.type === "integer" ? "a whole number" : s.type === "boolean" ? "true or false" : `a ${s.type}`}.`);
    if (s.enum && !s.enum.includes(v)) bad(`${name} must be one of: ${s.enum.join(", ")}.`);
    if (v < s.minimum || v > s.maximum) bad(`${name} must be ${s.maximum === undefined ? `${s.minimum} or more` : `from ${s.minimum} to ${s.maximum}`}.`);
    if (s.type === "string" && v.length > 200) bad(`${name} is too long.`);
  };
  const known = Object.keys(tool.properties), given = {};
  for (const [k, v] of Object.entries(args)) {
    if (!known.includes(k)) bad(`There is no "${clean(k).slice(0, 50)}" option. Choose from: ${known.join(", ")}.`);
    if (v === null) continue; // some assistants send null for "not given"
    check(v, tool.properties[k], k); given[k] = v;
  }
  for (const k of tool.required ?? []) if (given[k] === undefined) bad(`${k} is missing.`);
  return given;
}

/** Downloads the list when first needed, keeps it for 15 minutes, and falls back to the last copy if the site cannot be reached. */
function keeper(download, now) {
  let last = null, at = 0, busy = null;
  return async () => {
    if (last && now() - at < 900_000) return last;
    busy ??= download().then((c) => { last = c; at = now(); return c; }).finally(() => { busy = null; });
    try { return await busy; } catch (e) { if (last) return last; throw e; }
  };
}

/** Answers one message. Returns null when the protocol expects no reply. */
export function createServer({ version, download, now = Date.now }) {
  const serverInfo = { name: "modelmath-helper", title: "ModelMath model helper", version }, catalog = keeper(download, now);
  const list = TOOLS.map(({ name, title, description, properties, required }) => ({
    name, title, description, inputSchema: { type: "object", properties, ...(required ? { required } : {}), additionalProperties: false }, annotations: { title, readOnlyHint: true, openWorldHint: true },
  }));
  return async function handle(msg) {
    const isObject = msg && typeof msg === "object" && !Array.isArray(msg), hasId = isObject && (typeof msg.id === "string" || typeof msg.id === "number");
    const fail = (code, message, data) => ({ jsonrpc: "2.0", id: hasId ? msg.id : null, error: { code, message, ...(data ? { data } : {}) } });
    if (!isObject || msg.jsonrpc !== "2.0" || (msg.id !== undefined && !hasId)) return fail(-32600, "Invalid request");
    if (typeof msg.method !== "string") return "result" in msg || "error" in msg ? null : fail(-32600, "Invalid request");
    if (!hasId) return null;
    const asked = msg.params?._meta?.[META + "protocolVersion"], modern = asked !== undefined;
    if (modern && !MODERN.includes(asked)) return fail(-32022, "Unsupported protocol version", { supported: MODERN, requested: String(asked) });
    const ok = (result, cache) => ({ jsonrpc: "2.0", id: msg.id, result: modern ? { resultType: "complete", ...result, ...(cache ? { ttlMs: 3_600_000, cacheScope: "public" } : {}), _meta: { [META + "serverInfo"]: serverInfo } } : result });
    switch (msg.method) {
      case "initialize": return ok({ protocolVersion: LEGACY.includes(msg.params?.protocolVersion) ? msg.params.protocolVersion : LEGACY[0], capabilities: CAPABILITIES, serverInfo, instructions: INSTRUCTIONS });
      case "server/discover": return modern ? ok({ supportedVersions: MODERN, capabilities: CAPABILITIES, instructions: INSTRUCTIONS }, true) : fail(-32602, "The protocol version is missing");
      case "ping": return ok({});
      case "tools/list": return ok({ tools: list }, true);
      case "tools/call": {
        const tool = TOOLS.find((t) => t.name === msg.params?.name);
        if (!tool) return fail(-32602, "There is no such tool");
        try {
          const args = checkArgs(tool, msg.params.arguments ?? {});
          return ok({ content: [{ type: "text", text: tool.run(args, await catalog()) }] });
        } catch (e) {
          if (!(e instanceof UserError)) process.stderr.write(`modelmath: ${clean(e.stack)}\n`);
          return ok({ content: [{ type: "text", text: e instanceof UserError ? e.message : "Something went wrong in the model helper. Please report it: https://github.com/modelmathai/tools/issues" }], isError: true });
        }
      }
      default: return fail(-32601, "Method not found");
    }
  };
}

/** Runs until the assistant closes the connection. Only protocol messages may go to `output`. */
export async function serve({ input = process.stdin, output = process.stdout, ...options }) {
  const handle = createServer(options), running = new Map();
  const send = (m) => output.write(JSON.stringify(m) + "\n");
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); continue; }
    if (msg?.method === "notifications/cancelled") { const r = running.get(msg.params?.requestId); if (r) r.cancelled = true; continue; }
    const r = { cancelled: false };
    if (msg?.id !== undefined) running.set(msg.id, r);
    r.done = handle(msg).then((reply) => { if (running.get(msg?.id) === r) running.delete(msg.id); if (reply && !r.cancelled) send(reply); });
  }
  await Promise.all([...running.values()].map((r) => r.done));
}

export const SETUP = `The model helper lets your AI assistant look up current models, prices and scores.
Your assistant starts it, so there is nothing to run here. Add it once:

Claude Code
  claude mcp add --scope user modelmath-helper -- modelmath mcp

VS Code
  code --add-mcp '{"name":"modelmath-helper","type":"stdio","command":"modelmath","args":["mcp"]}'

Cursor: add this to the file .cursor/mcp.json in your home folder
  {"mcpServers":{"modelmath-helper":{"type":"stdio","command":"modelmath","args":["mcp"]}}}

Then ask: "What is the cheapest model that is good at coding?"
More help: https://github.com/modelmathai/tools/blob/main/docs/HELPER.md`;
