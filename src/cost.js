// `modelmath cost` and `modelmath compare`: what a model costs through an API or on a machine you run, and what it can do.
// Model prices, scores and sizes come from the ModelMath site. The way costs are worked out is the site's own code, in data/.
import { DAYS, STORAGE_PER_GB, waysToRun } from "../data/cloud-data.js";
import { daysOld, STALE_DAYS } from "../data/free-data.js";
import { JOBS, licenseName, MACHINES, ollamaName } from "../data/open-math.js";
import { siteHas, siteJson, SITE } from "./api.js";
import { clean, UserError } from "./util.js";

export const money = (n) => (n == null ? "unknown" : n === 0 ? "$0" : n < 0.01 ? "under $0.01" : n < 100 ? `$${n.toFixed(2)}` : `$${Math.round(n).toLocaleString("en-US")}`);
const count = (n) => Math.round(n).toLocaleString("en-US");
const price = (n) => (n == null ? "unknown" : `$${n.toFixed(4).replace(/0{1,2}$/, "")}`); // at least cents: $0.30, $0.077
const round = (n, d = 2) => (n == null ? null : +n.toFixed(d));

/** "5M", "500k", "1.5B" or a plain number. */
export function amount(text, name) {
  const m = /^(\d+(?:\.\d+)?|\.\d+)([kmb]?)$/i.exec(String(text).replace(/[,_]/g, "").trim());
  if (!m) throw new UserError(`${name} needs a number, such as 500k, 5M or 1200000.`);
  return Number(m[1]) * { "": 1, k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()];
}
function number(text, name, { min = 0, max = Infinity } = {}) {
  const n = amount(text, name);
  if (n < min || n > max) throw new UserError(`${name} must be ${max === Infinity ? `at least ${min}` : `from ${min} to ${count(max)}`}.`);
  return n;
}

const plain = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9/]+/g, "-").replace(/^-|-$/g, "");
/** Finds one model by its id, its name or a part of either. Never guesses between two. */
export function findModel(models, text) {
  const q = plain(text);
  if (!q) throw new UserError("Name a model, such as: modelmath cost glm-5.3");
  const names = (m) => [m.id, m.id.split("/").at(-1), m.name, ...Object.values(m.aliases ?? {})].map(plain);
  const exact = models.filter((m) => names(m).includes(q));
  const hits = exact.length ? exact : models.filter((m) => names(m).some((n) => n.includes(q)));
  if (hits.length === 1) return hits[0];
  if (!hits.length) throw new UserError(`There is no model called "${clean(text)}" in the list. See the names at ${SITE}`);
  const more = hits.length > 8 ? `\n  and ${hits.length - 8} more` : "";
  throw new UserError(`"${clean(text)}" fits ${hits.length} models. Use one of these names:\n${hits.slice(0, 8).map((m) => `  ${clean(m.id)}`).join("\n")}${more}`);
}

/** Reads the options that say how much the model is used. */
export function usage(o) {
  if ((o.in == null) !== (o.out == null)) throw new UserError("Use --in and --out together: the tokens you send and the tokens the model writes in a month.");
  if (o.in != null && (o.messages != null || o.job != null)) throw new UserError("Use either --in and --out, or --job and --messages, not both.");
  if (o.job != null && !Object.hasOwn(JOBS, o.job)) throw new UserError(`--job can be ${Object.keys(JOBS).join(", ")}.`);
  const pcs = ["mac", "gpu"].filter((k) => o[k] != null);
  if (pcs.length > 1) throw new UserError("Use either --mac or --gpu, not both.");
  if (o.hours != null && amount(o.hours, "--hours") > 24) throw new UserError("--hours is hours a day, up to 24. Add --days for the days a month, such as: --hours 10 --days 20");
  const u = {
    job: o.job ?? "chat", messages: o.messages == null ? 20 : number(o.messages, "--messages", { min: 1 }),
    hours: o.hours == null ? 1 : number(o.hours, "--hours", { min: 0.1, max: 24 }), days: o.days == null ? DAYS : number(o.days, "--days", { min: 1, max: 31 }),
    tokens: o.in == null ? null : { in: amount(o.in, "--in"), out: amount(o.out, "--out") },
    machine: pcs[0] ? { kind: pcs[0], gb: number(o[pcs[0]], `--${pcs[0]}`, { min: 1 }) } : null,
    gpuPrice: o["gpu-price"] == null ? null : amount(o["gpu-price"], "--gpu-price"),
  };
  const J = JOBS[u.job];
  u.month = u.tokens ?? { in: J.tin * u.messages * u.days, out: J.tout * u.messages * u.days };
  return u;
}

const benchmark = (m, key) => { const b = m.benchmarks?.[key]; return b?.value == null ? null : { value: b.value, source: b.source, url: b.url, date: b.date }; };

/** Every fact and cost for one model. `m` is from the site's catalog and `row` from its open models (undefined for a closed model). */
export function estimate(m, row, use, show = { api: true, self: true }) {
  const pc = use.machine ?? { kind: "gpu", gb: 0 };
  const r = waysToRun({ ...row, id: m.id, priceIn: m.priceIn, priceOut: m.priceOut, needGB: row?.needGB ?? null, free: row?.free ?? false }, { ...pc, job: use.job, messages: use.messages, hours: use.hours, days: use.days });
  const known = m.priceIn != null && m.priceOut != null;
  const api = known ? (use.month.in * m.priceIn + use.month.out * m.priceOut) / 1e6 : null;
  const hours = use.hours * use.days, need = row?.needGB ?? null;
  const own = use.machine && need != null ? r.own.fit : null;
  const machines = [];
  if (row && own && own !== "no") machines.push({ type: "own", name: `Your ${MACHINES[pc.kind].label}, ${pc.gb} GB`, fit: own, monthly_usd: 0 });
  if (row && use.gpuPrice != null) machines.push({ type: "your_price", name: "Your own price", price_per_hour_usd: use.gpuPrice, hours_a_month: hours, monthly_usd: round(use.gpuPrice * hours) });
  else for (const w of r.ways) if (w.type === "rent") {
    machines.push({
      type: "rent", name: w.provider.name, machine: `${w.count > 1 ? `${w.count} x ` : ""}${w.gpu}`, memory_gb: w.gb * w.count, price_per_hour_usd: round(w.hour, 4), hours_a_month: hours,
      storage_usd: round(w.storage), monthly_credit_usd: w.provider.credit ?? 0, monthly_usd: round(w.cost), billing: w.idle, checked: w.provider.checked, sources: w.provider.sources.map(([, u]) => u),
    });
  }
  // With --in and --out we don't know how many messages that is, so a daily message limit can't be checked.
  const free = r.ways.filter((w) => w.type === "free" && !use.tokens).map((w) => ({ name: w.service.name, messages_a_day: w.perDay, monthly_usd: 0, your_text: w.service.data, checked: w.service.checked }));
  const tryouts = [...r.tryouts, ...(use.tokens ? r.ways.filter((w) => w.type === "free") : [])].map((t) => t.service?.name ?? t.notebook.name);
  const all = [
    ...(show.self ? machines.map((x) => ({ rank: x.type === "own" ? 0 : 3, way: x.type, name: x.name, monthly_usd: x.monthly_usd })) : []),
    ...(show.api ? free.map((x) => ({ rank: 1, way: "no_cost_service", name: x.name, monthly_usd: 0 })) : []),
    ...(show.api && api != null ? [{ rank: 2, way: "api", name: "Pay per use", monthly_usd: round(api, 4) }] : []),
  ];
  // The site's rule: under a dollar counts as the same cost, and then the simpler way comes first.
  const level = (x) => (x.monthly_usd < 1 ? 0 : x.monthly_usd);
  const best = all.sort((a, b) => level(a) - level(b) || a.rank - b.rank || a.monthly_usd - b.monthly_usd)[0];
  const ollama = row ? ollamaName(row) : null;
  return {
    id: m.id, name: m.name, maker: m.provider, released: m.released ?? null,
    capabilities: { context_tokens: m.context ?? null, max_output_tokens: m.maxOutput ?? null, images: !!m.vision, tools: !!m.tools, reasoning: !!m.reasoning, good_for: (m.goodFor ?? []).map((g) => g.tag) },
    scores: { intelligence: benchmark(m, "aa_intelligence"), coding: benchmark(m, "aa_coding") },
    open_model: !!row, license: row?.license ? { id: row.license, name: licenseName(row.license) } : null,
    price_per_million_tokens_usd: { input: m.priceIn ?? null, output: m.priceOut ?? null },
    ...(show.api ? { api: { via: "OpenRouter", monthly_usd: round(api, 4), no_cost_services: free } } : {}),
    ...(show.self ? { self_host: row ? {
      memory_needed_gb: need, memory_is_estimate: row.needBasis === "estimate", smallest_mac_gb: row.smallest?.mac ?? null, smallest_graphics_card_gb: row.smallest?.gpu ?? null,
      your_computer: use.machine ? { ...use.machine, fit: own ?? "unknown" } : null,
      tokens_per_second_needed: round(use.month.out / (hours * 3600), 1), options: machines,
    } : null } : {}),
    cheapest: best ? { way: best.way, name: best.name, monthly_usd: best.monthly_usd } : null,
    try_at_no_cost: tryouts,
    commands: {
      api: `curl https://openrouter.ai/api/v1/chat/completions -H "Authorization: Bearer $OPENROUTER_API_KEY" -H "Content-Type: application/json" -d '${JSON.stringify({ model: m.id, messages: [{ role: "user", content: "Hello" }] })}'`,
      own_computer: ollama ? `ollama run ${ollama}` : null,
    },
    page: row ? `${SITE}/models/${m.id}` : null,
  };
}

function assumptions(use, show, results) {
  const J = JOBS[use.job];
  const selfHost = show.self && results.some((r) => r.self_host);
  const dates = results.flatMap((r) => r.self_host?.options ?? []).map((x) => x.checked).filter(Boolean).sort();
  return [
    use.tokens ? `${count(use.month.in)} tokens in and ${count(use.month.out)} out a month.`
      : `${count(use.messages)} ${use.job === "chat" ? "messages" : "tasks"} a day, ${use.days} days a month. Each is ${count(J.tin)} tokens in and ${count(J.tout)} out (${J.label.toLowerCase()}).`,
    ...(show.api ? ["API costs use list prices on OpenRouter, without caching or batch discounts, tax or credit fees."] : []),
    ...(selfHost ? [
      `Self-hosting is an estimate. The machine is on ${use.hours} ${use.hours === 1 ? "hour" : "hours"} a day, ${use.days} days a month, busy or not. The model is a 4-bit version, which can score a little lower.`,
      "One machine may not write fast enough for this much use. Speed is not checked here.",
      use.gpuPrice != null ? `Your price of ${price(use.gpuPrice)} an hour is for the whole machine. We did not check that the model fits on it.`
        : `Rental prices are US on-demand prices before tax, plus $${STORAGE_PER_GB.toFixed(2)} per GB a month to keep the model file.${dates.length ? ` Checked ${dates[0]}${dates[0] === dates.at(-1) ? "" : ` to ${dates.at(-1)}`}.` : ""}${dates.length && daysOld(dates[0]) > STALE_DAYS ? " Some are old, so they may have changed." : ""}`,
      ...(use.machine ? ["Your own computer counts as $0. Electricity is not included."] : []),
    ] : []),
  ];
}

const FIT = { fits: "fits", tight: "just fits, so close other apps first", no: "does not fit", unknown: "size unknown" };
const score = (s) => (s ? String(s.value) : "no score");
const yesNo = (b) => (b ? "yes" : "no");
const cell = (s) => clean(s).replace(/\s+/g, " ");

const facts = (r) => [
  ["Input, 1M tokens", price(r.price_per_million_tokens_usd.input)], ["Output, 1M tokens", price(r.price_per_million_tokens_usd.output)],
  ["Intelligence score", score(r.scores.intelligence)], ["Coding score", score(r.scores.coding)],
  ["Context", r.capabilities.context_tokens ? `${count(r.capabilities.context_tokens)} tokens` : "unknown"],
  ["Images / tools", `${yesNo(r.capabilities.images)} / ${yesNo(r.capabilities.tools)}`],
  ["License", r.open_model ? r.license?.name ?? "unknown" : "closed model"],
];
const memory = (s) => (s.memory_needed_gb == null ? "size unknown" : `${s.memory_is_estimate ? "about " : ""}${count(s.memory_needed_gb)} GB`);
const machineLine = (x) => (x.type === "own" ? `${money(0)}  ${x.name}: ${FIT[x.fit]}` : x.type === "your_price" ? `${money(x.monthly_usd)}  at ${price(x.price_per_hour_usd)} an hour`
  : `${money(x.monthly_usd)}  ${x.name}: ${x.machine}, ${count(x.memory_gb)} GB, ${money(x.price_per_hour_usd)} an hour${x.monthly_credit_usd ? `, after its $${x.monthly_credit_usd} credit` : ""}`);
const row = (k, v) => `  ${k.padEnd(20)}${v}`;

function one(r, use) {
  const L = [cell(`${r.name} (${r.id})`), "", "Cost a month"];
  if (r.api) {
    L.push(row("Pay per use", `${money(r.api.monthly_usd)}  through ${r.api.via}`));
    for (const f of r.api.no_cost_services) L.push(row("No-cost service", `$0  ${f.name}, up to about ${f.messages_a_day} short messages a day`));
  }
  const s = r.self_host;
  if (s) {
    s.options.forEach((x, i) => L.push(row(i ? "" : "Self-hosted", machineLine(x))));
    if (!s.options.length) L.push(row("Self-hosted", s.memory_needed_gb == null ? "unknown, because its size is not known" : "no single machine we list is large enough"));
  } else if (s === null) L.push(row("Self-hosted", "not possible, because this is a closed model"));
  if (r.cheapest) L.push("", `Cheapest here: ${r.cheapest.name}, ${money(r.cheapest.monthly_usd)} a month`);
  L.push("", "About the model", ...facts(r).map(([k, v]) => row(k, cell(v))));
  if (s) {
    L.push(row("Memory needed", memory(s)));
    if (use.machine) L.push(row("Your computer", FIT[s.your_computer.fit]));
    L.push(row("Speed needed", `${s.tokens_per_second_needed} tokens a second on average, to do this work in ${use.hours * use.days} hours`));
  }
  if (r.try_at_no_cost.length) L.push(row("Try at no cost", r.try_at_no_cost.join(", ")));
  if (s && r.commands.own_computer) L.push("", "Run it on your computer", `  ${clean(r.commands.own_computer)}`);
  if (r.api) L.push("", "Call it", `  ${clean(r.commands.api)}`);
  return L;
}

function side(rs, use) {
  const cheapestSelf = (r) => [...(r.self_host?.options ?? [])].sort((a, b) => a.monthly_usd - b.monthly_usd)[0];
  const lines = [["", ...rs.map((r) => cell(r.name))]];
  if (rs[0].api) lines.push(["Pay per use, a month", ...rs.map((r) => money(r.api.monthly_usd))]);
  if ("self_host" in rs[0]) {
    lines.push(["Self-hosted, a month", ...rs.map((r) => { const c = cheapestSelf(r); return !r.self_host ? "closed model" : c ? `${money(c.monthly_usd)} ${c.type === "rent" ? c.name : c.type === "own" ? "your computer" : "your price"}` : "unknown"; })]);
    lines.push(["Memory needed", ...rs.map((r) => (r.self_host ? memory(r.self_host) : "closed model"))]);
    if (use.machine) lines.push(["Your computer", ...rs.map((r) => (r.self_host ? { ...FIT, tight: "just fits" }[r.self_host.your_computer.fit] : "closed model"))]);
  }
  rs.map(facts)[0].forEach(([k], i) => lines.push([k, ...rs.map((r) => cell(facts(r)[i][1]))]));
  const w = lines[0].map((_, c) => Math.max(...lines.map((l) => l[c].length)) + 3);
  return lines.map((l) => l.map((v, c) => v.padEnd(w[c])).join("").trimEnd());
}

/** How the cheapest and dearest compare on the bill people would pay per use. Null when there is nothing fair to say. */
export function difference(rs) {
  const by = rs.filter((r) => r.api?.monthly_usd > 0).sort((a, b) => a.api.monthly_usd - b.api.monthly_usd);
  if (by.length < 2) return null;
  const [a, b] = [by[0], by.at(-1)];
  return { cheaper: a.id, dearer: b.id, saved_usd_a_month: round(b.api.monthly_usd - a.api.monthly_usd, 4), times: round(b.api.monthly_usd / a.api.monthly_usd, 1) };
}

/** The page on the site with the same models. Older versions of the site lack two of these pages. */
async function webPage(rs, use) {
  if (rs.length > 1) {
    if (!(await siteHas("/compare-link.js"))) throw new UserError(`${SITE} cannot open a comparison from a link yet. Leave out --web to see it here.`);
    return `${SITE}/?compare=${rs.map((r) => encodeURIComponent(r.id)).join(",")}`;
  }
  const [r] = rs;
  if (!r.open_model) throw new UserError(`Closed models have no page of their own on ${SITE}. Leave out --web to see the costs here.`);
  if (use.tokens || use.gpuPrice != null || use.job === "extract" || !(await siteHas("/cloud-data.js"))) return r.page;
  return `${SITE}/can-i-run?${new URLSearchParams({ ...(use.machine ? { pc: use.machine.kind, gb: use.machine.gb } : {}), model: r.id, job: use.job, messages: use.messages, hours: use.hours, days: use.days })}`;
}

export async function cost(names, o, { compare = false } = {}) {
  if (!names.length) throw new UserError(compare ? "Name the models, such as: modelmath compare glm-5.3 kimi-k3.1-pro" : "Name a model, such as: modelmath cost glm-5.3");
  if (compare ? names.length < 2 || names.length > 4 : names.length > 1) throw new UserError(compare ? "Name 2 to 4 models, such as: modelmath compare glm-5.3 kimi-k3.1-pro" : `For more than one model, use: modelmath compare ${names.map(clean).join(" ")}`);
  const use = usage(o);
  const show = { api: o.api || !o["self-host"], self: o["self-host"] || !o.api };
  if (o["gpu-price"] != null && !show.self) throw new UserError("--gpu-price is for self-hosting, so it does not work with --api alone.");
  const [catalog, open] = await Promise.all([siteJson("/api/catalog"), siteJson("/api/open-models")]);
  if (!Array.isArray(catalog?.models) || !Array.isArray(open?.models)) throw new UserError(`${SITE} sent a model list that could not be read. Try again later.`);
  const rows = new Map(open.models.map((m) => [m.id, m]));
  const found = names.map((n) => findModel(catalog.models, n));
  if (new Set(found).size < found.length) throw new UserError("Those names are the same model. Name two different ones.");
  if (!show.api && !found.some((m) => rows.has(m.id))) throw new UserError(`${found.map((m) => clean(m.name)).join(" and ")} cannot be self-hosted, because only open models can.`);
  const results = found.map((m) => estimate(m, rows.get(m.id), use, show));
  const page = o.web ? await webPage(results, use) : null;
  const said = assumptions(use, show, results);
  if (o.json) {
    return { page, text: JSON.stringify({
      format: compare ? "modelmath-compare" : "modelmath-cost", version: 1, prices_updated: catalog.generatedAt, currency: "USD",
      use: { ...(use.tokens ? {} : { job: use.job, messages_a_day: use.messages }), tokens_in_a_month: use.month.in, tokens_out_a_month: use.month.out, machine_hours_a_day: use.hours, days_a_month: use.days },
      ...(compare ? { models: results, difference: difference(results) } : { model: results[0] }),
      assumptions: said, sources: [`${SITE}/api/catalog`, `${SITE}/api/open-models`],
    }, null, 2) };
  }
  const L = compare ? side(results, use) : one(results[0], use);
  const d = compare && difference(results);
  if (d) {
    const name = (id) => cell(results.find((r) => r.id === id).name);
    L.push("", `Paying per use, ${name(d.cheaper)} costs ${money(d.saved_usd_a_month)} a month less than ${name(d.dearer)}${d.times >= 1.1 ? `, which costs ${d.times} times as much` : ""}.`);
  }
  L.push("", "What this assumes", ...said.map((s) => `  ${s}`), "", `Prices updated ${String(catalog.generatedAt).slice(0, 10)}. Scores: Artificial Analysis. Change the numbers: modelmath help cost`);
  return { page, text: L.join("\n") };
}
