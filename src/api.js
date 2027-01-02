// The only file that uses the network. It talks to the service the person chose and, for costs and team plans, to the ModelMath site.
// A key is only ever sent to the service it belongs to, never to the site.
import { clean, UserError } from "./util.js";

const headers = (conn) => ({ Authorization: `Bearer ${conn.key}`, "Content-Type": "application/json" });

/** The service's own words for an error, whichever of the common shapes it uses. The key is removed if it is echoed back. */
function errorText(raw, key) {
  let text = raw;
  try {
    let j = JSON.parse(raw);
    if (Array.isArray(j)) j = j[0];
    text = j?.error?.message ?? j?.errors?.[0]?.message ?? j?.detail ?? j?.message ?? j?.error ?? raw;
    if (typeof text !== "string") text = JSON.stringify(text);
  } catch { /* not JSON */ }
  return clean(text).split(key).join("[your key]").replace(/\s+/g, " ").trim().slice(0, 300);
}

export function explain(status, text, { svc, model }) {
  const said = text ? `\n${svc.name} said: ${text}` : "";
  const err = (message, kind) => new UserError(message + said, { kind });
  if (status === 401 || (status === 400 && /api.?key/i.test(text))) return err(`${svc.name} did not accept your key. Run: modelmath setup ${svc.id}`, "key");
  if (status === 402) return err(`${svc.name} wants payment for this request. Nothing was charged. Try another service: modelmath list`, "paid");
  if (status === 403) return err(`${svc.name} refused the request. The key may lack permission, or the service may not be offered in your country.`, "key");
  if (status === 404) return err(svc.local ? `The model ${model} is not on this computer yet. Run: ollama pull ${model}` : `${svc.name} does not offer ${model} right now. Run: modelmath models ${svc.id}`, "model");
  if (status === 413) return err(`That is too much text for ${svc.name}'s free limit. Send a smaller piece.`, "size");
  if (status === 429) return err(`You have reached ${svc.name}'s free limit (${svc.limit.toLowerCase()}). Wait a little, or use another service: modelmath list`, "limit");
  if (status >= 500) return err(`${svc.name} is having trouble (error ${status}). Try again in a minute.`, "service");
  return err(`${svc.name} could not handle the request (error ${status}).`, "other");
}

async function call(conn, path, init, timeoutMs) {
  const { svc } = conn, ctl = new AbortController();
  let timer;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), timeoutMs); };
  const wrap = (e) => {
    if (e instanceof UserError) return e;
    if (ctl.signal.aborted) return new UserError(`${svc.name} did not answer in ${Math.round(timeoutMs / 1000)} seconds. Try again, or use a smaller model.`, { kind: "network" });
    if (svc.local) return new UserError(`Ollama is not running on this computer. Open the Ollama app, or run: ollama serve\nTo install it: ${svc.keyUrl}`, { kind: "network" });
    return new UserError(`Could not reach ${svc.name}. Check your internet connection. (${clean(e.cause?.code || e.message)})`, { kind: "network" });
  };
  alive();
  try {
    // A redirect is refused, so the key is only ever sent to the address in the service list.
    const res = await fetch(conn.base + path, { ...init, headers: headers(conn), redirect: "error", signal: ctl.signal });
    if (!res.ok) throw explain(res.status, errorText(await res.text(), conn.key), conn);
    return { res, alive, wrap, done: () => clearTimeout(timer) };
  } catch (e) { clearTimeout(timer); throw wrap(e); }
}

/** Yields the answer piece by piece. Returns the finish reason. */
export async function* chat(conn, messages, { timeoutMs = conn.svc.local ? 600_000 : 120_000 } = {}) {
  const { res, alive, wrap, done } = await call(conn, "/chat/completions", { method: "POST", body: JSON.stringify({ model: conn.model, messages, stream: true }) }, timeoutMs);
  let finish = null, buf = "";
  const read = function* (json) {
    if (json.error) throw explain(Number(json.error.code) || 500, errorText(JSON.stringify(json), conn.key), conn);
    const c = json.choices?.[0];
    if (c?.finish_reason) finish = c.finish_reason;
    const text = c?.delta?.content ?? c?.message?.content;
    if (text) yield text;
  };
  const parse = (s) => { try { return JSON.parse(s); } catch { throw new UserError(`${conn.svc.name} sent an answer that could not be read. Try again.`, { kind: "service" }); } };
  try {
    if (!/event-stream/.test(res.headers.get("content-type") ?? "")) { yield* read(parse(await res.text())); return finish; }
    const dec = new TextDecoder();
    for await (const chunk of res.body) {
      alive();
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue; // comments and keep-alives
        const data = line.slice(5).trim();
        if (data === "[DONE]") return finish;
        if (data) yield* read(parse(data));
      }
    }
    if (buf.startsWith("data:") && buf.slice(5).trim() !== "[DONE]") yield* read(parse(buf.slice(5)));
    if (!finish) throw new UserError(`The connection to ${conn.svc.name} ended before the answer was complete.`, { kind: "network" });
    return finish;
  } catch (e) { throw wrap(e); } finally { done(); }
}

/** What OpenRouter says about the key: its spending limit and what is left. */
export async function keyInfo(conn) {
  const { res, wrap, done } = await call(conn, "/key", { method: "GET" }, 30_000);
  try { return (await res.json()).data ?? {}; } catch (e) { throw wrap(e); } finally { done(); }
}

export async function listModels(conn, { all = false } = {}) {
  const { res, wrap, done } = await call(conn, "/models", { method: "GET" }, 30_000);
  try {
    const ids = ((await res.json()).data ?? []).map((m) => clean(m.id).replace(/^models\//, "")).filter(Boolean);
    if (conn.svc.id === "openrouter" && !all) return ids.filter((id) => id.endsWith(":free") || id === "openrouter/free").sort();
    return ids.sort();
  } catch (e) { throw wrap(e); } finally { done(); }
}

/** The ModelMath site, which has the prices and works out team plans. MODELMATH_SITE is for testing a local copy of it. */
export const SITE = (process.env.MODELMATH_SITE || "https://modelmath.io").replace(/\/+$/, "");
const siteCall = async (path, init) => {
  try { return await fetch(SITE + path, { ...init, signal: AbortSignal.timeout(30_000) }); }
  catch (e) { throw new UserError(e.name === "TimeoutError" ? `${SITE} did not answer in 30 seconds. Try again.` : `Could not reach ${SITE}. Check your internet connection. (${clean(e.cause?.code || e.message)})`, { kind: "network" }); }
};

/** Reads from the site, or sends it `body` as JSON. */
export async function siteJson(path, body) {
  const res = await siteCall(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const text = await res.text().catch(() => "");
  let json = null;
  try { json = JSON.parse(text); } catch { /* handled below */ }
  if (res.ok && json) return json;
  const said = typeof json?.error === "string" ? clean(json.error).slice(0, 600) : "";
  throw new UserError(res.status === 400 && said ? said : `${SITE} could not answer (error ${res.status}).${said ? ` It said: ${said}` : " Try again in a minute."}`, { kind: "site" });
}

/** Whether this version of the site has a file, for features that need a newer one. */
export async function siteHas(path) {
  const res = await siteCall(path, { method: "HEAD" });
  return res.ok;
}
