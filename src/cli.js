import { createInterface } from "node:readline";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { daysOld, GOALS, modelsOf, NOT_FREE, SERVICES, signupLink, STALE_DAYS } from "../data/free-data.js";
import { chat, listModels } from "./api.js";
import { code, table } from "./code.js";
import { CLI_TOOLS, guideFor, openCodeConfig, runEnv } from "./connect.js";
import { cost } from "./cost.js";
import { plan } from "./plan.js";
import { copyText, git, openPage, runProgram } from "./process.js";
import { hidden, question, readAll } from "./prompt.js";
import { checkModel, connection, getService, isAccount, setupSteps } from "./services.js";
import { configFile, load, save } from "./store.js";
import { clean, findSecret, UserError } from "./util.js";

const HELP = `modelmath: private AI on open models, from your terminal

Run a model on your own computer and your text stays with you. Or use a
hosted service with your own key. It costs nothing to start either way.

Start here
  modelmath setup [service]     Choose where your AI runs, then test it
  modelmath list                Compare the options, and where your text goes

Everyday work
  modelmath ask "question"      Ask anything. Add -f file, or pipe text in
  modelmath chat                Have a conversation
  modelmath summarize [file]    Short summary and action items
  modelmath fix [file]          Correct grammar and keep the tone
  modelmath explain [file]      Explain an error, log or piece of code

Coding (inside a git project)
  modelmath code [model]        Start a coding assistant on a tested open model
  modelmath code --list         Compare those models, their scores and costs
  modelmath commit              Suggest a message for your staged changes
  modelmath review              Look for bugs in your uncommitted changes

Costs
  modelmath plan <file>         Estimate a team's AI cost from a saved plan file
  modelmath cost <model>        What a model costs by API or self-hosted
  modelmath compare <a> <b>     The same, for 2 to 4 models side by side
  modelmath help cost           The options for these three

Your tools
  modelmath connect [tool]      Set up ${CLI_TOOLS.map((t) => t.label).join(", ")}
  modelmath run -- <program>    Start a program with your key and model filled in
  modelmath copy-key [service]  Put your saved key on the clipboard

Settings
  modelmath use <service> [model]   Change the service or model
  modelmath models [service]        List the models you can use now
  modelmath test [service]          Check that a service works
  modelmath status                  Show what is set up
  modelmath forget <service>        Delete a saved key (--all for everything)

Options
  -s, --service <name>   Use another service for one command
  -m, --model <name>     Use another model for one command
  -f, --file <path>      Add a file to your question
  --allow-secrets        Send text even if it seems to contain a password or key

Models on your own computer need no key. A key for a hosted service is saved only
on this computer and sent only to that service.`;

const COST_HELP = `modelmath plan, cost and compare: what AI costs

  modelmath plan my-team.json               The estimate for a plan saved on modelmath.io/blueprint
  modelmath plan my-team.json --pdf --excel Also save the PDF and the Excel file here (--force replaces them)
  modelmath plan --example > my-team.json   A small plan file to edit

  modelmath cost glm-5.3 --in 5M --out 1M
  modelmath cost qwen4-35b --self-host --gpu-price 2.50 --hours 10 --days 20
  modelmath compare glm-5.3 kimi-k3.1-pro --json

How much you use it
  --in <n> --out <n>     Tokens a month, such as 500k or 5M
  --job <name>           Or a kind of work: chat (the default), coding, docs, extract
  --messages <n>         and how many a day. Default: 20
  --days <n>             Days a month. Default: 22

Where it runs
  --api                  Only pay per use
  --self-host            Only on a machine you rent or own
  --hours <n>            Hours a day the machine is on. Default: 1
  --gpu-price <n>        Your own price for the whole machine, in dollars an hour
  --mac <GB>, --gpu <GB> Check whether it fits on your Mac or graphics card

What you get
  --json                 JSON, for scripts
  --web                  Also open the page on modelmath.io (cost and compare)

Prices and scores come from modelmath.io. For plan, the answers in your file are sent there to
work out the cost. The site does not store them. Your keys are never sent to it.`;

const TASKS = {
  summarize: "Summarize this in up to 5 short bullets, then list any action items.",
  fix: "Fix the grammar and spelling and keep my tone. Return only the corrected text.",
  explain: "Explain this in plain words. If it shows a problem, say the likely cause and the smallest fix.",
  commit: "Write a commit message for this change: one line under 72 characters, in the imperative. Return only the message.",
  review: "Review this change. List only real bugs, each with its file and line and a short reason. If there are none, say so.",
};

const OPTIONS = {
  service: { type: "string", short: "s" }, model: { type: "string", short: "m" }, file: { type: "string", short: "f", multiple: true },
  "key-stdin": { type: "boolean" }, account: { type: "string" }, "allow-secrets": { type: "boolean" },
  in: { type: "string" }, out: { type: "string" }, job: { type: "string" }, messages: { type: "string" }, hours: { type: "string" }, days: { type: "string" },
  "gpu-price": { type: "string" }, mac: { type: "string" }, gpu: { type: "string" }, api: { type: "boolean" }, "self-host": { type: "boolean" }, web: { type: "boolean" },
  json: { type: "boolean" }, pdf: { type: "boolean" }, excel: { type: "boolean" }, example: { type: "boolean" }, force: { type: "boolean" },
  write: { type: "boolean" }, all: { type: "boolean" }, list: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
};

const osName = () => ({ darwin: "mac", win32: "windows" })[process.platform] ?? "linux";
const out = (s = "") => { process.stdout.write(s + "\n"); };
const note = (s = "") => { process.stderr.write(s + "\n"); };

function current(config, id) {
  if (id) return getService(id);
  if (!config.current) throw new UserError("Nothing is set up yet. Run: modelmath setup");
  return getService(config.current);
}

function readText(path) {
  try {
    const buf = readFileSync(path);
    if (buf.includes(0)) throw new UserError(`${path} is not a text file.`);
    return buf.toString("utf8");
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError(e.code === "ENOENT" ? `There is no file at ${path}` : `Could not read ${path}: ${e.message}`);
  }
}

/** Checks text that came from a file, a pipe or git before it leaves the computer. */
function guard(conn, text, allow) {
  if (conn.svc.local) return;
  const secret = findSecret(text);
  if (secret && !allow) throw new UserError(`Not sent: the text seems to contain ${secret}. Remove it and try again, or add --allow-secrets if you are sure.`);
  if (process.stderr.isTTY) note(`Your text: ${conn.svc.data}.\n`);
}

async function answer(conn, messages) {
  let full = "", shown = "";
  const gen = chat(conn, messages);
  let step;
  // Many models think before the first word, which can take minutes on a home computer.
  const wait = process.stderr.isTTY ? setTimeout(() => process.stderr.write("Thinking..."), 1500) : null;
  let waiting = true;
  const stop = () => { if (waiting && wait) { clearTimeout(wait); process.stderr.write("\r\x1b[K"); } waiting = false; };
  while (!(step = await gen.next().catch((e) => { stop(); throw e; })).done) {
    stop();
    full += step.value;
    const piece = clean(step.value);
    shown += piece;
    process.stdout.write(piece);
  }
  stop();
  if (!shown.trim()) throw new UserError(`${conn.svc.name} sent an empty answer. Try again, or choose another model: modelmath models`);
  if (!shown.endsWith("\n")) out();
  if (step.value === "length") note("The answer was cut off at the model's length limit.");
  return full;
}

async function check(conn) {
  const started = Date.now();
  // An empty answer still proves that the key and model work, because some models only think in such a short reply.
  for await (const _ of chat(conn, [{ role: "user", content: "Reply with the word OK." }])) { /* read to the end */ }
  return ((Date.now() - started) / 1000).toFixed(1);
}

async function chooseService() {
  const local = SERVICES.find((s) => s.local), pick = (list, a) => (/^\d+$/.test(a) ? list[a - 1] : null);
  note("Where should your AI run?\n");
  note("  1. On my computer (private). Your text stays here. No account or key.");
  note("  2. On a hosted service. Larger models, but your text goes to a company.");
  const where = (await question("\nYour choice [1]: ")) || "1";
  if (where === "1") return getService(local.id);
  if (where !== "2") return getService(where.toLowerCase());
  const goals = GOALS.filter((g) => g.service !== local.id);
  note("\nWhat do you want to use it for?\n");
  goals.forEach((g, i) => { const s = getService(g.service); note(`  ${i + 1}. ${g.label}: ${s.name}. ${g.why}\n     Your text: ${s.data}.`); });
  note(`\nOr type a service name: ${SERVICES.filter((s) => !s.local).map((s) => s.id).join(", ")}`);
  const a = (await question("\nYour choice [1]: ")) || "1";
  return getService(pick(goals, a)?.service ?? a.toLowerCase());
}

/** Offers to download the model, so that running it on this computer takes one command. */
async function download(conn) {
  if ((await listModels(conn)).some((id) => id === conn.model || id === `${conn.model}:latest`)) return;
  if (!process.stdin.isTTY) return; // the test then says which command to run
  const size = conn.model === conn.svc.model ? ` ${conn.svc.limitNote.split(". ").at(-1)}` : "";
  const a = await question(`${conn.model} is not on this computer yet.${size}\nDownload it now? [Y/n]: `);
  if (/^n/i.test(a)) return;
  if (await runProgram("ollama", ["pull", conn.model], process.env)) throw new UserError(`The download did not finish. Run: ollama pull ${conn.model}`);
}

async function setup(args, o, config) {
  const tty = process.stdin.isTTY;
  if (!args[0] && !tty) throw new UserError("Name a service, such as: modelmath setup groq");
  const svc = args[0] ? getService(args[0]) : await chooseService();
  const link = signupLink(svc);
  note(`\n${svc.name} (${svc.product})`);
  note(`  Your text: ${svc.data}.`);
  note(`  Limit:     ${svc.limit}. ${svc.limitNote}`);
  note(`  Card:      ${svc.card}`);
  note(`  Sign-up:   ${svc.signup}`);
  note(`  Privacy:   ${svc.privacyText}`);
  note(`  Use for:   ${svc.use}`);
  if (daysOld(svc.checked) > STALE_DAYS) note(`  These facts were last checked on ${svc.checked}, so they may have changed.`);
  note("");
  setupSteps(svc).forEach((s, i) => note(`  ${i + 1}. ${s}`));
  if (link.note) note(`\n${link.note}`);
  note(`\n  Open: ${link.url}\n`);

  const mine = { ...config.services[svc.id] };
  if (svc.needsAccount) {
    mine.account = (o.account ?? (tty && !o["key-stdin"] ? await question(`Account ID${mine.account ? " (Enter keeps the saved one)" : ""}: `) : "")) || mine.account;
    if (!isAccount(mine.account)) throw new UserError("That does not look like an Account ID. It has 32 letters and numbers. You can also pass it with --account.");
    mine.account = mine.account.trim();
  }
  if (!svc.local) {
    if (o["key-stdin"]) mine.key = (await readAll()).trim();
    else if (tty) mine.key = (await hidden(`Paste your key and press Enter. It stays hidden${mine.key ? " (Enter keeps the saved one)" : ""}: `)) || mine.key;
    else throw new UserError("Run this in a terminal to paste your key, or pipe the key in with --key-stdin.");
    if (!mine.key) throw new UserError("No key was entered. Nothing was saved.");
    if (!/^[\x21-\x7e]{8,500}$/.test(mine.key)) throw new UserError("That does not look like a key. Copy it again, without spaces. Nothing was saved.");
  }
  if (o.model) mine.model = checkModel(svc, o.model);

  const next = { ...config, current: svc.id, services: { ...config.services, [svc.id]: mine } };
  const conn = connection(svc, next, { env: {} });
  let failed = null;
  try {
    if (svc.local) await download(conn);
    note(`Testing ${conn.model}...`);
    note(`It works. ${svc.name} answered in ${await check(conn)} seconds.`);
  } catch (e) {
    if (!(e instanceof UserError) || e.kind === "cancel") throw e;
    if (e.kind === "key") throw new UserError(e.message + "\nNothing was saved.");
    failed = e;
  }
  save(next);
  if (!svc.local) note(`Your key is saved on this computer only: ${configFile()}`);
  if (failed) throw new UserError(`${svc.local ? "Your choice was saved" : "The key was saved"}, but the test did not finish.\n${failed.message}\nThen run: modelmath test`);
  note(`\nTry it:  modelmath ask "Explain compound interest in 3 sentences"\nTools:   modelmath connect`);
}

function list(config) {
  for (const s of SERVICES) {
    const set = s.local ? "" : config.services[s.id]?.key ? "  [key saved]" : "";
    out(`${s.id}${config.current === s.id ? "  [in use]" : ""}${set}`);
    out(`  ${s.name}, ${s.product}. ${s.bestFor}.`);
    out(`  Text:    ${s.data}.`);
    out(`  Model:   ${modelsOf(s)[0].label}${s.open ? ", an open model" : ", not an open model"}`);
    out(`  Limit:   ${s.limit}. ${s.limitNote}`);
    out(`  Card:    ${s.card}`);
    out(`  Privacy: ${s.privacyText}`);
    out(`  Checked: ${s.checked}${daysOld(s.checked) > STALE_DAYS ? " (old, so limits may have changed)" : ""}\n`);
  }
  out("Often listed as free, but not any more:");
  for (const n of NOT_FREE) out(`  ${n.name}: ${n.why}`);
  out("\nSet one up: modelmath setup <service>");
}

async function converse(conn) {
  if (!process.stdin.isTTY) throw new UserError('Chat needs a terminal. For piped text, use: modelmath ask "question"');
  note(`Chatting with ${conn.model} on ${conn.svc.name}. Your text: ${conn.svc.data}.\nType /clear to start over, or /exit to leave.`);
  let messages = [];
  const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: "\nYou: " });
  rl.on("SIGINT", () => rl.close());
  rl.prompt();
  for await (const line of rl) {
    const text = line.trim();
    if (text === "/exit" || text === "/quit") break;
    if (text === "/clear") { messages = []; note("Started over."); }
    else if (text) {
      messages.push({ role: "user", content: text });
      try { out(); messages.push({ role: "assistant", content: await answer(conn, messages) }); }
      catch (e) { if (!(e instanceof UserError)) throw e; messages.pop(); note(e.message); }
    }
    rl.prompt();
  }
  rl.close();
}

function showGuide(toolId, conn, write) {
  const g = guideFor(toolId, conn, osName());
  out(`${CLI_TOOLS.find((t) => t.id === toolId).label} with ${conn.svc.name}\n`);
  if (g.unavailable) return out(g.unavailable);
  if (write) {
    if (toolId !== "opencode") throw new UserError("--write works only with opencode. The other tools have their own settings screens.");
    if (existsSync("opencode.json")) throw new UserError("There is already an opencode.json here, so it was left alone. Run this without --write and add the block yourself.");
    writeFileSync("opencode.json", JSON.stringify(openCodeConfig(conn), null, 2) + "\n", { flag: "wx" });
    out("Saved opencode.json. Your key is not in it.\nStart it with: modelmath run -- opencode");
  } else {
    g.steps.forEach((s, i) => out(`${i + 1}. ${s}`));
    for (const b of g.blocks) out(`\n${b.label}:\n\n${b.code}`);
  }
  if (g.note) out(`\n${g.note}`);
  if (g.source) out(`\nOfficial guide: ${g.source}`);
}

async function command(name, args, o, rest) {
  const config = load();
  const conn = (id = o.service) => connection(current(config, id), config, { model: o.model });
  switch (name) {
    case "setup": return setup(args, o, config);
    case "list": return list(config);
    case "code":
      if (o.list) return out(table());
      return code(args[0], { rest, setup: (id, c) => setup([id], {}, c) });
    case "chat": return converse(conn());
    case "plan": {
      if (args.length > 1) throw new UserError("Name one plan file at a time.");
      const r = await plan(args[0], o, (path) => (path === "-" ? readAll() : readText(path)));
      out(r.text);
      if (r.notes.length) note(`\n${r.notes.join("\n")}`);
      return;
    }
    case "cost": case "compare": {
      const r = await cost(args, o, { compare: name === "compare" });
      out(r.text);
      if (r.page) note(openPage(r.page) ? `\nOpening ${r.page}` : `\nOpen this page: ${r.page}`);
      return;
    }
    case "ask": case "summarize": case "fix": case "explain": case "commit": case "review": {
      const c = conn();
      const files = [...(o.file ?? []), ...(name === "summarize" || name === "fix" || name === "explain" ? args : [])];
      const parts = files.map((f) => (files.length > 1 ? `File: ${f}\n` : "") + readText(f));
      if (name === "commit" || name === "review") {
        const diff = name === "commit" ? git(["diff", "--staged", "--no-ext-diff", "--no-color"]) : git(["diff", "HEAD", "--no-ext-diff", "--no-color"]);
        if (!diff.trim()) throw new UserError(name === "commit" ? "Nothing is staged. Run git add first." : "There are no uncommitted changes to review.");
        parts.push(diff);
      } else if (!process.stdin.isTTY && !files.length) {
        // Some programs leave the input open without sending anything. Say what is happening instead of seeming stuck.
        const hint = setTimeout(() => note("Waiting for piped text. If there is none, press Ctrl+C and add </dev/null to the command."), 3000);
        parts.push(await readAll().finally(() => clearTimeout(hint)));
      }
      const extra = parts.join("\n\n").trim();
      const q = TASKS[name] ?? args.join(" ").trim();
      if (!q && !extra) throw new UserError('Add a question, such as: modelmath ask "What is an API?"');
      if (TASKS[name] && !extra) throw new UserError(`Name a file, or pipe text in, such as: modelmath ${name} notes.txt`);
      if (extra) guard(c, extra, o["allow-secrets"]);
      await answer(c, [{ role: "user", content: [q, extra].filter(Boolean).join("\n\n") }]);
      return;
    }
    case "connect":
      if (!args[0]) { out("Choose a tool: modelmath connect <tool>\n"); for (const t of CLI_TOOLS) out(`  ${t.id.padEnd(10)} ${t.label}`); return; }
      return showGuide(args[0], conn(), o.write);
    case "run": {
      const [cmd, ...a] = rest.length ? rest : args;
      if (!cmd) throw new UserError("Name a program to start, such as: modelmath run -- opencode");
      return runProgram(cmd, a, { ...process.env, ...runEnv(conn()) });
    }
    case "copy-key": {
      const c = conn(args[0] ?? o.service);
      if (c.svc.local) return note("Ollama needs no key. If a tool insists on one, type: ollama");
      if (!copyText(c.key)) throw new UserError(`Could not reach the clipboard. Your key is in ${configFile()}`);
      return note(`Your ${c.svc.name} key is on the clipboard. Copy something else afterwards to clear it.`);
    }
    case "use": {
      const svc = current(config, args[0] ?? o.service);
      const model = args[1] ?? o.model;
      const mine = { ...config.services[svc.id] };
      if (model) mine.model = checkModel(svc, model);
      const next = { ...config, current: svc.id, services: { ...config.services, [svc.id]: mine } };
      const c = connection(svc, next);
      save(next);
      return note(`Now using ${c.model} on ${svc.name}. Your text: ${svc.data}.`);
    }
    case "models": {
      const svc = current(config, args[0] ?? o.service);
      if (svc.id === "cloudflare") { // its OpenAI-style address has no model list
        for (const m of modelsOf(svc)) out(m.id);
        return note("More: https://developers.cloudflare.com/workers-ai/models/");
      }
      const ids = await listModels(connection(svc, config));
      if (!ids.length) throw new UserError(svc.local ? `No models are on this computer yet. Run: ollama pull ${svc.model}` : `${svc.name} listed no free models.`);
      ids.forEach((id) => out(id));
      return note(svc.id === "openrouter" || svc.local ? "" : `Suggested: ${modelsOf(svc).map((m) => m.id).join(", ")}. The list can include models that are not free or not for chat.`);
    }
    case "test": {
      const c = conn(args[0] ?? o.service);
      return note(`${c.svc.name} works. ${c.model} answered in ${await check(c)} seconds.`);
    }
    case "status": {
      const ready = SERVICES.filter((s) => config.services[s.id]);
      if (!ready.length) return out("Nothing is set up yet. Run: modelmath setup");
      for (const s of ready) out(`${config.current === s.id ? "*" : " "} ${s.id.padEnd(11)} ${(config.services[s.id].model ?? s.model).padEnd(36)} ${s.data}`);
      out(`\n* is in use. Settings: ${configFile()}`);
      return;
    }
    case "forget": {
      if (!args[0] && !o.all) throw new UserError("Name a service, such as: modelmath forget groq. Or use --all.");
      if (o.all) { save({ current: null, services: {} }); return note("Deleted every saved key from this computer. To cancel a key fully, also delete it on the service's website."); }
      const svc = getService(args[0]);
      const { [svc.id]: gone, ...left } = config.services;
      if (!gone) return note(`${svc.name} was not set up.`);
      save({ ...config, current: config.current === svc.id ? null : config.current, services: left });
      return note(`Deleted the saved ${svc.name} settings from this computer. To cancel a key fully, also delete it at ${svc.keyUrl}`);
    }
    default: throw new UserError(`There is no command called "${name}". Run: modelmath help`);
  }
}

export async function main(argv) {
  try {
    const at = argv.indexOf("--");
    const own = at < 0 ? argv : argv.slice(0, at), rest = at < 0 ? [] : argv.slice(at + 1);
    if (own.some((a) => /^--?(api-?)?key(=|$)/i.test(a))) throw new UserError("Do not put a key in a command, because your terminal saves it in its history. Run modelmath setup and paste it when asked.");
    let parsed;
    try { parsed = parseArgs({ args: own, options: OPTIONS, allowPositionals: true }); }
    catch (e) { throw new UserError(`${e.message.split(". ")[0]}. Run: modelmath help`); }
    const { values: o, positionals: [name, ...args] } = parsed;
    if (o.version) { out(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version); return 0; }
    if (["plan", "cost", "compare"].includes(name === "help" ? args[0] : o.help ? name : "")) { out(COST_HELP); return 0; }
    if (!name || name === "help" || o.help) { out(HELP); return 0; }
    if (rest.length && name !== "run" && name !== "code") args.push(...rest);
    return (await command(name, args, o, rest)) ?? 0;
  } catch (e) {
    if (!(e instanceof UserError)) throw e;
    note(e.message);
    return e.code;
  }
}
