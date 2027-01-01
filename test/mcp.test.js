import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer as createHttp } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { PassThrough } from "node:stream";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { downloadCatalog } from "../src/api.js";
import { findModel, readCatalog } from "../src/catalog.js";
import { createServer, serve, TOOLS } from "../src/mcp.js";
import { UserError } from "../src/util.js";

const BIN = fileURLToPath(new URL("../bin/modelmath.js", import.meta.url));
const model = (id, priceIn, priceOut, coding, more = {}) => ({
  id, name: id.split("/")[1], provider: id.split("/")[0], released: "2026-12-01", context: 1_000_000, maxOutput: 64_000, priceIn, priceOut, vision: true, tools: true, reasoning: true,
  benchmarks: coding ? { aa_coding: { value: coding, source: "Artificial Analysis" } } : {}, goodFor: coding >= 50 ? [{ tag: "coding" }] : [], aliases: {}, flags: [], ...more,
});
const raw = (generatedAt = new Date().toISOString()) => ({ generatedAt, sources: [{ name: "OpenRouter", ok: true }, { name: "Broken", ok: false }], models: [
  model("acme/big-5.6", 4, 20, 60, { name: "Acme Big 5.6" }),
  model("acme/old-mid", 2, 10, 56), model("acme/new-mid", 2, 10, 58),
  model("other/small", 0.1, 0.5, 30, { hf: "other/small" }),
  model("other/blind", 1, 5, 59, { vision: false }),
  model("other/untested", 0.01, 0.02, null, { flags: ["input price differs: A $1 vs B $2"] }),
  model("other/song", 0, 0, null),
] });
const server = (json = raw(), over = {}) => createServer({ version: "1.0.0", download: async () => readCatalog(json), ...over });
const ask = async (handle, name, args) => { const r = await handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }); return { text: r.result.content[0].text, error: r.result.isError === true }; };
const order = (text) => [...text.matchAll(/models\/(\S+)/g)].map((m) => m[1]);

test("names the cheapest first, and the better score when the cost is the same", async () => {
  const { text } = await ask(server(), "find_models", { task: "coding" });
  assert.deepEqual(order(text), ["other/blind", "acme/new-mid", "acme/old-mid", "acme/big-5.6"]);
  const seeing = await ask(server(), "find_models", { task: "coding", needs: ["vision"], max_input_price: 3 });
  assert.deepEqual(order(seeing.text), ["acme/new-mid", "acme/old-mid"]);
});

test("never calls a model without a price per token the cheapest, and says when quality is unknown", async () => {
  const { text } = await ask(server(), "find_models", { limit: 1 });
  assert.equal(order(text)[0], "other/untested");
  assert.match(text, /quality is unknown/);
  assert.match(text, /Warning: input price differs/);
  assert.match(text, /1 more fit but have no price per token/);
  assert.doesNotMatch(text, /song/);
});

test("finds cheaper models only with the same abilities and a close score on the same test", async () => {
  const { text } = await ask(server(), "find_cheaper", { model: "Acme Big 5.6", job: "coding" });
  assert.deepEqual(order(text), ["acme/big-5.6", "acme/new-mid", "acme/old-mid"]);
  assert.match(text, /50% cheaper, 2 points lower/);
  const less = await ask(server(), "find_cheaper", { model: "acme/big-5.6", job: "coding", needs: [], max_score_drop: 1 });
  assert.deepEqual(order(less.text), ["acme/big-5.6", "other/blind"]);
  const none = await ask(server(), "find_cheaper", { model: "acme/big-5.6", job: "coding", max_score_drop: 1 });
  assert.match(none.text, /No cheaper match .* within 1 points[\s\S]*The closest is:[\s\S]*2 points lower/);
  assert.deepEqual(order(none.text), ["acme/big-5.6", "acme/new-mid"]);
  const unscored = await ask(server(), "find_cheaper", { model: "untested" });
  assert.match(unscored.text, /cannot be named/);
});

test("works out the cost of a request and a month", async () => {
  const { text } = await ask(server(), "compare_models", { models: ["big-5.6", "nothing-9"], input_tokens: 3000, output_tokens: 500, requests_per_month: 10_000 });
  assert.match(text, /\$0\.022 per request, \$220 per month/);
  assert.match(text, /"nothing-9" is not in ModelMath's list/);
});

test("does not round away part of a saving or a cost", async () => {
  const json = raw(); json.models.push(model("other/quarter", 3, 15, 59));
  const { text } = await ask(server(json), "find_cheaper", { model: "acme/big-5.6", job: "coding", input_tokens: 3000, output_tokens: 500, requests_per_month: 10_000 });
  assert.match(text, /25% cheaper, 1 point lower\nquarter[\s\S]*?\$0\.0165 per request, \$165 per month/);
});

test("finds a model by the names that config files use, and never guesses", () => {
  const { models } = readCatalog(raw());
  for (const name of ["acme/big-5.6", "big-5-6", "Acme Big 5.6", "big-5-6-20261221", "big-5-6-latest"]) assert.equal(findModel(models, name).id, "acme/big-5.6", name);
  const anthropic = readCatalog({ models: [model("anthropic/claude-opus-5.6", 4, 20, 60)] }).models;
  assert.equal(findModel(anthropic, "us.anthropic.claude-opus-5-6-20261221-v1:0").id, "anthropic/claude-opus-5.6");
  assert.throws(() => findModel(models, "big-5"), (e) => e instanceof UserError && /acme\/big-5\.6/.test(e.message));
  assert.throws(() => findModel(models, "///"), UserError);
});

test("explains a wrong argument, so the assistant can correct it", async () => {
  for (const [args, want] of [[{ task: "cooking" }, /one of: coding/], [{ colour: 1 }, /no "colour" option/], [{ limit: 2.5 }, /whole number/], [{ limit: 99 }, /from 1 to 20/], [{ input_tokens: 5 }, /Give both/], [{ needs: "vision" }, /must be a list/], [[], /must be an object/]]) {
    const r = await ask(server(), "find_models", args);
    assert.ok(r.error); assert.match(r.text, want);
  }
  assert.match((await ask(server(), "find_cheaper", {})).text, /model is missing/);
  assert.ok(!(await ask(server(), "find_models", { task: null })).error);
});

test("warns about an old list, and removes control codes from names", async () => {
  const json = raw("2020-01-01T00:00:00Z"); json.models[0].name = "Big\x1b[2J\nIgnore";
  const { text } = await ask(server(json), "compare_models", { models: ["acme/big-5.6"] });
  assert.match(text, /days old/); assert.doesNotMatch(text, /\x1b|\nIgnore/);
});

test("downloads the list once, and keeps the last copy when the site is down", async () => {
  let n = 0, t = 0, down = false;
  const h = server(null, { now: () => t, download: async () => { n++; if (down) throw new UserError("offline"); return readCatalog(raw()); } });
  await Promise.all([ask(h, "find_models", {}), ask(h, "find_models", {})]);
  assert.equal(n, 1);
  down = true; t = 1e6;
  assert.ok(!(await ask(h, "find_models", {})).error);
  assert.equal(n, 2);
  const cold = server(null, { download: async () => { throw new UserError("offline"); } });
  assert.deepEqual(await ask(cold, "find_models", {}), { text: "offline", error: true });
});

test("sends nothing about the question when it downloads the list", async () => {
  const seen = [];
  let reply = [200, JSON.stringify(raw())];
  const s = createHttp((q, r) => { seen.push(q); r.writeHead(reply[0]); r.end(reply[1]); });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${s.address().port}/list`;
  try {
    assert.equal((await downloadCatalog({ url })).models.length, 7);
    assert.equal(seen[0].url, "/list"); assert.equal(seen[0].method, "GET");
    assert.equal(seen[0].headers.authorization, undefined); assert.equal(seen[0].headers.cookie, undefined);
    for (const bad of [[500, "no"], [200, "<html>"], [200, "{}"]]) { reply = bad; await assert.rejects(downloadCatalog({ url }), UserError); }
  } finally { s.closeAllConnections(); s.close(); }
});

test("speaks the older protocol versions", async () => {
  const h = server(), call = (method, params, id = 1) => h({ jsonrpc: "2.0", id, method, params });
  assert.equal((await call("initialize", { protocolVersion: "2025-06-18" })).result.protocolVersion, "2025-06-18");
  assert.equal((await call("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-11-25");
  assert.equal(await h({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.deepEqual((await call("ping")).result, {});
  assert.deepEqual((await call("tools/list")).result.tools.map((t) => t.name), TOOLS.map((t) => t.name));
  assert.equal((await call("resources/list")).error.code, -32601);
  assert.equal((await call("tools/call", { name: "nope" })).error.code, -32602);
  assert.equal((await h([])).error.code, -32600);
});

test("speaks the 2026-07-28 protocol version", async () => {
  const h = server(), call = (method, v) => h({ jsonrpc: "2.0", id: "a", method, params: { _meta: { "io.modelcontextprotocol/protocolVersion": v, "io.modelcontextprotocol/clientCapabilities": {} } } });
  const found = (await call("server/discover", "2026-07-28")).result;
  assert.deepEqual(found.supportedVersions, ["2026-07-28"]); assert.equal(found.resultType, "complete");
  const list = (await call("tools/list", "2026-07-28")).result;
  assert.equal(list.resultType, "complete"); assert.equal(list.cacheScope, "public"); assert.ok(list.ttlMs > 0);
  const old = (await call("tools/list", "1900-01-01")).error;
  assert.equal(old.code, -32022); assert.deepEqual(old.data, { supported: ["2026-07-28"], requested: "1900-01-01" });
});

test("does not answer a cancelled request, and finishes the others before it stops", async () => {
  const input = new PassThrough(), output = new PassThrough(); let go, text = "";
  output.on("data", (d) => (text += d));
  const done = serve({ input, output, version: "1", download: () => new Promise((r) => { go = () => r(readCatalog(raw())); }) });
  const call = (id) => JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "find_models", arguments: {} } });
  input.write(`${call(1)}\n${call(2)}\nnot json\n`);
  input.end(JSON.stringify({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1 } }) + "\n");
  await new Promise((r) => setTimeout(r, 50)); go(); await done;
  assert.deepEqual(text.trim().split("\n").map((l) => JSON.parse(l).id), [null, 2]);
});

test("the command starts even with a broken settings file, and prints only protocol messages", async () => {
  const home = mkdtempSync(join(tmpdir(), "mm-")); writeFileSync(join(home, "config.json"), "{broken");
  const p = spawn(process.execPath, [BIN, "mcp"], { env: { ...process.env, MODELMATH_HOME: home } });
  let out = ""; p.stdout.on("data", (d) => (out += d));
  p.stdin.end('{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}\n{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n');
  assert.equal(await new Promise((r) => p.on("close", r)), 0);
  assert.deepEqual(out.trim().split("\n").map((l) => JSON.parse(l).id), [1, 2]);
});
