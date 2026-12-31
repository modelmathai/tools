// `modelmath plan`: turns the plan file that the website saves into the same estimate, and into its PDF and Excel files.
// The site works out the plan, so the page and this command cannot give different numbers.
import { existsSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { makePdf, makeXlsx, pdfCanWrite, tokens } from "../data/plan-files.js";
import { siteJson, SITE } from "./api.js";
import { money } from "./cost.js";
import { clean, UserError } from "./util.js";

const FORMAT = "modelmath-team-plan", VERSION = 1;
export const EXAMPLE = {
  format: FORMAT, version: VERSION, name: "Example team",
  plan: {
    kind: "software", team_name: "Example team",
    roles: [{ role: "backend", count: 4, intensity: "normal" }, { role: "frontend", count: 2, intensity: "normal" }, { role: "qa", count: 1, intensity: "light" }],
    tools: ["claude-code"], budget_usd_per_month: 1000, safety: { data: "internal", agent: "branch" },
  },
};

/** The answers inside a plan file. */
export function readPlan(text, name) {
  let file;
  try { file = JSON.parse(text.replace(/^\ufeff/, "")); } catch (e) { throw new UserError(`${name} is not valid JSON. ${clean(e.message)}`); }
  if (file?.format !== FORMAT || !Array.isArray(file.plan?.roles)) throw new UserError(`${name} is not a ModelMath plan file. Save one at ${SITE}/blueprint, or start from: modelmath plan --example`);
  if (!(file.version <= VERSION)) throw new UserError(`${name} was made with a newer version. Update this command: npm install -g github:modelmath-io/tools`);
  return file.plan;
}

const list = (x) => (Array.isArray(x) ? x : []);
const ids = (x) => (Array.isArray(x) ? x.map((t) => t.id) : x ? Object.keys(x) : null);
/** The site skips names it does not know, which would give a lower cost without saying why. So check them first. */
export function checkPlan(plan, options) {
  const newer = !options.assistants && (list(plan.assistants).length || (plan.kind && plan.kind !== "software") || plan.roles.some((r) => r?.label || (r?.assistant && r.assistant !== "none")));
  if (newer) throw new UserError(`This plan uses team types, your own groups or assistants with seats, which ${SITE} cannot work out yet. Software teams work now.`);
  const wrong = [];
  const check = (what, names, known) => { for (const n of names) if (known && !known.includes(n)) wrong.push(`${what} "${clean(n)}". Choose from: ${known.join(", ")}`); };
  plan.roles.forEach((r, i) => {
    if (!r || typeof r.role !== "string") { wrong.push(`group ${i + 1}, which has no "role"`); return; }
    if (!(typeof r.count === "number" && r.count >= 0)) wrong.push(`the number of people in "${clean(r.role)}"`);
    if (!r.label) check("the group", [r.role], ids(options.roles));
    check("the work", [...list(r.work), ...Object.keys(r.per_day ?? {})], ids(options.work));
    if (r.assistant && r.assistant !== "none") check("the assistant", [r.assistant], ids(options.assistants));
    if (r.intensity != null) check("the intensity", [r.intensity], ["light", "normal", "heavy"]);
  });
  check("the tool", list(plan.tools), ids(options.tools));
  check("the assistant", list(plan.assistants), ids(options.assistants));
  if (plan.kind) check("the kind of team", [plan.kind], ids(options.kinds));
  if (wrong.length) throw new UserError(`The plan file has something ${SITE} does not know:\n${[...new Set(wrong)].map((w) => `  ${w}`).join("\n")}`);
}

/** Models named in the file that the plan could not use, so a suggestion took their place. */
export function replaced(plan, bp) {
  const groups = plan.roles.filter((r) => r.count > 0), out = [];
  groups.forEach((g, i) => {
    for (const [job, id] of Object.entries(g.models ?? {})) {
      const j = bp.roles[i]?.jobs?.find((x) => x.job === job);
      if (j?.model && j.model.id !== id) out.push(`${bp.roles[i].label}: ${j.model.name} instead of ${id}`);
    }
  });
  return out.map(clean);
}

function render(bp) {
  const s = bp.summary, L = [];
  L.push(`Team AI plan: ${bp.team_name}`, "");
  const row = (k, v) => L.push(`  ${k.padEnd(20)}${v}`);
  row("Cost a month", money(s.monthly_usd)); row("Cost a year", money(s.yearly_usd ?? s.monthly_usd * 12));
  row("People", bp.team_size); row("Cost a person", `${money(s.per_person_usd)} a month`);
  if (s.budget_usd != null) row("Budget", s.within_budget ? `within ${money(s.budget_usd)}` : `${money(s.monthly_usd - s.budget_usd)} over ${money(s.budget_usd)}`);
  if (s.tokens_in != null) row("Tokens a month", `${tokens(s.tokens_in)} in, ${tokens(s.tokens_out)} out`);
  L.push("", "By group");
  for (const r of bp.roles) {
    L.push(`  ${r.label}, ${r.count} ${r.count === 1 ? "person" : "people"}: ${money(r.total_usd)} a month${r.seat ? `, including ${r.seat.label} at ${money(r.seat.usd)} each` : ""}`);
    const jobs = new Map();
    for (const j of r.jobs ?? []) if (j.model) jobs.set(j.model.name, [...(jobs.get(j.model.name) ?? []), j.label]);
    for (const [m, work] of jobs) L.push(`      ${m}: ${work.join(", ")}`);
  }
  if (bp.scenarios?.length > 1) { L.push("", "Ways to go"); for (const x of bp.scenarios) L.push(`  ${x.label.padEnd(20)}${money(x.monthly_usd).padEnd(12)}${x.note}`); }
  L.push("", "What this assumes", ...bp.assumptions.map((a) => `  ${a}`));
  return clean(L.join("\n"));
}

/** `read` gives the text of a file, or of the pipe for "-". Returns the text to print and the notes to show beside it. */
export async function plan(path, o, read) {
  if (o.example) return { text: JSON.stringify(EXAMPLE, null, 2), notes: [] };
  if (!path) throw new UserError(`Name a plan file, such as: modelmath plan my-team.json\nSave one at ${SITE}/blueprint, or start from: modelmath plan --example`);
  const answers = readPlan(await read(path), path === "-" ? "The piped text" : path);
  const stem = path === "-" ? "ai-plan" : basename(path).replace(/\.json$/i, "");
  const files = [o.pdf && `${stem}.pdf`, o.excel && `${stem}.xlsx`].filter(Boolean);
  const there = files.filter((f) => existsSync(f));
  if (there.length && !o.force) throw new UserError(`There is already a ${there.join(" and a ")} here. Add --force to replace it.`);

  checkPlan(answers, await siteJson("/api/blueprint/options"));
  const { access, files: _, ...bp } = await siteJson("/api/blueprint", answers); // `files` are config files, which the site gives only after sign-in
  const notes = replaced(answers, bp).map((x) => `A model in your file is not available for this plan now. ${x}`);
  if (files.length) {
    if (!bp.setup?.guides || bp.roles.some((r) => r.seats_usd == null)) throw new UserError(`${SITE} does not send everything the PDF and Excel files need yet. Leave out --pdf and --excel, or download them at ${SITE}/blueprint`);
    if (o.pdf) {
      const ok = pdfCanWrite(bp.team_name);
      if (!ok) notes.push('The PDF cannot show the letters in the team name, so it says "Our team". The website can.');
      writeFileSync(`${stem}.pdf`, makePdf(ok ? bp : { ...bp, team_name: "Our team" }));
    }
    if (o.excel) writeFileSync(`${stem}.xlsx`, makeXlsx(bp));
    notes.push(`Saved ${files.join(" and ")}.${o.excel ? " Change any yellow cell in Excel and the totals update." : ""}`);
  }
  return { text: o.json ? JSON.stringify(bp, null, 2) : render(bp), notes };
}
