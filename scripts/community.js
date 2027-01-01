// Checks what people share through the "Share a tool or a lesson" form, and publishes it after approval.
// Runs in .github/workflows/community.yml and try.yml. Everything in a submission is untrusted text: this script
// never runs it or opens its links, and replies name the form's questions but never repeat the answers.
// Only the sandbox job in try.yml runs submitted commands, away from this script and its permissions.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findSecret } from "../src/util.js";

/** The form's questions, in order. The labels must match .github/ISSUE_TEMPLATE/share.yml. */
export const FIELDS = [
  { id: "kind", label: "What are you sharing?", options: ["A tool", "A lesson"] },
  { id: "name", label: "Name", min: 5, max: 60, line: true },
  { id: "summary", label: "What does it help people do?", min: 20, max: 240, line: true },
  { id: "link", label: "Link", max: 300, line: true, optional: true },
  { id: "license", label: "Open-source license", max: 40, line: true, optional: true },
  { id: "saves", label: "What does it save?", options: ["Time", "Cost", "Energy"], multiple: true },
  { id: "basis", label: "Is the saving measured?", options: ["I measured it", "It is an estimate"] },
  { id: "saving", label: "How much does it save?", min: 20, max: 1500 },
  { id: "needs", label: "What do people need first?", min: 10, max: 2000 },
  { id: "steps", label: "Steps", min: 80, max: 20000 },
  { id: "verify", label: "How do people check that it worked, and undo it?", min: 20, max: 3000 },
  { id: "access", label: "What can it read, change or send?", min: 5, max: 2000 },
  { id: "connection", label: "What is your connection to it?", options: ["I made it", "I work for or am paid by its maker", "I only use it"] },
  { id: "agree", label: "Please confirm", boxes: 3 },
];
const APPROVED = "approved", TRY = "try it", READY = "ready for review", CHANGES = "needs changes";
const SETTLE_MINUTES = 10;
const MARK = "<!-- modelmath-community-check -->";
// Control, zero-width and direction characters can hide text from the person who approves it.
const HIDDEN = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u00ad\u061c\u115f\u1160\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e007f}]/u;
const SHORT_LINKS = /^(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|ow\.ly|buff\.ly|rebrand\.ly|cutt\.ly|shorturl\.at|rb\.gy|tiny\.cc)$/i;
const LOOK_CLOSER = [
  ["runs a script straight from the internet", /\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\n]*\|\s*(?:sudo\s+)?(?:\w*sh|python\d?|node|perl|ruby|iex|invoke-expression)\b|\b(?:ba|z)?sh\s+(?:-c\s+["']?\$|<)\(\s*(?:curl|wget)|\biex\b[^\n]*(?:irm|iwr|http)/i],
  ["asks for administrator rights", /\bsudo\b|\brunas\b|as administrator/i],
  ["deletes files", /\brm\s+-\w*[rf]|\bremove-item\b|\bdel\s+\/|\brmdir\s+\/s/i],
  ["turns off a protection", /--no-verify|--insecure|\bxattr\b|spctl|set-executionpolicy|disable[^\n]{0,30}(?:firewall|antivirus|defender|gatekeeper)|dangerously/i],
  ["contains encoded text", /\bbase64\b|[A-Za-z0-9+/]{120,}/i],
  ["mentions a key or token that people must enter", /api[_ -]?key|access[_ -]?token|\bpassword\b/i],
];

/** Splits an issue made by the form. A question that appears twice is an error, so an answer cannot replace another one. */
export function parse(body) {
  const labels = new Map(FIELDS.map((f) => [`### ${f.label}`, f.id]));
  const found = {}, repeated = [];
  let id = null;
  for (const line of String(body ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    const next = labels.get(line.trimEnd());
    if (next) { if (next in found) repeated.push(next); else found[next] = []; id = next; }
    else if (id) found[id].push(line);
  }
  const answers = {};
  for (const f of FIELDS) { const t = (found[f.id] ?? []).join("\n").trim(); answers[f.id] = t === "_No response_" ? "" : t; }
  return { answers, repeated };
}
export const isSubmission = (body) => parse(body).answers.kind !== "";

const isFence = (l) => /^\s*(?:```|~~~)/.test(l);
/** The text with code removed, for rules that are only about what the page shows as text and links. */
function prose(text) {
  let code = false;
  return text.split("\n").filter((l) => { if (isFence(l)) { code = !code; return false; } return !code; }).join("\n").replace(/`[^`\n]*`/g, "");
}
function badLink(raw) {
  let u; try { u = new URL(raw); } catch { return true; }
  if (u.protocol === "http:" && /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) return false;
  return u.protocol !== "https:" || !!u.username || !!u.password || SHORT_LINKS.test(u.hostname);
}

/** problems stop a submission. notes tell the maintainer where to look closer. */
export function check(body) {
  const { answers: a, repeated } = parse(body);
  const problems = [], notes = [];
  const bad = (f, why) => problems.push(`**${f.label}** ${why}`);
  for (const f of FIELDS) {
    const t = a[f.id];
    if (repeated.includes(f.id)) { bad(f, "appears more than once as a heading. Rename that heading in your text."); continue; }
    if (f.boxes) {
      const lines = t.split("\n").filter((l) => /^\s*- \[/.test(l));
      if (lines.length !== f.boxes || !lines.every((l) => /^\s*- \[x\]/i.test(l))) bad(f, "needs every box ticked.");
      continue;
    }
    if (!t) { if (!f.optional) bad(f, "has no answer."); continue; }
    if (f.options) {
      const picked = f.multiple ? t.split(", ") : [t];
      if (!picked.every((p) => f.options.includes(p)) || new Set(picked).size !== picked.length) bad(f, "must be one of the form's choices.");
      continue;
    }
    if (f.min && t.length < f.min) bad(f, `is too short to help a newcomer. Write at least ${f.min} characters.`);
    if (t.length > f.max) bad(f, `is over ${f.max} characters.`);
    if (HIDDEN.test(t)) bad(f, "contains hidden characters. Type it again, or paste it as plain text.");
    const secret = findSecret(t);
    if (secret) bad(f, `seems to contain ${secret}. Remove it, and delete that key at the service, because this page is public.`);
    if (f.line) {
      if (t.includes("\n")) bad(f, "must be one paragraph, with no line breaks.");
      if (f.id !== "link" && /[<>[\]`|\\]|https?:/i.test(t)) bad(f, "must be plain words, with no links or formatting.");
      continue;
    }
    if (t.split("\n").filter(isFence).length % 2) bad(f, "has a code block that is not closed.");
    const words = prose(t);
    if (/<(?!https:\/\/)[a-z!/?]/i.test(words)) bad(f, "contains HTML. Use Markdown, and put words such as `<name>` between backticks.");
    if (/!\[/.test(words)) bad(f, "contains an image. Use a link instead.");
    const urls = [...t.matchAll(/\bhttps?:\/\/[^\s<>"'`)\]]+/gi)].map((m) => m[0]);
    const targets = [...words.matchAll(/\]\(\s*<?([^\s)>]*)/g), ...words.matchAll(/^\s*\[[^\]]+\]:\s*<?([^\s>]*)/gm)].map((m) => m[1]);
    if ([...urls, ...targets].some(badLink)) bad(f, "has a link that is not a full https:// address, or that uses a link shortener.");
  }
  if (a.link && badLink(a.link)) bad(FIELDS.find((f) => f.id === "link"), "must be one full https:// address, not a link shortener.");
  if (a.kind === "A tool") {
    if (!a.link) bad(FIELDS.find((f) => f.id === "link"), "is needed for a tool, so that people can read its source code.");
    if (!a.license) bad(FIELDS.find((f) => f.id === "license"), "is needed for a tool.");
  }
  const text = ["needs", "steps", "verify"].map((k) => a[k]).join("\n");
  for (const [what, re] of LOOK_CLOSER) if (re.test(text)) notes.push(what);
  if (a.connection && a.connection !== "I only use it") notes.push("was written by someone connected to it");
  return { answers: a, problems, notes };
}

/** The commands in blocks marked sh or bash, from the steps and then the check-and-undo answer. */
export function commandsIn(a) {
  const out = [];
  for (const text of [a.steps, a.verify]) {
    let fence = null;
    for (const line of text.split("\n")) {
      const m = line.match(/^(\s*)(```+|~~~+)\s*(\S*)\s*$/);
      if (!fence && m) fence = { mark: m[2], indent: m[1].length, take: /^(?:sh|bash|shell)$/i.test(m[3]) };
      else if (fence && m && !m[3] && m[2].startsWith(fence.mark)) fence = null;
      else if (fence?.take) out.push(line.slice(Math.min(fence.indent, line.search(/\S|$/))));
    }
  }
  return out.join("\n").trim();
}

const plain = (s) => s.replace(/[\\`*_{}[\]<>()#+!|~$&@:]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Keeps a contributor's headings below the page's own. */
function body(text) {
  let code = false;
  return text.split("\n").map((l) => { if (isFence(l)) code = !code; return code ? l : l.replace(/^(\s{0,3})#{1,2}(?=\s)/, "$1###"); }).join("\n");
}
export function toEntry(a, { number, login, date }) {
  const slug = a.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "");
  return {
    issue: number, file: `${[number, slug].filter(Boolean).join("-")}.md`, kind: a.kind === "A tool" ? "tool" : "lesson",
    name: a.name, summary: a.summary, saves: a.saves.toLowerCase().split(", "), measured: a.basis === "I measured it",
    link: a.link || null, license: a.license || null, by: login, connection: a.connection, approved: date,
  };
}
export function renderPage(e, a, repo) {
  return `# ${plain(e.name)}

${plain(e.summary)}

| | |
| --- | --- |
| Kind | ${e.kind === "tool" ? "Tool" : "Lesson"} |
| Saves | ${e.saves.join(", ")} (${e.measured ? "measured by the contributor" : "the contributor's estimate"}) |
${e.link ? `| ${e.kind === "tool" ? "Source code" : "Original"} | <${new URL(e.link).href.replace(/\|/g, "%7C")}> |\n` : ""}${e.license ? `| License of the tool | ${plain(e.license)} |\n` : ""}| Shared by | [${e.by}](https://github.com/${e.by}), who says: "${e.connection}" |
| Approved | ${e.approved}, from [submission ${e.issue}](https://github.com/${repo}/issues/${e.issue}) |

> Written by a contributor and read by a maintainer before it was listed. ModelMath has not measured the saving and does not maintain or guarantee what is described here. Read commands before you run them.

## How much it saves

${body(a.saving)}

## What you need first

${body(a.needs)}

## What it can read, change or send

${body(a.access)}

## Steps

${body(a.steps)}

## Check that it worked, and undo it

${body(a.verify)}
`;
}
export function renderIndex(list) {
  const table = (kind) => {
    const rows = list.filter((e) => e.kind === kind);
    return rows.length ? `| Name | What it helps you do | Saves | Shared by |\n| --- | --- | --- | --- |\n${rows.map((e) => `| [${plain(e.name)}](${e.file}) | ${plain(e.summary)} | ${e.saves.join(", ")}${e.measured ? "" : " (estimate)"} | [${e.by}](https://github.com/${e.by}) |`).join("\n")}` : "Nothing here yet.";
  };
  return `# Shared by the community

Tools and lessons that help you set up something with AI and save time, cost or energy. Each was read by a maintainer before it was listed. Savings are the contributor's own numbers.

**[Share yours](https://github.com/modelmathai/tools/issues/new?template=share.yml)**, or [see how it works](../CONTRIBUTING.md).

## Tools

${table("tool")}

## Lessons

${table("lesson")}

This page is made by \`scripts/community.js\`. Do not edit it by hand.
`;
}
const readList = (dir) => JSON.parse(readFileSync(join(dir, "list.json"), "utf8"));
function writeList(dir, list) {
  writeFileSync(join(dir, "list.json"), JSON.stringify(list, null, 2) + "\n");
  writeFileSync(join(dir, "README.md"), renderIndex(list));
}
export function remove(dir, number) {
  for (const f of readdirSync(dir)) if (f.startsWith(`${number}-`) || f === `${number}.md`) rmSync(join(dir, f));
  writeList(dir, readList(dir).filter((e) => e.issue !== number));
}
export function add(dir, entry, answers, repo) {
  mkdirSync(dir, { recursive: true });
  remove(dir, entry.issue);
  writeFileSync(join(dir, entry.file), renderPage(entry, answers, repo));
  writeList(dir, [entry, ...readList(dir)]);
}

// ---------- GitHub ----------
function github(env = process.env) {
  const api = env.GITHUB_API_URL || "https://api.github.com", repo = env.GITHUB_REPOSITORY;
  const call = async (method, path, data, ok404 = false) => {
    const r = await fetch(api + path, { method, headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "modelmath-community" }, body: data && JSON.stringify(data) });
    if (r.status === 404 && ok404) return null;
    if (!r.ok) throw new Error(`GitHub answered ${r.status} to ${method} ${path}`);
    return r.status === 204 ? null : r.json();
  };
  const issue = (n) => `/repos/${repo}/issues/${n}`;
  return {
    repo,
    async read(n) {
      const [owner, name] = repo.split("/");
      const r = await call("POST", "/graphql", { query: "query($owner:String!,$name:String!,$n:Int!){repository(owner:$owner,name:$name){issue(number:$n){body lastEditedAt author{login} labels(first:50){nodes{name}}}}}", variables: { owner, name, n } });
      const i = r.data?.repository?.issue;
      if (!i) throw new Error("GitHub did not return the issue.");
      return { body: i.body, editedAt: i.lastEditedAt, login: i.author?.login ?? "ghost", labels: i.labels.nodes.map((l) => l.name) };
    },
    role: async (login) => (await call("GET", `/repos/${repo}/collaborators/${encodeURIComponent(login)}/permission`, null, true))?.role_name ?? "none",
    label: (n, name) => call("POST", `${issue(n)}/labels`, { labels: [name] }),
    unlabel: (n, name) => call("DELETE", `${issue(n)}/labels/${encodeURIComponent(name)}`, null, true),
    say: (n, text) => call("POST", `${issue(n)}/comments`, { body: text }),
    jobs: async (run) => (await call("GET", `/repos/${repo}/actions/runs/${run}/jobs?per_page=100`)).jobs,
    close: (n) => call("PATCH", issue(n), { state: "closed", state_reason: "completed" }),
    async report(n, text) { // One comment that is kept up to date, so that edits do not fill the page.
      const mine = (await call("GET", `${issue(n)}/comments?per_page=100`)).find((c) => c.user?.login === "github-actions[bot]" && c.body?.startsWith(MARK));
      return mine ? call("PATCH", `/repos/${repo}/issues/comments/${mine.id}`, { body: `${MARK}\n${text}` }) : call("POST", `${issue(n)}/comments`, { body: `${MARK}\n${text}` });
    },
  };
}
const bullets = (list) => list.map((s) => `- ${s}`).join("\n");

export async function onCheck(event, gh) {
  const n = event.issue.number, { body: text, labels } = await gh.read(n);
  if (!isSubmission(text)) return "not a submission";
  const { problems, notes } = check(text);
  const live = labels.includes(APPROVED) ? "\n\nThis was already approved. The published page stays as it was approved until a maintainer removes the `approved` label and adds it again." : "";
  if (problems.length) {
    await gh.unlabel(n, READY); await gh.label(n, CHANGES);
    await gh.report(n, `Thank you for sharing this. Please edit your submission above to fix the following. The check then runs again.\n\n${bullets(problems)}${live}`);
    return "needs changes";
  }
  await gh.unlabel(n, CHANGES); await gh.label(n, READY);
  await gh.report(n, `Thank you. The automatic check found nothing to fix, and a maintainer will read it next.${notes.length ? `\n\nFor the maintainer, this submission:\n\n${bullets(notes)}` : ""}\n\nThe check reads only the text. It does not open links or run anything.${live}`);
  return "ready";
}

/** Returns the commands for the sandbox, or null when there is nothing to run. */
export async function onTry(event, gh) {
  const n = event.issue.number, stop = async (why) => { await gh.unlabel(n, TRY); await gh.say(n, why); return null; };
  if (!["admin", "maintain"].includes(await gh.role(event.sender.login))) return stop("Only a maintainer of this repository can start a test.");
  const { body: text } = await gh.read(n);
  if (!isSubmission(text)) return stop("Not tested. This issue was not made with the \"Share a tool or a lesson\" form.");
  const { answers, problems } = check(text);
  if (problems.length) return stop("Not tested. Please fix what the automatic check found first.");
  const commands = commandsIn(answers);
  return commands || stop("There is nothing to test automatically, because no commands are marked with ```sh. A maintainer needs to follow the steps by hand.");
}
export async function onReport(event, gh, run) {
  const n = event.issue.number, jobs = await gh.jobs(run);
  const result = (name) => {
    const c = jobs.find((j) => j.name === name)?.conclusion;
    return `- **${name}:** ${c === "success" ? "every command finished without an error" : c === "failure" ? "a command failed" : "did not finish, or took over 20 minutes"}`;
  };
  await gh.unlabel(n, TRY);
  await gh.say(n, `The commands were tried on new, temporary computers:\n\n${result("Linux")}\n${result("Mac")}\n\n[See what each one printed](https://github.com/${gh.repo}/actions/runs/${run}). This shows only whether the commands ran. It does not show that the tool is safe or that the saving is right. A failure can be expected if the steps need a key, a graphics card or an answer from a person.`);
}

export async function onPublish(event, gh, { dir, commit, now = new Date() }) {
  const n = event.issue.number, adding = event.action === "labeled";
  const { body: text, editedAt, login } = await gh.read(n);
  if (!["admin", "maintain"].includes(await gh.role(event.sender.login))) {
    if (adding) { await gh.unlabel(n, APPROVED); await gh.say(n, "Only a maintainer of this repository can approve a submission."); }
    return "not allowed";
  }
  if (!adding) {
    if (!readList(dir).some((e) => e.issue === n)) return "not listed";
    remove(dir, n); commit(`Remove community entry ${n}`, event.sender);
    await gh.say(n, "The `approved` label was removed, so this is no longer in the community list.");
    return "removed";
  }
  const refuse = async (why) => { await gh.unlabel(n, APPROVED); await gh.say(n, `Not published. ${why}`); return "refused"; };
  if (!isSubmission(text)) return refuse("This issue was not made with the \"Share a tool or a lesson\" form.");
  // Stops an edit that lands just before or after the approval from being published unread.
  const labeledAt = new Date(event.issue.updated_at);
  if (editedAt && new Date(editedAt) > labeledAt - SETTLE_MINUTES * 60_000) return refuse(`The text was edited less than ${SETTLE_MINUTES} minutes before it was approved, or after. Reload the page, read it again, wait ${SETTLE_MINUTES} minutes after the last edit, and add the label again.`);
  const { answers, problems } = check(text);
  if (problems.length) return refuse(`The automatic check found something to fix:\n\n${bullets(problems)}`);
  if (!/^[A-Za-z0-9-]{1,39}$/.test(login)) return refuse("The contributor's GitHub account could not be read.");
  const entry = toEntry(answers, { number: n, login, date: now.toISOString().slice(0, 10) });
  add(dir, entry, answers, gh.repo);
  try { commit(`Publish community entry ${n}`, event.sender); }
  catch (e) { await refuse("The page could not be saved to the repository. See the Actions tab."); throw e; }
  await gh.unlabel(n, READY); await gh.unlabel(n, CHANGES);
  // GitHub emails this to the contributor, so nobody has to share an address.
  await gh.say(n, `Thank you for your contribution, @${login}! Your ${entry.kind} is approved and published, with your name on it:\n\nhttps://github.com/${gh.repo}/blob/main/community/${entry.file}\n\nIt can now help other people save ${entry.saves.join(", ").replace(/, (\w+)$/, " and $1")}. To change it later, edit your submission above and leave a comment.`);
  await gh.close(n);
  return "published";
}

/** Commits as the maintainer who changed the label. The message holds no submitted text. */
export function commitTo(root) {
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
  return (message, { login, id }) => {
    git("add", "--all", "community");
    if (!git("status", "--porcelain", "community").trim()) return;
    git("-c", `user.name=${login}`, "-c", `user.email=${id}+${login}@users.noreply.github.com`, "commit", "--quiet", "-m", message);
    for (let tries = 1; ; tries++) {
      try { git("push", "--quiet", "origin", "HEAD:main"); return; }
      catch (e) { if (tries === 3) throw e; git("-c", `user.name=${login}`, "-c", `user.email=${id}+${login}@users.noreply.github.com`, "pull", "--quiet", "--rebase", "origin", "main"); }
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL("..", import.meta.url)), dir = join(root, "community");
  const command = process.argv[2];
  if (command === "list") writeList(dir, readList(dir));
  else if (command === "check" || command === "publish") {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
    console.log(command === "check" ? await onCheck(event, github()) : await onPublish(event, github(), { dir, commit: commitTo(root) }));
  } else if (command === "try") {
    const commands = await onTry(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")), github());
    const end = randomUUID(); // A random end mark, so the commands cannot add outputs of their own.
    appendFileSync(process.env.GITHUB_OUTPUT, commands ? `ready=true\ncommands<<${end}\n${commands}\n${end}\n` : "ready=false\n");
  } else if (command === "report") {
    await onReport(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")), github(), process.env.GITHUB_RUN_ID);
  } else { console.error("Use: node scripts/community.js check | publish | try | report | list"); process.exitCode = 1; }
}
