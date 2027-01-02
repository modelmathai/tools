// Files for a Team AI plan, made in the browser: a zip, an Excel workbook with live formulas, and a PDF.
// No libraries and nothing sent anywhere. Each function takes the plan from /api/blueprint and returns bytes.

const enc = new TextEncoder();
const bytes = (x) => (typeof x === "string" ? enc.encode(x) : x);
const join = (parts) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

// ---------- zip (stored, no compression) ----------
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** files: [{ path, content: string | Uint8Array }] */
export function makeZip(files) {
  const parts = [], central = [];
  let offset = 0;
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = enc.encode(f.path), data = bytes(f.content), crc = crc32(data);
    const l = new DataView(new ArrayBuffer(30));
    l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true);
    l.setUint16(10, time, true); l.setUint16(12, date, true); l.setUint32(14, crc, true);
    l.setUint32(18, data.length, true); l.setUint32(22, data.length, true); l.setUint16(26, name.length, true);
    parts.push(new Uint8Array(l.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, central.reduce((s, p) => s + p.length, 0), true); e.setUint32(16, offset, true);
  return join([...parts, ...central, new Uint8Array(e.buffer)]);
}

// ---------- shared words ----------
const PROVIDERS = { anthropic: "Anthropic", openai: "OpenAI", google: "Google", "x-ai": "xAI", deepseek: "DeepSeek", mistralai: "Mistral", qwen: "Qwen", moonshotai: "Moonshot", "z-ai": "Z.ai" };
const maker = (p) => PROVIDERS[p] ?? p;
export const usd = (n) => "$" + (n >= 100 ? Math.round(n).toLocaleString("en-US") : Number(n).toFixed(2));
export const tokens = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + "B" : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "K" : String(Math.round(n)));
const day = (bp) => new Date(bp.generated_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

// ---------- Excel ----------
const xml = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const col = (i) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : "") + String.fromCharCode(65 + (i % 26));
// Style numbers match the order of <cellXfs> in STYLES.
const S = { text: 0, title: 1, head: 2, muted: 3, wrap: 4, usd: 5, usdIn: 6, int: 7, intIn: 8, pctIn: 9, total: 10, totalUsd: 11, textIn: 12, price: 13, priceIn: 14, dec: 15, decIn: 16, h2: 17, wrapIn: 18, ok: 19, link: 20, boldWrap: 21 };
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/><numFmt numFmtId="166" formatCode="&quot;$&quot;#,##0.00##"/><numFmt numFmtId="167" formatCode="#,##0.0##"/></numFmts>
<fonts count="8"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="18"/><color rgb="FF1E2253"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF5B6275"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF1F3FBF"/><name val="Calibri"/></font><font><b/><sz val="13"/><color rgb="FF1E2253"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF1F3FBF"/><name val="Calibri"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3B4681"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF7D6"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF0FB"/></patternFill></fill></fills>
<borders count="2"><border/><border><left/><right/><top/><bottom style="thin"><color rgb="FFDDE0EA"/></bottom></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="22">${[
  [0, 0, 0, 1], [0, 1, 0, 0], [0, 2, 2, 0, 1], [0, 3, 0, 0], [0, 0, 0, 1, 1], [164, 0, 0, 1], [164, 5, 3, 1], [165, 0, 0, 1], [165, 5, 3, 1], [9, 5, 3, 1],
  [0, 4, 4, 1], [164, 4, 4, 1], [0, 5, 3, 1], [166, 0, 0, 1], [166, 5, 3, 1], [167, 0, 0, 1], [167, 5, 3, 1], [0, 6, 0, 0], [0, 5, 3, 1, 1], [0, 4, 0, 1], [0, 7, 0, 1], [0, 4, 4, 1, 1],
].map(([n, f, fill, b, w]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${fill}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"${w ? ' wrapText="1"' : ""}/></xf>`).join("")}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** A cell is null, a string, a number, or { v, f, s }: value, formula, style. */
function sheetXml({ rows, widths, freeze, lists = [], bars = [], landscape = true }) {
  const body = rows.map((r, i) => {
    if (!r?.length) return "";
    const cells = r.map((c, j) => {
      if (c == null) return "";
      const o = typeof c === "object" ? c : { v: c };
      const at = `r="${col(j)}${i + 1}" s="${o.s ?? S.text}"`;
      const f = o.f ? `<f>${xml(o.f)}</f>` : "";
      if (typeof o.v === "number") return `<c ${at}>${f}<v>${o.v}</v></c>`;
      if (o.f) return `<c ${at} t="str">${f}<v>${xml(o.v)}</v></c>`;
      return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xml(o.v)}</t></is></c>`;
    }).join("");
    return `<row r="${i + 1}">${cells}</row>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<sheetViews><sheetView showGridLines="0" workbookViewId="0">${freeze ? `<pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ""}</sheetView></sheetViews>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${body}</sheetData>${bars.map((r, i) => `<conditionalFormatting sqref="${r}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF9AA5F5"/></dataBar></cfRule></conditionalFormatting>`).join("")}${lists.length ? `<dataValidations count="${lists.length}">${lists.map((l) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${l.at}"><formula1>${xml(l.from)}</formula1></dataValidation>`).join("")}</dataValidations>` : ""}
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="${landscape ? "landscape" : "portrait"}" fitToHeight="0"/></worksheet>`;
}

export function makeXlsx(bp) {
  const H = (...a) => a.map((v) => ({ v, s: S.head }));
  const days = bp.workdays;

  // Models used anywhere in the workbook, one row each. Names are the lookup key, so they must be unique.
  const byName = new Map();
  const addModel = (m) => { if (m && !byName.has(m.name.trim())) byName.set(m.name.trim(), m); };
  for (const r of bp.roles) for (const j of r.jobs) [j.model, j.cheaper, j.strongest, ...j.alternatives.map((a) => a.model)].forEach(addModel);
  for (const list of Object.values(bp.options)) list.forEach(addModel);
  const models = [...byName.values()].sort((a, b) => maker(a.provider).localeCompare(maker(b.provider)) || a.name.localeCompare(b.name));
  const score = new Map();
  for (const [job, list] of Object.entries(bp.options)) for (const o of list) if (o.score != null) {
    const x = score.get(o.name.trim()) ?? {};
    x[job === "coding" || job === "code_review" ? "code" : "general"] = o.score;
    score.set(o.name.trim(), x);
  }
  const mEnd = models.length + 4;
  const M = { names: `Models!$A$5:$A$${mEnd}`, in: `Models!$C$5:$C$${mEnd}`, out: `Models!$D$5:$D$${mEnd}` };
  const priceF = (cell, k) => `INDEX(${M[k]},MATCH(${cell},${M.names},0))`;
  const modelRows = [
    [{ v: "Models and prices", s: S.title }],
    [{ v: `List prices per 1M tokens on ${day(bp)}. Change a yellow price, for example to your contract price, and every sheet updates.`, s: S.muted }],
    [],
    H("Model", "Made by", "Input price", "Output price", "Coding score", "General score", "Model id"),
    ...models.map((m) => { const x = score.get(m.name.trim()) ?? {}; return [m.name.trim(), maker(m.provider), { v: m.price.input ?? 0, s: S.priceIn }, { v: m.price.output ?? 0, s: S.priceIn }, x.code ?? null, x.general ?? null, m.id]; }),
    [], [{ v: "Scores: Artificial Analysis via OpenRouter. An empty cell means no public score yet.", s: S.muted }],
  ];

  // Inputs
  const seatsUsd = bp.roles.reduce((a, r) => a + r.seats_usd, 0);
  const gStart = 14, gEnd = gStart + bp.roles.length - 1;
  const inputs = [
    [{ v: "Change these", s: S.title }],
    [{ v: "Yellow cells are yours to change. The other sheets update by themselves.", s: S.muted }],
    [],
    H("Assumption", "Value", "What it means"),
    ["Working days a month", { v: days, s: S.intIn }, "Days people use AI"],
    ["Safety margin", { v: 0, s: S.pctIn }, "Extra for growth and surprises. Many teams add 15% to 25%."],
    ["Discount", { v: 0, s: S.pctIn }, "On work paid per use, from prompt caching, batch jobs or a contract"],
    ["Other costs a month", { v: 0, s: S.usdIn }, bp.roles.some((r) => r.seat) ? "Training and other licences. The seats in the table below are already counted." : "Seats, licences and training. This plan does not include them."],
    ["Budget a month", bp.summary.budget_usd == null ? { v: "", s: S.usdIn } : { v: bp.summary.budget_usd, s: S.usdIn }, "Leave empty for no limit"],
    [], [],
    [{ v: "Team", s: S.h2 }],
    H("Group", "People", "What they use AI for", "Assistant", "Seat price a month", "Seats a month"),
    ...bp.roles.map((r, i) => [r.label, { v: r.count, s: S.intIn }, { v: r.guide.map((g) => g.label).join(", "), s: S.wrap }, r.seat?.label ?? "No seat", { v: r.seat?.usd ?? 0, s: S.usdIn }, { v: r.seats_usd, f: `B${gStart + i}*E${gStart + i}`, s: S.usd }]),
    [{ v: "Total", s: S.total }, { v: bp.team_size, f: `SUM(B${gStart}:B${gEnd})`, s: S.total }, { v: "", s: S.total }, { v: "", s: S.total }, { v: "", s: S.total }, { v: seatsUsd, f: `SUM(F${gStart}:F${gEnd})`, s: S.totalUsd }],
  ];
  const I = "'Change these'!";

  // Usage and cost: one row per group and kind of work.
  const lines = bp.roles.flatMap((r) => r.guide.map((g) => ({ r, g, job: r.jobs.find((j) => j.job === g.job) })));
  const uStart = 5, uEnd = uStart + lines.length - 1;
  const cost = (g, r, m) => ((g.tokens_in * (m?.price.input ?? 0) + g.tokens_out * (m?.price.output ?? 0)) / 1e6) * g.per_day * r.count * days;
  const paid = (job, usd) => (job.in_seat ? 0 : usd);
  let sum = { use: 0, plan: 0, cheap: 0, strong: 0, tin: 0, tout: 0 };
  const usage = [
    [{ v: "Usage and cost", s: S.title }],
    [{ v: "Pick another model in column D or change how often people do the work. Tokens: about 750 words are 1,000 tokens." + (bp.tools.length ? " Coding tools send files and instructions along with every request, so their numbers are high." : "") + " Work paid by a seat costs nothing extra here: the seats are in Change these.", s: S.muted }],
    [],
    H("Group", "Work", "Kind of work", "Model", "Times a day, per person", "Tokens in, each time", "Tokens out, each time", "Tokens in a month", "Tokens out a month", "Cost a month", "Cheaper model", "Cost with it", "Highest-scoring model", "Cost with it", "Paid by", "Cost if paid per use"),
    ...lines.map(({ r, g, job }, i) => {
      const n = uStart + i;
      const tin = g.tokens_in * g.per_day * r.count * days, tout = g.tokens_out * g.per_day * r.count * days;
      const use = cost(g, r, job.model), c = paid(job, use), ch = paid(job, cost(g, r, job.cheaper)), st = paid(job, cost(g, r, job.strongest));
      sum = { use: sum.use + use, plan: sum.plan + c, cheap: sum.cheap + ch, strong: sum.strong + st, tin: sum.tin + tin, tout: sum.tout + tout };
      const people = `VLOOKUP(A${n},${I}$A$${gStart}:$B$${gEnd},2,FALSE)`;
      const seatF = (f) => `IF(O${n}="Seat",0,${f})`;
      const costF = (cell) => `(H${n}*${priceF(cell, "in")}+I${n}*${priceF(cell, "out")})/1000000*(1-${I}$B$7)`;
      return [
        r.label, g.label, job.label, { v: job.model?.name.trim() ?? "", s: S.textIn }, { v: g.per_day, s: S.decIn }, { v: g.tokens_in, s: S.intIn }, { v: g.tokens_out, s: S.intIn },
        { v: tin, f: `E${n}*F${n}*${people}*${I}$B$5`, s: S.int }, { v: tout, f: `E${n}*G${n}*${people}*${I}$B$5`, s: S.int },
        { v: c, f: seatF(costF(`D${n}`)), s: S.usd },
        { v: job.cheaper?.name.trim() ?? "", s: S.textIn }, { v: ch, f: seatF(costF(`K${n}`)), s: S.usd },
        { v: job.strongest?.name.trim() ?? "", s: S.textIn }, { v: st, f: seatF(costF(`M${n}`)), s: S.usd },
        { v: job.in_seat ? "Seat" : "Use", s: S.textIn }, { v: use, f: costF(`D${n}`), s: S.usd },
      ];
    }),
    [{ v: "Total", s: S.total }, ...Array(6).fill({ v: "", s: S.total }),
      ...[["H", sum.tin], ["I", sum.tout]].map(([c, v]) => ({ v, f: `SUM(${c}${uStart}:${c}${uEnd})`, s: S.total })),
      { v: sum.plan, f: `SUM(J${uStart}:J${uEnd})`, s: S.totalUsd }, { v: "", s: S.total },
      { v: sum.cheap, f: `SUM(L${uStart}:L${uEnd})`, s: S.totalUsd }, { v: "", s: S.total },
      { v: sum.strong, f: `SUM(N${uStart}:N${uEnd})`, s: S.totalUsd }, { v: "", s: S.total }, { v: sum.use, f: `SUM(P${uStart}:P${uEnd})`, s: S.totalUsd }],
  ];
  const U = (c) => `'Usage and cost'!$${c}$${uStart}:$${c}$${uEnd}`;
  const total = (c) => `'Usage and cost'!${c}${uEnd + 1}`;
  const seatsAt = `${I}F${gEnd + 1}`;
  const full = (x) => `(${x}+${seatsAt})*(1+${I}$B$6)+${I}$B$8`;

  // Alternatives
  const alts = bp.roles.flatMap((r) => r.jobs.filter((j) => !j.in_seat).flatMap((j) => j.alternatives.map((a) => ({ r, j, a }))));
  const altRows = [
    [{ v: "Alternatives to consider", s: S.title }],
    [{ v: alts.length ? "What each group would pay with a different model. Pick any model in column E to try it. Work paid by a seat is left out, because its cost does not change." : "All work in this plan is paid by seats, so another model does not change the cost.", s: S.muted }],
    [],
    H("Group", "Kind of work", "Cost a month now", "Why look at it", "Alternative model", "Cost a month with it", "Change", "Not available in"),
    ...alts.map(({ r, j, a }, i) => {
      const n = 5 + i;
      const pick = `(${U("A")}=A${n})*(${U("C")}=B${n})`;
      return [r.label, j.label, { v: j.monthly_usd, f: `SUMIFS(${U("J")},${U("A")},A${n},${U("C")},B${n})`, s: S.usd }, a.why, { v: a.model.name.trim(), s: S.textIn },
        { v: a.monthly_usd, f: `(SUMPRODUCT(${pick}*${U("H")})*${priceF(`E${n}`, "in")}+SUMPRODUCT(${pick}*${U("I")})*${priceF(`E${n}`, "out")})/1000000*(1-${I}$B$7)`, s: S.usd },
        { v: a.change_usd, f: `F${n}-C${n}`, s: S.usd }, a.not_in.join(", ")];
    }),
  ];

  // Summary
  const s = bp.summary;
  for (const k of ["plan", "cheap", "strong"]) sum[k] += seatsUsd;
  const gs = 17;
  const budgetText = `IF(${I}B9="","No budget set",IF(B5<=${I}B9,"Within budget","Over budget by "&TEXT(B5-${I}B9,"$#,##0")))`;
  const summary = [
    [{ v: `Team AI plan: ${bp.team_name}`, s: S.title }],
    [{ v: `Made with ModelMath (modelmath.io) on ${day(bp)}. An estimate from list prices and typical use.`, s: S.muted }],
    [],
    H("At a glance", "", ""),
    ["Cost a month", { v: sum.plan, f: full(total("J")), s: S.totalUsd }, "All groups, with your margin, discount and other costs"],
    ["Cost a year", { v: sum.plan * 12, f: "B5*12", s: S.usd }],
    ["People", { v: bp.team_size, f: `${I}B${gEnd + 1}`, s: S.int }],
    ["Cost a person, a month", { v: bp.team_size ? sum.plan / bp.team_size : 0, f: "IF(B7=0,0,B5/B7)", s: S.usd }],
    ["Tokens a month", { v: sum.tin + sum.tout, f: `${total("H")}+${total("I")}`, s: S.int }],
    ["Budget", { v: s.budget_usd == null ? "No budget set" : sum.plan <= s.budget_usd ? "Within budget" : `Over budget by $${Math.round(sum.plan - s.budget_usd).toLocaleString("en-US")}`, f: budgetText, s: S.ok }],
    ["Way of working", `${bp.safety.label} (see the Safe AI sheet)`],
    [],
    [{ v: "Play with the numbers: change any yellow cell in Change these, Usage and cost or Models, and every total updates.", s: S.ok }],
    [],
    [{ v: "Cost by group", s: S.h2 }],
    H("Group", "Cost a month", "People", "Cost a person", "Models"),
    ...bp.roles.map((r, i) => {
      const n = gs + i;
      const c = r.seats_usd + lines.filter((l) => l.r === r).reduce((a, l) => a + paid(l.job, cost(l.g, r, l.job.model)), 0);
      return [r.label, { v: c, f: `SUMIFS(${U("J")},${U("A")},A${n})+${I}F${gStart + i}`, s: S.usd }, { v: r.count, f: `VLOOKUP(A${n},${I}$A$${gStart}:$B$${gEnd},2,FALSE)`, s: S.int }, { v: c / r.count, f: `IF(C${n}=0,0,B${n}/C${n})`, s: S.usd }, { v: [...new Set(r.jobs.map((j) => j.model?.name.trim()).filter(Boolean))].join(", "), s: S.wrap }];
    }),
    [],
    [{ v: "Ways to go", s: S.h2 }],
    H("Option", "Cost a month", "What it means"),
    ["This plan", { v: sum.plan, f: full(total("J")), s: S.usd }, "The models in column D of Usage and cost"],
    ["Spend less", { v: sum.cheap, f: full(total("L")), s: S.usd }, "A cheaper model wherever there is one. Test quality first."],
    ["Highest scores", { v: sum.strong, f: full(total("N")), s: S.usd }, "The best-scoring model for everything"],
    ...(seatsUsd ? [["Pay per use", { v: sum.use, f: `${total("P")}*(1+${I}$B$6)+${I}$B$8`, s: S.usd }, "No seats. The same work through your own app, at token prices"]] : []),
    [], [{ v: "The models column and the text on this sheet describe the plan as downloaded. The numbers follow your changes.", s: S.muted }],
  ];

  const f = bp.safety;
  const cStart = f.steps.length + 11;
  const safe = [
    [{ v: "Safe AI: how the team works", s: S.title }],
    [{ v: f.why, s: S.muted }],
    ["Way of working", f.label], ["Most sensitive data", f.data_label], ["What AI may do alone", f.agent_label],
    [],
    H("Step", "What happens", "Who", "Model", "Done when"),
    ...f.steps.map((x, i) => [`${i + 1}. ${x.title}`, { v: x.what, s: S.wrap }, x.who, x.model?.trim() ?? "", x.done]),
    [], [{ v: "Safety checklist", s: S.h2 }],
    H("When", "Rule", "Owner", "Risk it covers (OWASP)", "Status"),
    ...f.controls.map((c) => [c.when, { v: c.control, s: S.wrap }, { v: c.owner, s: S.textIn }, c.risk, { v: "Not started", s: S.textIn }]),
    [], ...f.sources.map((x) => [{ v: `${x.name}: ${x.url}`, s: S.muted }]),
  ];
  // Set up: one row per step. The links are formulas, so they open with a click.
  const linkTo = (l) => ({ v: l.name, f: `HYPERLINK("${l.url}","${l.name.replace(/"/g, '""')}")`, s: S.link });
  const setup = [
    [{ v: "Set up your tools", s: S.title }],
    [{ v: "How to install each tool and choose the models in this plan. Copy a command from column D. Steps can change: the official guide is the one to trust.", s: S.muted }],
    [],
    H("Tool", "Who", "What to do", "Type or paste this", "Status"),
  ];
  const setupSteps = [];
  for (const g of bp.setup.guides) {
    setup.push([{ v: g.name, s: S.total }, { v: "Models", s: S.total }, { v: g.models.map((m) => `${m.name}: ${m.use}`).join("\n") || g.use, s: S.boldWrap }, { v: "", s: S.total }, { v: "", s: S.total }]);
    for (const x of g.steps) {
      setup.push([g.name, x.who, { v: x.text, s: S.wrap }, { v: (x.code ?? []).map((c) => (c.on ? `${c.on}:\n` : "") + c.run).join("\n\n"), s: S.wrap }, { v: "Not started", s: S.textIn }]);
      setupSteps.push(`E${setup.length}`);
    }
    if (g.note) setup.push([g.name, "Good to know", { v: g.note, s: S.wrap }]);
    for (const l of g.links) setup.push([g.name, "Official guide", linkTo(l), { v: l.url, s: S.muted }]);
  }
  if (bp.setup.tip) setup.push([], [{ v: bp.setup.tip, s: S.muted }]);
  setup.push([], [{ v: "More help", s: S.h2 }], ...bp.setup.more.map((l) => ["ModelMath", "", linkTo(l), { v: l.url, s: S.muted }]), [], [{ v: `Steps checked on ${bp.setup.guides[0]?.checked ?? ""}.`, s: S.muted }]);
  // Teams that file their work need to show who checked it.
  const log = bp.kind === "software" ? null : [
    [{ v: "Review log", s: S.title }],
    [{ v: "One line for each piece of work AI helped with. Keep it with the file.", s: S.muted }],
    [],
    H("Date", "Client or file", "What AI did", "Assistant and model", "Sources checked", "Prepared by", "Reviewed by", "Review date", "Result"),
    ...Array.from({ length: 40 }, () => Array(9).fill({ v: "", s: S.wrapIn })),
  ];
  const notes = [
    [{ v: "Notes", s: S.title }], [],
    [{ v: "Rollout", s: S.h2 }], ...bp.rollout.map((x) => [{ v: x, s: S.wrap }]), [],
    [{ v: "Guardrails", s: S.h2 }], ...bp.guardrails.map((x) => [{ v: x, s: S.wrap }]), [],
    [{ v: "How this was estimated", s: S.h2 }], ...bp.assumptions.map((x) => [{ v: x, s: S.wrap }]),
  ];

  const sheets = [
    ["Summary", { rows: summary, widths: [28, 20, 58, 16, 60], bars: [`B${gs}:B${gs + bp.roles.length - 1}`] }],
    ["Change these", { rows: inputs, widths: [30, 16, 80, 32, 18, 16] }],
    ["Usage and cost", { rows: usage, widths: [22, 34, 20, 26, 13, 13, 13, 16, 15, 14, 26, 14, 26, 14, 11, 16], freeze: 4, lists: [{ at: `O${uStart}:O${uEnd}`, from: '"Seat,Use"' }, { at: `D${uStart}:D${uEnd} K${uStart}:K${uEnd} M${uStart}:M${uEnd}`, from: M.names }] }],
    ["Alternatives", { rows: altRows, widths: [22, 20, 18, 28, 28, 20, 14, 30], freeze: 4, lists: alts.length ? [{ at: `E5:E${4 + alts.length}`, from: M.names }] : [] }],
    ["Models", { rows: modelRows, widths: [32, 14, 13, 13, 13, 13, 36], freeze: 4 }],
    ["Set up", { rows: setup, widths: [30, 18, 74, 66, 14], freeze: 4, lists: setupSteps.length ? [{ at: setupSteps.join(" "), from: '"Not started,In progress,Done,Not needed"' }] : [] }],
    ["Safe AI", { rows: safe, widths: [26, 78, 26, 32, 30], lists: [{ at: `E${cStart}:E${cStart + f.controls.length - 1}`, from: '"Not started,In progress,Done,Not needed"' }] }],
    ...(log ? [["Review log", { rows: log, widths: [13, 26, 36, 30, 34, 20, 20, 13, 18], freeze: 4, lists: [{ at: "I5:I44", from: '"Approved,Changed,Not used"' }] }]] : []),
    ["Notes", { rows: notes, widths: [120], landscape: false }],
  ];
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return makeZip([
    { path: "[Content_Types].xml", content: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>` },
    { path: "_rels/.rels", content: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { path: "xl/workbook.xml", content: `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${sheets.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
    { path: "xl/_rels/workbook.xml.rels", content: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>` },
    { path: "xl/styles.xml", content: STYLES },
    ...sheets.map(([, d], i) => ({ path: `xl/worksheets/sheet${i + 1}.xml`, content: sheetXml(d) })),
  ]);
}

// ---------- PDF ----------
// Helvetica is built into every PDF reader. These are its letter widths (1/1000 of the font size) for characters 32 to 126.
const W = [
  "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584",
  "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584",
].map((s) => s.split(" ").map(Number));
const SPECIAL = { "\u20ac": 0x80, "\u2026": 0x85, "\u2018": 0x91, "\u2019": 0x92, "\u201c": 0x93, "\u201d": 0x94, "\u2022": 0x95, "\u2013": 0x96, "\u2014": 0x97 };
const code = (ch) => { const n = ch.codePointAt(0); return (n >= 32 && n < 127) || (n >= 160 && n < 256) ? n : SPECIAL[ch] ?? null; };
/** True if the PDF's built-in font can write every character. */
export const pdfCanWrite = (s) => [...s].every((c) => code(c) != null);
const codes = (s) => [...String(s ?? "").replace(/\s+/g, " ")].map((c) => code(c) ?? code(c.normalize("NFKD")[0]) ?? 63);
const width = (s, size, bold) => (codes(s).reduce((a, c) => a + (W[bold ? 1 : 0][c - 32] ?? 556), 0) * size) / 1000;
const pdfText = (s) => codes(s).map((c) => (c === 40 || c === 41 || c === 92 ? "\\" + String.fromCharCode(c) : c < 127 ? String.fromCharCode(c) : "\\" + c.toString(8))).join("");

/** opts.letter: US Letter instead of A4. opts.title: { jpeg, w, h } draws the team name as a picture, for scripts the font can't write. */
export function makePdf(bp, opts = {}) {
  const PW = opts.letter ? 612 : 595, PH = opts.letter ? 792 : 842, L = 44, R = PW - 44, CW = R - L;
  const INK = "0.09 0.10 0.17", MUTED = "0.36 0.39 0.47", NAVY = "0.12 0.13 0.33", BAR = "0.33 0.39 0.91", PALE = "0.93 0.94 0.99", LINE = "0.86 0.88 0.92", WHITE = "1 1 1", BLUE = "0.16 0.27 0.78";
  const pages = [];
  let y = 0, out = [];
  const links = new Map(); // page content -> places to click
  const n = (v) => +v.toFixed(2);
  const rect = (x, top, w, h, c) => out.push(`${c} rg ${n(x)} ${n(PH - top - h)} ${n(w)} ${n(h)} re f`);
  const text = (s, x, top, size = 10, { bold = false, c = INK, right = false } = {}) => out.push(`BT /${bold ? "B" : "F"} ${size} Tf ${c} rg ${n(right ? x - width(s, size, bold) : x)} ${n(PH - top)} Td (${pdfText(s)}) Tj ET`);
  const wrap = (s, w, size, bold) => {
    const lines = [];
    let cur = "";
    for (let word of String(s ?? "").split(/\s+/)) {
      while (width(word, size, bold) > w && word.length > 1) { // a word longer than the line
        let k = word.length;
        while (k > 1 && width(word.slice(0, k), size, bold) > w) k--;
        if (cur) { lines.push(cur); cur = ""; }
        lines.push(word.slice(0, k));
        word = word.slice(k);
      }
      const next = cur ? cur + " " + word : word;
      if (width(next, size, bold) > w && cur) { lines.push(cur); cur = word; } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  };
  const page = () => { out = []; pages.push(out); y = 50; };
  const need = (h) => { if (y + h > PH - 52) page(); };
  const para = (s, size = 10, o = {}) => { for (const l of wrap(s, o.w ?? CW, size, o.bold)) { need(size * 1.4); text(l, o.x ?? L, y + size, size, o); y += size * 1.4; } };
  const heading = (s, keep = 70) => { need(keep); y += 14; text(s, L, y + 13, 14, { bold: true, c: NAVY }); y += 24; };
  /** A line of blue text that opens a web page. */
  const linkLine = (name, url, x, size = 9) => {
    need(size * 1.5);
    text(name, x, y + size, size, { c: BLUE });
    const w = width(name, size);
    rect(x, y + size + 1.5, w, 0.5, BLUE);
    links.set(out, [...(links.get(out) ?? []), { url, box: [x, PH - y - size - 3, x + w, PH - y] }]);
    y += size * 1.5;
  };
  /** cols: [{ h, w (share), right, bold }]. Rows never split across pages, and the header repeats. */
  const table = (cols, rows) => {
    const size = 8.5, lh = 11.5, pad = 6;
    const share = cols.reduce((s, c) => s + c.w, 0);
    let x = L;
    for (const c of cols) { c.x = x; c.pw = (CW * c.w) / share; x += c.pw; }
    const head = () => {
      rect(L, y, CW, 20, NAVY);
      for (const c of cols) text(c.h, c.right ? c.x + c.pw - pad : c.x + pad, y + 13.5, 8, { bold: true, c: WHITE, right: c.right });
      y += 20;
    };
    need(60);
    head();
    for (const r of rows) {
      const cells = cols.map((c, i) => wrap(r[i], c.pw - pad * 2, size, c.bold));
      const h = Math.max(...cells.map((c) => c.length)) * lh + 7;
      if (y + h > PH - 52) { page(); head(); }
      cells.forEach((ls, i) => ls.forEach((l, k) => { const c = cols[i]; text(l, c.right ? c.x + c.pw - pad : c.x + pad, y + 11.5 + k * lh, size, { bold: c.bold, right: c.right }); }));
      y += h;
      rect(L, y - 0.5, CW, 0.5, LINE);
    }
    y += 6;
  };
  /** Bars from a shared zero line, with the name on the left and the value at the end. */
  const bars = (items) => {
    const max = Math.max(...items.map((i) => i.value), 1e-9), lab = 150, val = 62, full = CW - lab - val;
    for (const it of items) {
      const names = wrap(it.label, lab - 10, 9);
      need(20);
      text(names[0], L, y + 11, 9);
      const w = Math.max(1.5, (it.value / max) * full);
      rect(L + lab, y + 3, w, 11, BAR);
      text(usd(it.value), L + lab + w + 6, y + 11.5, 9, { bold: true });
      y += 19;
    }
    rect(L + lab - 0.5, y - items.length * 19, 0.5, items.length * 19, LINE);
    y += 4;
  };

  const s = bp.summary, f = bp.safety;
  // Page 1: the picture for leadership
  page();
  rect(0, 0, PW, 104, NAVY);
  text("TEAM AI PLAN", L, 34, 9, { bold: true, c: "0.75 0.78 0.98" });
  if (opts.title) { const h = 26, w = Math.min(CW, (opts.title.w / opts.title.h) * h); out.push(`q ${n(w)} 0 0 ${h} ${L} ${n(PH - 68)} cm /T Do Q`); }
  else { let size = 24; while (size > 12 && width(bp.team_name, size, true) > CW) size--; text(bp.team_name, L, 62, size, { bold: true, c: WHITE }); }
  text(`${day(bp)}  \u2022  ${bp.team_size} ${bp.team_size === 1 ? "person" : "people"}  \u2022  modelmath.io`, L, 86, 10, { c: "0.85 0.87 0.96" });
  y = 122;
  const tile = (CW - 30) / 4;
  [["Cost a month", usd(s.monthly_usd), bp.roles.some((r) => r.seat) ? (bp.roles.some((r) => r.jobs.some((j) => !j.in_seat)) ? "seats and use" : "seats at list prices") : "at list prices"], ["Cost a year", usd(s.yearly_usd), "if use stays the same"], ["Cost a person", usd(s.per_person_usd), "a month, on average"],
    s.budget_usd == null ? ["Tokens a month", tokens(s.tokens_in + s.tokens_out), "read and written by AI"] : ["Budget", s.within_budget ? "Within" : "Over", `${usd(s.budget_usd)} a month`]]
    .forEach(([k, v, d], i) => { const x = L + i * (tile + 10); rect(x, y, tile, 62, PALE); text(k, x + 10, y + 17, 8.5, { c: MUTED }); text(v, x + 10, y + 38, 18, { bold: true, c: NAVY }); text(d, x + 10, y + 53, 8, { c: MUTED }); });
  y += 72;
  heading("Cost a month by group");
  const groups = [...bp.roles].sort((a, b) => b.total_usd - a.total_usd);
  bars(groups.map((r) => ({ label: `${r.label} (${r.count})`, value: r.total_usd })));
  heading("Models by group");
  table([{ h: "Group", w: 26, bold: true }, { h: "Models", w: 74 }], bp.roles.map((r) => [r.label, [...new Set(r.jobs.map((j) => j.model?.name.trim()).filter(Boolean))].join(", ")]));
  heading("Ways to go");
  table([{ h: "Option", w: 22, bold: true }, { h: "Cost a month", w: 16, right: true }, { h: "Cost a year", w: 16, right: true }, { h: "What it means", w: 46 }],
    bp.scenarios.map((x) => [x.label, usd(x.monthly_usd), usd(x.monthly_usd * 12), x.note + (x.id === "saver" ? ". Test quality first." : ".")]));
  para("Want to try other numbers? The Excel version of this plan has yellow cells you can change, and its totals update.", 9, { c: MUTED });
  heading("How the team stays safe");
  para(`${f.label}. ${f.why}`);
  para(`Most sensitive data: ${f.data_label}. What AI may do alone: ${f.agent_label}.`, 10, { c: MUTED });

  page();
  heading("Team and models");
  para("The model each group uses for each kind of work, and what it costs the group a month.", 10, { c: MUTED });
  y += 6;
  table([{ h: "Group", w: 24, bold: true }, { h: "People", w: 9, right: true }, { h: "Kind of work", w: 22 }, { h: "Model", w: 25 }, { h: "Cost a month", w: 16, right: true }],
    bp.roles.flatMap((r) => r.jobs.map((j, i) => [i ? "" : r.label, i ? "" : String(r.count), j.label, j.model?.name ?? "none", j.in_seat ? "in the seat" : usd(j.monthly_usd)]).concat(r.seat ? [["", "", "Seats", `${r.seat.label}, ${usd(r.seat.usd)} each`, usd(r.seats_usd)]] : [])));
  const gaps = [...new Set(bp.roles.flatMap((r) => r.jobs.filter((j) => j.not_in.length).map((j) => `${j.model.name} is not offered in ${j.not_in.join(" or ")}. People there use another model for ${j.label.toLowerCase()}.`)))];
  for (const g of gaps) para("Note: " + g, 9, { c: MUTED });
  heading("Expected use");
  table([{ h: "Group", w: 30, bold: true }, { h: "Tokens in", w: 16, right: true }, { h: "Tokens out", w: 16, right: true }, { h: "Cost a person", w: 18, right: true }, { h: "Cost a group", w: 18, right: true }],
    bp.roles.map((r) => [r.label, tokens(r.tokens_in), tokens(r.tokens_out), usd(r.per_person_usd), usd(r.total_usd)]));
  para("Per month. About 750 words are 1,000 tokens." + (bp.tools.length ? " Coding tools send files and instructions with every request, so their input is large." : ""), 9, { c: MUTED });

  // One row per job and model for the whole team: a row per group would repeat itself.
  const alt = new Map();
  for (const r of bp.roles) for (const j of r.jobs) if (!j.in_seat) for (const a of j.alternatives) {
    const k = j.label + "|" + a.model.id + "|" + a.why;
    const x = alt.get(k) ?? { job: j.label, a, change: 0, groups: 0 };
    x.change += a.change_usd; x.groups++;
    alt.set(k, x);
  }
  if (alt.size) heading("Alternatives to consider", 220);
  if (alt.size) table([{ h: "Kind of work", w: 20 }, { h: "Alternative", w: 25, bold: true }, { h: "Made by", w: 13 }, { h: "Why", w: 25 }, { h: "Change a month", w: 17, right: true }],
    [...alt.values()].sort((a, b) => a.job.localeCompare(b.job)).map((x) => [x.job, x.a.model.name, maker(x.a.model.provider), x.a.why, (x.change < 0 ? "-" : "+") + usd(Math.abs(x.change))]));

  page();
  heading(`Safe AI: ${f.label.toLowerCase()} way of working`);
  table([{ h: "Step", w: 20, bold: true }, { h: "What happens", w: 42 }, { h: "Who", w: 18 }, { h: "Model", w: 17 }, { h: "Done when", w: 20 }],
    f.steps.map((x, i) => [`${i + 1}. ${x.title}`, x.what, x.who, x.model ?? "\u2013", x.done]));
  heading("Safety checklist");
  table([{ h: "When", w: 17, bold: true }, { h: "Rule", w: 50 }, { h: "Owner", w: 18 }, { h: "Risk it covers", w: 22 }], f.controls.map((c) => [c.when, c.control, c.owner, c.risk]));
  page();
  heading("Set up your tools");
  para(`How to install each tool and choose the models in this plan. Steps checked on ${bp.setup.guides[0]?.checked ?? day(bp)}. If a page has changed, trust the official guide.`, 10, { c: MUTED });
  for (const g of bp.setup.guides) {
    need(120);
    y += 12;
    rect(L, y, CW, 20, PALE);
    text(g.name, L + 8, y + 14, 11, { bold: true, c: NAVY });
    y += 26;
    for (const m of g.models) para(`${m.name}: ${m.use}`, 9.5, { bold: true });
    g.steps.forEach((x, i) => {
      y += 4;
      const first = (x.code ?? [])[0];
      need(wrap(x.text, CW - 16, 9.5).length * 13.3 + (first ? 34 : 0)); // keep a step with its first command
      text(`${i + 1}.`, L, y + 9.5, 9.5, { bold: true });
      para(`${x.who}: ${x.text}`, 9.5, { x: L + 16, w: CW - 16 });
      for (const c of x.code ?? []) {
        if (c.run.startsWith("https://")) { linkLine(c.run, c.run, L + 16); continue; }
        if (c.on) para(c.on, 8, { x: L + 16, w: CW - 16, c: MUTED });
        for (const l of c.run.split("\n").flatMap((r) => wrap(r, CW - 32, 9))) { need(14); rect(L + 16, y, CW - 16, 14, PALE); text(l, L + 24, y + 10, 9); y += 14; }
        y += 3;
      }
    });
    if (g.note) { y += 4; need(wrap(g.note, CW, 9).length * 12.6); para(g.note, 9, { c: MUTED }); }
    y += 4;
    for (const l of g.links) linkLine(`Official guide: ${l.name}`, l.url, L);
  }
  if (bp.setup.tip) { y += 10; para(bp.setup.tip, 9.5); }
  heading("More help");
  for (const l of bp.setup.more) linkLine(l.name, l.url, L);

  const list = (title, items) => { heading(title); for (const i of items) { const ls = wrap(i, CW - 14, 9.5); need(ls.length * 13); text("\u2022", L, y + 9.5, 9.5); ls.forEach((l) => { text(l, L + 14, y + 9.5, 9.5); y += 13; }); y += 3; } };
  list("Rollout", bp.rollout);
  list("How this was estimated", [...bp.assumptions, "Model scores come from Artificial Analysis via OpenRouter."]);
  list("Sources", f.sources.map((x) => `${x.name}: ${x.url}`));

  pages.forEach((p, i) => { out = p; text(`Team AI plan \u2022 modelmath.io \u2022 an estimate, not a quote`, L, PH - 26, 8, { c: MUTED }); text(`${i + 1} of ${pages.length}`, R, PH - 26, 8, { c: MUTED, right: true }); });

  // Assemble the file
  const objs = [];
  const add = (x) => objs.push(x);
  const img = opts.title ? 5 : 0, first = img ? 6 : 5;
  add("<< /Type /Catalog /Pages 2 0 R /Lang (en) >>");
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 2} 0 R`).join(" ")}] >>`);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  if (img) add([`<< /Type /XObject /Subtype /Image /Width ${opts.title.w} /Height ${opts.title.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${opts.title.jpeg.length} >>\nstream\n`, opts.title.jpeg, "\nendstream"]);
  pages.forEach((p, i) => {
    const body = p.join("\n");
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F 3 0 R /B 4 0 R >>${img ? " /XObject << /T 5 0 R >>" : ""} >> /Contents ${first + i * 2 + 1} 0 R${links.has(p) ? ` /Annots [${links.get(p).map((k) => `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${k.box.map(n).join(" ")}] /A << /S /URI /URI (${pdfText(k.url)}) >> >>`).join(" ")}]` : ""} >>`);
    add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  const parts = [bytes("%PDF-1.4\n")];
  let at = parts[0].length;
  const xref = [];
  objs.forEach((o, i) => { xref.push(at); const b = join([bytes(`${i + 1} 0 obj\n`), ...(Array.isArray(o) ? o : [o]).map(bytes), bytes("\nendobj\n")]); parts.push(b); at += b.length; });
  parts.push(bytes(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${xref.map((x) => String(x).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF`));
  return join(parts);
}
