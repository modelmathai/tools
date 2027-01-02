import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, extname, join } from "node:path";
import { UserError } from "./util.js";

/** The full path of a program on the PATH, or null. */
export function findProgram(cmd, { platform = process.platform, env = process.env, exists = existsSync } = {}) {
  const exts = platform === "win32" && !extname(cmd) ? (env.PATHEXT || ".EXE;.CMD;.BAT").split(";").filter(Boolean) : [""];
  const dirs = /[\\/]/.test(cmd) ? [""] : (env.PATH || env.Path || "").split(delimiter).filter(Boolean);
  return dirs.flatMap((d) => exts.map((e) => (d ? join(d, cmd + e) : cmd + e))).find((f) => exists(f)) ?? null;
}

/** Windows starts .cmd files (npm tools) through cmd.exe, which needs careful quoting. Everything else runs directly, with no shell. */
export function launchPlan(cmd, args, { platform = process.platform, env = process.env, exists = existsSync } = {}) {
  if (platform !== "win32") return { cmd, args, options: {} };
  const found = findProgram(cmd, { platform, env, exists });
  if (!found || !/\.(cmd|bat)$/i.test(found)) return { cmd: found ?? cmd, args, options: {} };
  if ([found, ...args].some((a) => /["%\r\n]/.test(a))) throw new UserError(`On Windows, the words after ${cmd} cannot contain " or %.`);
  const line = [found, ...args].map((a) => `"${a}"`).join(" ");
  return { cmd: env.ComSpec || "cmd.exe", args: ["/d", "/s", "/v:off", "/c", `"${line}"`], options: { windowsVerbatimArguments: true } };
}

export function runProgram(cmd, args, env) {
  const p = launchPlan(cmd, args, { env });
  return new Promise((resolve, reject) => {
    const child = spawn(p.cmd, p.args, { stdio: "inherit", env, ...p.options });
    const ignore = () => {}; // Ctrl+C goes to the program, which decides what to do with it.
    process.on("SIGINT", ignore);
    child.on("error", (e) => { process.off("SIGINT", ignore); reject(new UserError(e.code === "ENOENT" ? `"${cmd}" is not installed, or is not on your PATH.` : `Could not start "${cmd}": ${e.message}`)); });
    child.on("exit", (code, signal) => { process.off("SIGINT", ignore); resolve(code ?? (signal ? 1 : 0)); });
  });
}

export function git(args) {
  const r = spawnSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error?.code === "ENOENT") throw new UserError("Git is not installed.");
  if (r.status !== 0) throw new UserError(r.stderr?.trim() || "Git could not read the changes here.");
  return r.stdout;
}

export function copyText(text, platform = process.platform) {
  const tools = platform === "darwin" ? [["pbcopy", []]] : platform === "win32" ? [["clip", []]] : [["wl-copy", []], ["xclip", ["-selection", "clipboard"]], ["xsel", ["-ib"]]];
  return tools.some(([c, a]) => spawnSync(c, a, { input: text, stdio: ["pipe", "ignore", "ignore"], timeout: 5000 }).status === 0);
}

/** Opens a web page in the person's browser. False when there is no browser to open, such as on a server. */
export function openPage(url, platform = process.platform) {
  // rundll32 takes the address as it is. "start" would go through cmd.exe, which reads & as the end of the command.
  const [cmd, args] = platform === "darwin" ? ["open", [url]] : platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  if (platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false;
  if (!findProgram(cmd)) return false;
  const child = spawn(cmd, args, { stdio: "ignore", detached: true });
  child.on("error", () => {});
  child.unref();
  return true;
}
