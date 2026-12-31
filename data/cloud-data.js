// Where to run an open model when your own computer can't, and what it costs. Shown on "Can I run it?".
// Prices were read on each provider's own pages, in US dollars before tax. When you re-check a provider, update its facts AND its `checked` date.
// The no-cost services keep their facts in free-data.js, so the site and the command-line tool say the same thing.
import { byId, SERVICES } from "./free-data.js";
import { fitOn, JOBS, smallestMachine } from "./open-math.js";

/**
 * Rented computers with a graphics card. `gpus` lists what one machine can hold, with its full price for an hour:
 * `gb` is the memory on one card, `counts` maps the number of cards to that price.
 */
const each = (hour, max) => Object.fromEntries([1, 2, 4, 8].filter((n) => n <= max).map((n) => [n, hour * n]));
/** Modal bills processor and memory apart from the card. This is 2 cores and 16 GB, enough to serve one model. */
const MODAL_HOST = (2 * 0.0000131 + 16 * 0.00000222) * 3600;
const modal = (second, max = 8) => Object.fromEntries(Object.entries(each(second * 3600, max)).map(([n, h]) => [n, h + MODAL_HOST]));
/** Google Cloud Run bills the card, 4 or 20 processors, and 16 or 80 GB of memory together. */
const cloudRun = (gpu, cpus, gb) => (gpu + cpus * 0.000018 + gb * 0.000002) * 3600;

export const RENTALS = [
  {
    id: "runpod", name: "Runpod", checked: "2026-12-31", idle: "Billed by the second until you stop it. You start and stop it yourself.",
    data: "Goes to a machine you rent from Runpod. Runpod says it does not inspect it. Other customers may share the hardware.",
    start: "Prepaid. You need credit for at least one hour.",
    gpus: [
      { name: "RTX A5000", gb: 24, counts: each(0.27, 8) }, { name: "A40", gb: 48, counts: each(0.59, 8) },
      { name: "A100", gb: 80, counts: each(2.09, 8) }, { name: "RTX Pro 6000", gb: 96, counts: each(2.69, 8) },
      { name: "H200", gb: 141, counts: each(5.29, 8) }, { name: "B300", gb: 288, counts: each(9.29, 8) },
    ],
    url: "https://www.runpod.io/pricing",
    sources: [["Prices", "https://www.runpod.io/pricing"], ["Billing", "https://docs.runpod.io/pods/pricing"], ["Privacy", "https://www.runpod.io/articles/guides/keep-data-secure-cloud-gpus"]],
  },
  {
    id: "modal", name: "Modal", checked: "2026-12-30", credit: 30, idle: "Billed by the second. Turns itself off when nobody is using it. You set it up with a short Python file.",
    data: "Goes to a machine you rent from Modal. Modal says it does not store what you send to a model you serve there.",
    start: "Includes $30 of credit a month. Using a graphics card needs a payment method on file.",
    gpus: [
      { name: "T4", gb: 16, counts: modal(0.00015) }, { name: "L4", gb: 24, counts: modal(0.000206) }, { name: "L40S", gb: 48, counts: modal(0.000553) },
      { name: "A100", gb: 80, counts: modal(0.000747) }, { name: "RTX PRO 6000", gb: 96, counts: modal(0.000942, 1) },
      { name: "H200", gb: 141, counts: modal(0.001386) }, { name: "B300", gb: 288, counts: modal(0.002497) },
    ],
    url: "https://modal.com/pricing",
    sources: [["Prices", "https://modal.com/pricing"], ["Graphics cards", "https://modal.com/docs/guide/gpu"], ["Privacy", "https://modal.com/docs/guide/security"]],
  },
  {
    id: "gcp", name: "Google Cloud", checked: "2026-12-31", idle: "Bills until you stop it.",
    data: "Goes to a machine you rent in your own Google Cloud account.",
    start: "Needs a billing account. The $300 free trial does not let you add graphics cards.",
    gpus: [
      { name: "L4 virtual machine", gb: 24, counts: { 1: 0.7068, 2: 2.0008, 4: 4.0017, 8: 8.0033 } },
      { name: "RTX PRO 6000 on Cloud Run", gb: 96, idle: "Billed by the second. Turns itself off when nobody is using it.", counts: { 1: cloudRun(0.00036522, 20, 80) } },
      { name: "RTX PRO 6000 virtual machine", gb: 96, counts: { 2: 8.9999, 4: 17.9997, 8: 35.9994 } },
      { name: "H200 virtual machine", gb: 141, counts: { 8: 84.8069 } },
    ],
    url: "https://docs.cloud.google.com/run/docs/configuring/services/gpu",
    sources: [["Machine prices", "https://cloud.google.com/products/compute/pricing/accelerator-optimized"], ["Cloud Run prices", "https://cloud.google.com/run/pricing"], ["Free trial rules", "https://docs.cloud.google.com/free/docs/free-cloud-features"]],
  },
  {
    id: "azure", name: "Microsoft Azure", checked: "2026-12-23", idle: "Bills until you stop and deallocate it.",
    data: "Goes to a machine you rent in your own Azure account.",
    start: "You may have to ask for permission (quota) first. We found no promise that the free account's credit covers graphics cards.",
    gpus: [{ name: "T4 virtual machine", gb: 16, counts: { 1: 0.526 } }, { name: "A100 virtual machine", gb: 80, counts: { 1: 3.673, 4: 14.692 } }],
    url: "https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/gpu-accelerated/nc-family",
    sources: [["Prices (Microsoft's price list)", "https://prices.azure.com/api/retail/prices?$filter=armRegionName%20eq%20%27eastus%27%20and%20armSkuName%20eq%20%27Standard_NC24ads_A100_v4%27"], ["Machine sizes", "https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/gpu-accelerated/nc-family"], ["Quota", "https://learn.microsoft.com/en-us/azure/container-apps/gpu-serverless-overview"]],
  },
];

/** Providers people ask about that can't run a model. Say so, instead of leaving them out. */
export const UNSUITABLE = [
  { id: "railway", name: "Railway", checked: "2026-12-31", why: "Railway has no graphics cards, and its own guide says not to run even small models there. It suits the app around the model: host your app on Railway (from $5 a month) and have it call a pay-per-use service.",
    sources: [["Railway's guide", "https://railway.com/guides/ai-api-hosted-inference"], ["Prices", "https://docs.railway.com/pricing/plans"]] },
];

/** Notebooks with a graphics card at no cost. For trying a model by hand, not for an app or a team. */
export const NOTEBOOKS = [
  { id: "kaggle", name: "Kaggle notebook", checked: "2026-12-30", gb: 32, limit: "About 30 hours a week, 12 hours at a time, on two 16 GB cards. These limits are reported by others, because Kaggle's own page did not load for us.",
    data: "Goes to Google, which owns Kaggle", start: "Free account and a phone check.", url: "https://www.kaggle.com/docs/notebooks",
    sources: [["Kaggle", "https://www.kaggle.com/docs/notebooks"], ["Reported limits", "https://fastero.com/blog/kaggle-gpu"]] },
  { id: "colab", name: "Google Colab", checked: "2026-12-31", gb: 15, limit: "Up to 12 hours at a time. Google does not promise which card you get, or that one is free. The free version is not for serving a chat page.",
    data: "Goes to Google", start: "Google account.", url: "https://colab.research.google.com",
    sources: [["Google's FAQ", "https://research.google.com/colaboratory/faq.html"]] },
];

/**
 * Which no-cost services offer which model, by our model id, and how many chat messages a day they allow (null: not published).
 * OpenRouter is not here: its free models are marked `free` in the model list.
 */
export const FREE_HOSTED = {
  "openai/gpt-oss-120b": [{ service: "groq", perDay: 100 }],
  "google/gemma-4-26b-a4b-it": [{ service: "cloudflare", perDay: 360 }],
  "nvidia/nemotron-3-ultra-550b-a55b": [{ service: "nvidia", perDay: null, testOnly: true }],
  "nvidia/nemotron-3.5-lightning": [{ service: "nvidia", perDay: null, testOnly: true }],
};
const OPENROUTER_FREE_PER_DAY = 50;

/** Keeping the model file on rented storage between uses, in dollars per GB a month. Close to what Runpod charges. */
export const STORAGE_PER_GB = 0.1;
export const DAYS = 22;
/** Starting points for "how much will you use it". People can change every number. */
export const USAGE = [
  { id: "light", label: "A little", messages: 20, hours: 1 },
  { id: "steady", label: "Most of the day", messages: 100, hours: 4 },
  { id: "heavy", label: "A small team", messages: 500, hours: 8 },
];

/** The cheapest machine at one provider with enough memory, or null. A card gives a model about 95% of its memory. */
export function cheapestRental(p, needGB) {
  let best = null;
  for (const g of p.gpus) for (const [n, hour] of Object.entries(g.counts)) {
    if (needGB <= g.gb * Number(n) * 0.95 && (!best || hour < best.hour)) best = { gpu: g.name, gb: g.gb, count: Number(n), hour, idle: g.idle ?? p.idle };
  }
  return best;
}

/**
 * Every realistic way to run one model, with a monthly cost for the same amount of use.
 * `m` is a row from /api/open-models. Pay-per-use is billed by the message. Renting is billed for the hours the machine is on.
 * Returns { own, use, ways, tryouts, no, best }: `ways` can carry the whole workload, cheapest first (see `rank`); `tryouts` cost nothing but can't.
 */
export function waysToRun(m, { kind, gb, job = "chat", messages = 20, hours = 1, days = DAYS } = {}) {
  const J = JOBS[job] ?? JOBS.chat;
  const need = m.needGB == null ? null : { gb: m.needGB };
  const use = { messages: messages * days, hours: hours * days, days };
  const own = { fit: fitOn(need, kind, gb), smallest: smallestMachine(need) };
  const ways = [], tryouts = [], no = [];

  if (own.fit === "fits" || own.fit === "tight") ways.push({ type: "own", id: "own", cost: 0 });

  const free = [...(m.free ? [{ service: "openrouter", perDay: OPENROUTER_FREE_PER_DAY }] : []), ...(FREE_HOSTED[m.id] ?? [])];
  for (const f of free) {
    // Daily limits are counted in short chats. Coding and long documents send far more text, so they don't count as covered.
    const covers = job === "chat" && !f.testOnly && f.perDay != null && messages <= f.perDay;
    (covers ? ways : tryouts).push({ type: "free", id: f.service, cost: 0, perDay: f.perDay, service: byId(SERVICES, f.service) });
  }
  if (need) for (const n of NOTEBOOKS) if (need.gb <= n.gb * 0.95) tryouts.push({ type: "notebook", id: n.id, cost: 0, notebook: n });

  const perMessage = m.priceIn == null || m.priceOut == null ? null : (J.tin * m.priceIn + J.tout * m.priceOut) / 1e6;
  if (perMessage > 0) ways.push({ type: "api", id: "api", cost: perMessage * use.messages, perMessage });

  if (need) for (const p of RENTALS) {
    const r = cheapestRental(p, need.gb);
    if (!r) { no.push({ id: p.id, name: p.name, why: `We found no single machine there with ${need.gb.toLocaleString("en-US")} GB of graphics card memory.`, sources: p.sources }); continue; }
    const storage = need.gb * STORAGE_PER_GB;
    const full = r.hour * use.hours + storage;
    ways.push({ type: "rent", id: p.id, cost: Math.max(0, full - (p.credit ?? 0)), full, storage, provider: p, ...r });
  }
  // Under a dollar a month counts as the same cost. Then the option that keeps text on the person's computer comes first,
  // and one with no machine to look after comes before one that a monthly credit happens to pay for.
  const order = { own: 0, free: 1, api: 2, rent: 3 };
  const rank = (w) => (w.cost < 1 ? 0 : w.cost);
  ways.sort((a, b) => rank(a) - rank(b) || order[a.type] - order[b.type] || a.cost - b.cost || (a.full ?? 0) - (b.full ?? 0));
  no.push(...UNSUITABLE);

  const rent = ways.filter((w) => w.type === "rent").sort((a, b) => a.full - b.full)[0];
  return { own, use, perMessage, ways, tryouts, no, best: ways[0] ?? null, evenAt: rent && perMessage ? Math.ceil(rent.full / perMessage / days) : null };
}
