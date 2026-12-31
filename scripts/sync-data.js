// Copies the shared data and calculations from the ModelMath site, which is where they are maintained.
//   node scripts/sync-data.js ../modelmath/public          copy them here
//   node scripts/sync-data.js ../modelmath/public --check  only report a difference
import { copyFileSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** Services and limits, rental prices, how costs are worked out, and the PDF and Excel files of a plan. */
const FILES = ["free-data.js", "cloud-data.js", "open-math.js", "plan-files.js"];

const [arg, flag] = process.argv.slice(2);
if (!arg) { console.error("Name the site's folder, such as ../modelmath/public"); process.exit(1); }
const from = statSync(arg).isDirectory() ? arg : dirname(arg);
const here = (f) => new URL(`../data/${f}`, import.meta.url);
const changed = FILES.filter((f) => readFileSync(join(from, f), "utf8") !== readFileSync(here(f), "utf8"));
if (!changed.length) { console.log("Already the same."); process.exit(0); }
if (flag === "--check") { console.error(`Different on the site: ${changed.join(", ")}. Run this again without --check.`); process.exit(1); }
const site = await import(pathToFileURL(resolve(from, "free-data.js")).href);
if (!site.SERVICES?.length) throw new Error("That folder has no service list.");
for (const f of changed) copyFileSync(join(from, f), here(f));
const { render, renderCoding, renderKeys } = await import("./build-list.js");
writeFileSync(new URL("../docs/OPTIONS.md", import.meta.url), render());
writeFileSync(new URL("../docs/CODING.md", import.meta.url), renderCoding());
writeFileSync(new URL("../docs/KEYS.md", import.meta.url), renderKeys());
console.log(`Copied ${changed.join(", ")}, and the pages in docs are updated. Run npm test before you commit.`);
