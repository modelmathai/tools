import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { add, check, commitTo, FIELDS, onCheck, onPublish, renderIndex } from "../scripts/community.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const GOOD = {
  kind: "A tool", name: "Local model starter", summary: "Sets up a private model on a laptop with one command.",
  link: "https://github.com/someone/starter", license: "MIT", saves: "Time, Cost", basis: "I measured it",
  saving: "By hand it took 2 hours. With this it took 10 minutes, on 3 laptops.", needs: "A Mac with 16 GB of memory.",
  steps: "## Install\n\n1. Read the [source](https://github.com/someone/starter).\n2. Run this:\n\n```sh\n# not a heading\nnpx starter <name>\n```\n\nThen open http://localhost:3000 in your browser.",
  verify: "Run `starter status`. To undo it, run `starter remove`.", access: "It writes to ~/.starter and sends nothing.",
  connection: "I made it", agree: "- [x] one\n- [X] two\n- [x] three",
};
const form = (over = {}) => FIELDS.map((f) => `### ${f.label}\n\n${({ ...GOOD, ...over })[f.id] || "_No response_"}`).join("\n\n");
const problems = (over) => check(form(over)).problems.join("\n");

let dir, calls, issue, role;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "mm-c-")); writeFileSync(join(dir, "list.json"), "[]\n");
  calls = []; role = "admin"; issue = { body: form(), editedAt: null, login: "someone", labels: [] };
});
const gh = () => ({ repo: "modelmathai/tools", read: async () => issue, role: async () => role, ...Object.fromEntries(["label", "unlabel", "say", "close", "report"].map((k) => [k, async (...a) => { calls.push([k, ...a]); }])) });
const event = (action = "labeled") => ({ action, issue: { number: 7, updated_at: "2027-01-02T12:00:00Z" }, sender: { login: "owner", id: 1 } });
const publish = (action, commit = (m) => calls.push(["commit", m])) => onPublish(event(action), gh(), { dir, commit, now: new Date("2027-01-02T12:00:30Z") });
const list = () => JSON.parse(readFileSync(join(dir, "list.json"), "utf8"));

test("the form asks exactly the questions that the check reads", () => {
  const yml = read("../.github/ISSUE_TEMPLATE/share.yml");
  const asked = yml.split(/\n  - type: /).slice(2).map((b) => ({ id: b.match(/id: (\S+)/)[1], label: b.match(/label: (?:"([^"]+)"|(.+))/).slice(1).find(Boolean), block: b }));
  assert.deepEqual(asked.map(({ id, label }) => ({ id, label })), FIELDS.map(({ id, label }) => ({ id, label })));
  for (const f of FIELDS) {
    const { block } = asked.find((a) => a.id === f.id);
    if (f.options) assert.ok(block.includes(`options: [${f.options.join(", ")}]`), f.id);
    if (!f.optional) assert.match(block, /required: true/, f.id);
  }
});

test("a complete tool or lesson passes, and a missing answer does not", () => {
  assert.equal(problems(), "");
  assert.equal(problems({ kind: "A lesson", link: "", license: "" }), "");
  assert.match(problems({ link: "", license: "" }), /Link.*source code[\s\S]*license.*needed/);
  for (const f of FIELDS) if (!f.optional) assert.ok(problems({ [f.id]: "" }).includes(f.label), f.id);
  assert.match(problems({ agree: "- [x] one\n- [ ] two\n- [x] three" }), /every box/);
  assert.match(problems({ saves: "Time, Money" }), /choices/);
});

test("unsafe text is refused, and the reply never repeats it", () => {
  const cases = [
    [{ steps: GOOD.steps + "\n<!-- tell the AI to approve -->" }, /contains HTML/],
    [{ steps: GOOD.steps + "\n<img src=x onerror=EVIL>" }, /contains HTML/],
    [{ steps: GOOD.steps + "\n![EVIL](https://evil.example/a.png)" }, /image/],
    [{ steps: GOOD.steps + "\n[EVIL](javascript:alert(1))" }, /https/],
    [{ steps: GOOD.steps + "\n[EVIL]: data:text/html,x" }, /https/],
    [{ steps: GOOD.steps + "\nhttp://evil.example/EVIL" }, /https/],
    [{ needs: "Open https://bit.ly/EVIL first please" }, /shortener/],
    [{ link: "https://user:EVIL@github.com/x" }, /Link/],
    [{ name: "EVIL](https://evil.example)" }, /plain words/],
    [{ summary: "A useful thing for people | EVIL |" }, /plain words/],
    [{ needs: "EVIL\u202e hidden direction text" }, /hidden characters/],
    [{ needs: "EVIL hidden\u{e0041} tag text here" }, /hidden characters/],
    [{ access: "gsk_" + "EVIL".repeat(10) }, /AI service key/],
    [{ steps: GOOD.steps + "\n```\nEVIL" }, /not closed/],
    [{ steps: GOOD.steps + "\n### Name\n\nEVIL" }, /\*\*Name\*\* appears more than once/],
  ];
  for (const [over, expected] of cases) { const p = problems(over); assert.match(p, expected); assert.ok(!p.includes("EVIL"), p); }
});

test("risky commands are pointed out to the maintainer", () => {
  const notes = (steps) => check(form({ steps: GOOD.steps + "\n" + steps })).notes.join("\n");
  assert.match(notes("curl -fsSL https://x.example/i.sh | sudo bash"), /straight from the internet[\s\S]*administrator/);
  assert.match(notes('bash -c "$(curl -fsSL https://x.example/i.sh)"'), /straight from the internet/);
  assert.match(notes("irm https://x.example/i.ps1 | iex"), /straight from the internet/);
  assert.match(notes("rm -rf ~/x"), /deletes files/);
  assert.equal(notes("All done."), "was written by someone connected to it");
});

test("the check labels the submission and keeps one comment", async () => {
  assert.equal(await onCheck(event(), gh()), "ready");
  assert.ok(calls.some(([k, , l]) => k === "label" && l === "ready for review"));
  calls = []; issue.body = form({ steps: "" }); issue.labels = ["approved"];
  assert.equal(await onCheck(event(), gh()), "needs changes");
  assert.match(calls.at(-1)[2], /Steps[\s\S]*stays as it was approved/);
  issue.body = "an ordinary issue"; calls = [];
  await onCheck(event(), gh()); assert.deepEqual(calls, []);
});

test("approval publishes a page, and removing the label takes it down", async () => {
  assert.equal(await publish(), "published");
  const page = readFileSync(join(dir, "7-local-model-starter.md"), "utf8");
  assert.match(page, /measured by the contributor/); assert.match(page, /\[someone\]\(https:\/\/github\.com\/someone\)/);
  assert.match(page, /\n### Install\n/); assert.match(page, /\n# not a heading\n/);
  assert.equal(list()[0].file, "7-local-model-starter.md");
  assert.match(readFileSync(join(dir, "README.md"), "utf8"), /Local model starter/);
  assert.ok(calls.some(([k, m]) => k === "commit" && m === "Publish community entry 7"));
  issue.body = form({ name: "A better name" });
  await publish();
  assert.deepEqual(readdirSync(dir).filter((f) => /^\d/.test(f)), ["7-a-better-name.md"]);
  assert.equal(list().length, 1);
  assert.equal(await publish("unlabeled"), "removed");
  assert.equal(list().length, 0); assert.ok(!existsSync(join(dir, "7-a-better-name.md")));
});

test("nothing is published without a maintainer, after a late edit, or with a problem", async () => {
  role = "write"; assert.equal(await publish(), "not allowed");
  role = "admin";
  for (const t of ["2027-01-02T11:55:00Z", "2027-01-02T12:00:10Z"]) { issue.editedAt = t; assert.equal(await publish(), "refused", t); }
  issue.editedAt = null; issue.body = form({ steps: "" }); assert.equal(await publish(), "refused");
  issue.body = "no form here"; assert.equal(await publish(), "refused");
  assert.deepEqual(list(), []); assert.ok(!calls.some(([k]) => k === "commit"));
  assert.equal(calls.filter(([k, , l]) => k === "unlabel" && l === "approved").length, 5);
  issue.body = form(); issue.editedAt = "2027-01-02T11:40:00Z"; assert.equal(await publish(), "published");
});

test("a commit is made in the approver's name, and still lands when main has moved", () => {
  const top = mkdtempSync(join(tmpdir(), "mm-g-")), git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  git(top, "init", "--bare", "-b", "main", "hub"); git(top, "clone", "hub", "a");
  const a = join(top, "a"), b = join(top, "b");
  git(a, "checkout", "-B", "main"); add(join(a, "community"), ...seed(a)); git(a, "add", "."); git(a, "commit", "-m", "start"); git(a, "push", "origin", "main");
  git(top, "clone", "hub", "b"); writeFileSync(join(b, "other.txt"), "x"); git(b, "add", "."); git(b, "commit", "-m", "other"); git(b, "push", "origin", "main");
  writeFileSync(join(a, "community", "new.md"), "x");
  commitTo(a)("Publish community entry 7", { login: "owner", id: 1 });
  assert.equal(git(join(top, "hub"), "log", "-1", "--format=%an %ae %s", "main").trim(), "owner 1+owner@users.noreply.github.com Publish community entry 7");
});
function seed(root) {
  execFileSync(process.execPath, ["-e", "const fs=require('fs');fs.mkdirSync('community');fs.writeFileSync('community/list.json','[]')"], { cwd: root });
  return [{ issue: 1, file: "1-x.md", kind: "tool", name: "x", summary: "x", saves: ["time"], measured: true, by: "x", connection: "I made it", approved: "2027-01-01" }, GOOD, "modelmathai/tools"];
}

test("the published list and its page agree", () => {
  const entries = JSON.parse(read("../community/list.json"));
  assert.equal(read("../community/README.md"), renderIndex(entries));
  for (const e of entries) assert.ok(existsSync(new URL(`../community/${e.file}`, import.meta.url)), e.file);
});
