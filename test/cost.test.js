import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { STORAGE_PER_GB, waysToRun } from "../data/cloud-data.js";
import { amount, difference, estimate, findModel, usage } from "../src/cost.js";
import { checkPlan, EXAMPLE, readPlan, replaced } from "../src/plan.js";

const BIN = fileURLToPath(new URL("../bin/modelmath.js", import.meta.url));
const score = (value) => ({ value, source: "AA", url: "https://example.com", date: "2026-12-31" });
const MODELS = [
  { id: "lab/open-1", name: "Open 1", provider: "lab", released: "2026-12-01", context: 1000000, maxOutput: 1000, priceIn: 0.5, priceOut: 2, tools: true, benchmarks: { aa_coding: score(40) }, goodFor: [], aliases: {} },
  { id: "lab/open-1-flash", name: "Open 1 Flash", provider: "lab", context: 1000000, priceIn: 0.1, priceOut: 0.4, benchmarks: {}, goodFor: [], aliases: {} },
  { id: "corp/closed.5", name: "Closed 5", provider: "corp", context: 200000, priceIn: 5, priceOut: 20, vision: true, benchmarks: { aa_intelligence: score(60) }, goodFor: [], aliases: { litellm: "closed-five" } },
];
const ROWS = [{ id: "lab/open-1", priceIn: 0.5, priceOut: 2, free: false, license: "mit", needGB: 40, needBasis: "file", gguf: { repo: "lab/open-1-GGUF", tag: "Q4_K_M", gb: 36, split: false }, smallest: { mac: 64, gpu: 48 } }];
const pick = (label) => ({ id: "lab/open-1", name: label, provider: "lab", price: { input: 0.5, output: 2 } });
const PLAN = {
  team_name: "Team\x1b[2J", generated_at: "2026-12-31T00:00:00Z", team_size: 7, summary: { monthly_usd: 240, per_person_usd: 34.29, budget_usd: 200, within_budget: false, yearly_usd: 2880, tokens_in: 5e6, tokens_out: 1e6 },
  roles: ["Backend", "Frontend", "QA"].map((label) => ({ label, count: 1, total_usd: 80, seat: null, jobs: [{ job: "coding", label: "Coding", model: pick("Open 1") }] })),
  scenarios: [{ id: "plan", label: "This plan", monthly_usd: 240, note: "The models we suggest" }], assumptions: ["21 working days a month."], files: [{ path: "x" }], access: { ok: false },
};
const OPTIONS = { roles: { backend: {}, frontend: {}, qa: {} }, work: { write_code: {} }, kinds: { software: {}, audit: {} }, assistants: { copilot: {} }, tools: [{ id: "claude-code" }] };

let server, site, dir, seen, files, options, result;
before(async () => {
  server = createServer(async (req, res) => {
    let body = ""; for await (const c of req) body += c;
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: body && JSON.parse(body) });
    const send = (status, x) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(x)); };
    if (req.url === "/api/catalog") return send(200, { generatedAt: "2026-12-31T00:00:00Z", models: MODELS });
    if (req.url === "/api/open-models") return send(200, { models: ROWS });
    if (req.url === "/api/blueprint/options") return send(200, options);
    if (req.url === "/api/blueprint") return send(200, result);
    send(files.includes(req.url) ? 200 : 404, {});
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  site = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "mm-")); seen = []; files = []; options = OPTIONS; result = PLAN; });

const cli = (args, { input = "", env = {} } = {}) => new Promise((resolve) => {
  // No PATH, so a test can never open a real browser.
  const p = spawn(process.execPath, [BIN, ...args], { cwd: dir, env: { ...process.env, PATH: "", Path: "", MODELMATH_HOME: join(dir, "cfg"), MODELMATH_SITE: site, ...env } });
  let out = "", err = ""; p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
  p.stdin.on("error", () => {}); p.stdin.end(input); p.on("close", (code) => resolve({ code, out, err }));
});

test("reads amounts, and refuses what is not one", () => {
  assert.deepEqual(["5M", "500k", "1.5B", "1,200", ".5m"].map((x) => amount(x, "--in")), [5e6, 5e5, 1.5e9, 1200, 5e5]);
  for (const bad of ["", "-5", "5MB", "lots", "1e6"]) assert.throws(() => amount(bad, "--in"), /--in needs a number/);
});

test("finds a model by id, name, part or alias, and never guesses between two", () => {
  for (const q of ["lab/open-1", "open-1", "Open 1", "OPEN 1"]) assert.equal(findModel(MODELS, q).id, "lab/open-1");
  assert.equal(findModel(MODELS, "flash").id, "lab/open-1-flash");
  assert.equal(findModel(MODELS, "closed-5").id, "corp/closed.5");
  assert.equal(findModel(MODELS, "closed-five").id, "corp/closed.5");
  assert.throws(() => findModel(MODELS, "open"), /fits 2 models[^]*lab\/open-1\n[^]*lab\/open-1-flash/);
  assert.throws(() => findModel(MODELS, "nope"), /There is no model/);
});

test("usage options that contradict each other are explained", () => {
  assert.throws(() => usage({ in: "5M" }), /--in and --out together/);
  assert.throws(() => usage({ in: "5M", out: "1M", messages: "5" }), /not both/);
  assert.throws(() => usage({ job: "poetry" }), /chat, coding/);
  assert.throws(() => usage({ hours: "200" }), /hours a day/);
  assert.throws(() => usage({ mac: "64", gpu: "24" }), /not both/);
});

test("costs match the site's own calculation", () => {
  const u = usage({ messages: "100", hours: "4", days: "22" });
  const r = estimate(MODELS[0], ROWS[0], u);
  const w = waysToRun(ROWS[0], { kind: "gpu", gb: 0, messages: 100, hours: 4, days: 22 });
  assert.equal(r.api.monthly_usd, +w.ways.find((x) => x.type === "api").cost.toFixed(4));
  assert.deepEqual(r.self_host.options.map((x) => x.monthly_usd).sort(), w.ways.filter((x) => x.type === "rent").map((x) => +x.cost.toFixed(2)).sort());
  const runpod = r.self_host.options.find((x) => x.name === "Runpod");
  assert.equal(runpod.monthly_usd, +(runpod.price_per_hour_usd * 88 + 40 * STORAGE_PER_GB).toFixed(2));
  assert.ok(runpod.checked && runpod.sources.length);
});

test("tokens, your own price and your own computer", () => {
  const r = estimate(MODELS[0], ROWS[0], usage({ in: "5M", out: "1M", "gpu-price": "2.50", hours: "10", days: "20", mac: "64" }));
  assert.equal(r.api.monthly_usd, 4.5);
  assert.deepEqual(r.self_host.options.map((x) => [x.type, x.monthly_usd]), [["own", 0], ["your_price", 500]]);
  assert.equal(r.cheapest.way, "own");
  assert.equal(r.self_host.tokens_per_second_needed, 1.4);
  assert.equal(estimate(MODELS[0], ROWS[0], usage({ mac: "16" })).self_host.your_computer.fit, "no");
});

test("missing scores and closed models are null, not zero", () => {
  const use = usage({}), [open, flash, closed] = [estimate(MODELS[0], ROWS[0], use), estimate(MODELS[1], undefined, use), estimate(MODELS[2], undefined, use)];
  assert.equal(open.scores.intelligence, null);
  assert.equal(open.scores.coding.date, "2026-12-31");
  assert.equal(closed.self_host, null);
  assert.equal(closed.license, null);
  const d = difference([open, flash, closed]);
  assert.deepEqual([d.cheaper, d.dearer], ["lab/open-1-flash", "corp/closed.5"]);
});

test("cost and compare print a table or JSON", async () => {
  const one = await cli(["cost", "open-1", "--in", "5M", "--out", "1M"]);
  assert.equal(one.code, 0, one.err);
  assert.match(one.out, /Pay per use +\$4\.50/); assert.match(one.out, /Intelligence score +no score/); assert.match(one.out, /Self-hosting is an estimate/);
  const two = JSON.parse((await cli(["compare", "open-1", "closed-5", "--json", "--in", "1M", "--out", "1M"])).out);
  assert.equal(two.format, "modelmath-compare");
  assert.deepEqual(two.models.map((m) => m.api.monthly_usd), [2.5, 25]);
  assert.deepEqual(two.difference, { cheaper: "lab/open-1", dearer: "corp/closed.5", saved_usd_a_month: 22.5, times: 10 });
  const api = await cli(["cost", "open-1", "--api"]); assert.doesNotMatch(api.out, /Self-host/);
  const self = await cli(["cost", "closed-5", "--self-host"]); assert.equal(self.code, 1); assert.match(self.err, /cannot be self-hosted/);
  assert.match((await cli(["compare", "open-1"])).err, /Name 2 to 4/);
  assert.match((await cli(["compare", "open-1", "lab/open-1"])).err, /same model/);
  assert.match((await cli(["help", "cost"])).out, /--gpu-price/);
});

test("--web opens only pages that the site has", async () => {
  const early = await cli(["compare", "open-1", "closed-5", "--web"]);
  assert.equal(early.code, 1); assert.match(early.err, /cannot open a comparison from a link yet/);
  files = ["/compare-link.js"];
  const r = await cli(["compare", "open-1", "closed-5", "--web"]);
  assert.match(r.err, /\/\?compare=lab%2Fopen-1,corp%2Fclosed\.5/);
  assert.match((await cli(["cost", "open-1", "--web"])).err, /\/models\/lab\/open-1/);
  files = ["/cloud-data.js"];
  assert.match((await cli(["cost", "open-1", "--web", "--mac", "64"])).err, /\/can-i-run\?pc=mac&gb=64&model=lab%2Fopen-1&job=chat&messages=20&hours=1&days=22/);
});

test("plan sends the answers in the file and shows the site's estimate", async () => {
  writeFileSync(join(dir, "my-team.json"), JSON.stringify(EXAMPLE));
  const r = await cli(["plan", "my-team.json"], { env: { MODELMATH_GROQ_KEY: "test-key-0123456789" } });
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Cost a month +\$240/); assert.match(r.out, /\$40\.00 over \$200/); assert.ok(!r.out.includes("\x1b"));
  const post = seen.find((x) => x.method === "POST");
  assert.deepEqual(post.body, EXAMPLE.plan);
  assert.ok(seen.every((x) => !x.auth));
  const json = JSON.parse((await cli(["plan", "-", "--json"], { input: JSON.stringify(EXAMPLE) })).out);
  assert.equal(json.summary.monthly_usd, 240);
  assert.ok(!("access" in json) && !("files" in json));
});

test("the example is a plan file", async () => {
  const text = (await cli(["plan", "--example"])).out;
  checkPlan(readPlan(text, "x"), OPTIONS);
});

test("a plan file with mistakes is refused, because the site would skip them", () => {
  assert.throws(() => readPlan("{", "a.json"), /not valid JSON/);
  assert.throws(() => readPlan('{"roles":[]}', "a.json"), /not a ModelMath plan file/);
  assert.throws(() => readPlan(JSON.stringify({ ...EXAMPLE, version: 2 }), "a.json"), /newer version/);
  const p = (x) => ({ ...EXAMPLE.plan, ...x });
  assert.throws(() => checkPlan(p({ roles: [{ role: "developer", count: 3 }], tools: ["vim"] }), OPTIONS), /"developer"[^]*backend[^]*"vim"/);
  assert.throws(() => checkPlan(p({ roles: [{ role: "qa", count: "3" }] }), OPTIONS), /number of people/);
  checkPlan(p({ roles: [{ role: "own-1", label: "Claims", count: 3 }], assistants: ["copilot"] }), OPTIONS);
  // A site from before seats and team types would ignore them and give a wrong cost.
  const { assistants, kinds, ...older } = OPTIONS;
  assert.throws(() => checkPlan(p({ assistants: ["copilot"] }), older), /cannot work out yet/);
  checkPlan(EXAMPLE.plan, older);
});

test("says when a chosen model was replaced", () => {
  const plan = { roles: [{ role: "backend", count: 1, models: { coding: "lab/gone" } }] };
  assert.deepEqual(replaced(plan, PLAN), ["Backend: Open 1 instead of lab/gone"]);
});

test("PDF and Excel need a newer site, and never replace a file without asking", async () => {
  writeFileSync(join(dir, "t.json"), JSON.stringify(EXAMPLE));
  assert.match((await cli(["plan", "t.json", "--pdf"])).err, /does not send everything/);
  writeFileSync(join(dir, "t.xlsx"), "mine");
  const r = await cli(["plan", "t.json", "--excel"]);
  assert.equal(r.code, 1); assert.match(r.err, /--force/); assert.equal(readFileSync(join(dir, "t.xlsx"), "utf8"), "mine");
});

test("a full answer from the site becomes a PDF and an Excel file", async () => {
  result = JSON.parse(readFileSync(new URL("./fixtures/plan-result.json", import.meta.url), "utf8"));
  writeFileSync(join(dir, "t.json"), JSON.stringify(EXAMPLE));
  writeFileSync(join(dir, "t.pdf"), "old");
  const r = await cli(["plan", "t.json", "--pdf", "--excel", "--force"]);
  assert.equal(r.code, 0, r.err); assert.match(r.err, /Saved t\.pdf and t\.xlsx/);
  assert.equal(readFileSync(join(dir, "t.pdf")).subarray(0, 5).toString(), "%PDF-");
  assert.equal(readFileSync(join(dir, "t.xlsx")).subarray(0, 2).toString(), "PK");
});
