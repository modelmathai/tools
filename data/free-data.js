// Private AI on open models: your own computer first, then hosted services that cost nothing to try. Checked by hand against each provider's own pages. No keys are ever asked for or stored here.
// When you re-check a service, update its facts AND its `checked` date. The page warns readers when a date gets old.

export const STALE_DAYS = 30;

export const SERVICES = [
  {
    id: "ollama", data: "Stays on your computer", name: "Your own computer", product: "Ollama", checked: "2026-12-29", local: true,
    bestFor: "Private work, offline use and no daily limit",
    limit: "No request limit", limitNote: "Speed depends on your computer. The suggested model is a 4.6 to 7.5 GB download.",
    card: "No account needed", signup: "Install one free app.",
    privacy: "local", privacyText: "Ollama says it does not see your prompts when a model runs on your computer. Avoid model names ending in cloud, which run on Ollama's servers.",
    use: "Anything the model's own license allows.",
    model: "gemma4:e2b", modelLabel: "Gemma 4 E2B", open: true,
    base: "http://localhost:11434/v1",
    steps: ["Download Ollama from ollama.com/download and open it.", "Open a terminal and run: ollama pull gemma4:e2b", "Wait for the download to finish. You don't need an account or a key."],
    keyUrl: "https://ollama.com/download",
    sources: [["Quickstart", "https://docs.ollama.com/quickstart"], ["Privacy FAQ", "https://docs.ollama.com/faq"], ["Model sizes", "https://ollama.com/library/gemma4/tags"]],
  },
  {
    id: "nvidia", data: "Goes to NVIDIA, which may use it to improve its products", name: "NVIDIA", product: "build.nvidia.com", checked: "2026-12-29",
    bestFor: "Trying large open models, including NVIDIA's own Nemotron",
    limit: "Trial limits, not published", limitNote: "Users report about 40 requests a minute. NVIDIA can change or end access at any time.",
    card: "No card, according to users", signup: "Free NVIDIA Developer account, plus a phone check. Not offered in every country.",
    privacy: "improves", privacyText: "NVIDIA's trial terms let it use your prompts to improve its products. They also forbid confidential and personal information.",
    use: "Testing and evaluation only. Not for production or real customers.",
    model: "nvidia/nemotron-3-ultra-550b-a55b", modelLabel: "Nemotron 3 Ultra", open: true,
    models: [
      { id: "nvidia/nemotron-3-ultra-550b-a55b", label: "Nemotron 3 Ultra (largest)", open: true },
      { id: "nvidia/nemotron-3.5-lightning-30b-a3b", label: "Nemotron 3.5 Lightning (smaller)", open: true },
    ],
    base: "https://integrate.api.nvidia.com/v1",
    steps: ["Sign in or create a free account at build.nvidia.com.", "Verify your phone number when asked.", "Open the model page and check that it says \"Free Endpoint: Available\".", "Choose Get API Key and copy the key. It starts with nvapi-."],
    keyUrl: "https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b",
    sources: [["Model page", "https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b"], ["Trial terms", "https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf"], ["NVIDIA FAQ", "https://forums.developer.nvidia.com/t/nvidia-nim-faq/300317"], ["Reported limits", "https://mvalentsev.github.io/awesome-free-ai-coding/providers/nvidia-nim/"]],
  },
  {
    id: "openrouter", data: "Goes to OpenRouter and a model company. Some may train on it", name: "OpenRouter", product: "Free models router", checked: "2026-12-29",
    bestFor: "One key for many companies' free models",
    limit: "50 requests a day", limitNote: "Also 20 a minute. Failed requests count too. Buying $10 of credit raises the daily limit to 1,000.",
    card: "No card, according to users", signup: "Email, Google or GitHub account.",
    privacy: "varies", privacyText: "OpenRouter does not store prompts by default, but some of the companies behind the free models may train on them. You can block those in your privacy settings.",
    use: "Personal use and trying models. A different free model may answer each time.",
    model: "openrouter/free", modelLabel: "Any free model", open: true,
    base: "https://openrouter.ai/api/v1",
    steps: ["Create an account at openrouter.ai.", "Open Settings, then Privacy, and choose whether providers may train on your prompts.", "Open Keys and create a key. It starts with sk-or-.", "Use the model name openrouter/free, or any model whose name ends in :free."],
    keyUrl: "https://openrouter.ai/keys",
    sources: [["Pricing", "https://openrouter.ai/pricing"], ["Free router", "https://openrouter.ai/docs/guides/routing/routers/free-router"], ["Privacy", "https://openrouter.ai/docs/guides/privacy"]],
  },
  {
    id: "google", data: "Goes to Google, which uses it to improve its products", name: "Google", product: "AI Studio (Gemini API)", checked: "2026-12-29",
    bestFor: "Strong general answers and long documents",
    limit: "Shown in your account", limitNote: "Google no longer publishes one table. See your own limit at aistudio.google.com/rate-limit.",
    card: "No card, according to users", signup: "Google account.",
    privacy: "improves", privacyText: "Google says free-tier content is used to improve its products. Do not send anything private.",
    use: "Personal projects and prototypes.",
    model: "gemini-3.8-flash", modelLabel: "Gemini 3.8 Flash", open: false,
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    steps: ["Sign in at aistudio.google.com with a Google account.", "Choose Get API key, then create a key.", "Leave billing off so you stay on the free tier."],
    keyUrl: "https://aistudio.google.com/apikey",
    sources: [["Pricing and data use", "https://aistudio.google.com/docs/pricing"], ["Connection details", "https://ai.google.dev/gemini-api/docs/openai"]],
  },
  {
    id: "groq", data: "Goes to Groq. Not kept by default", name: "Groq", product: "GroqCloud", checked: "2026-12-29",
    bestFor: "Quick everyday questions with fast replies",
    limit: "100 requests a day", limitNote: "Per model, with 10 requests and 8,000 tokens a minute. Too small for coding agents.",
    card: "No card, according to users", signup: "Email, Google or GitHub account.",
    privacy: "private", privacyText: "Groq says it does not keep prompts by default. It may log them for up to 30 days to protect reliability.",
    use: "Personal use, small tools and prototypes.",
    model: "openai/gpt-oss-120b", modelLabel: "gpt-oss-120b", open: true,
    base: "https://api.groq.com/openai/v1",
    steps: ["Create an account at console.groq.com.", "Open API Keys and create a key. It starts with gsk_."],
    keyUrl: "https://console.groq.com/keys",
    sources: [["Limits", "https://console.groq.com/docs/rate-limits"], ["Data use", "https://console.groq.com/docs/your-data"]],
  },
  {
    id: "cloudflare", data: "Goes to Cloudflare. Not used for training", name: "Cloudflare", product: "Workers AI", checked: "2026-12-29",
    bestFor: "Adding AI to a small website or app",
    limit: "10,000 neurons a day", limitNote: "About 360 short chats a day with Gemma 4 26B. Past the limit, requests fail instead of costing money on the free plan.",
    card: "No card, according to users", signup: "Free Cloudflare account. You also need your Account ID.",
    privacy: "private", privacyText: "Cloudflare says Workers AI does not use your prompts to train models or keep them after answering.",
    use: "Small apps and prototypes within the daily allowance.",
    model: "@cf/google/gemma-4-26b-a4b-it", modelLabel: "Gemma 4 26B", open: true,
    base: "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1", needsAccount: true,
    steps: ["Sign in to the Cloudflare dashboard and open Workers AI.", "Choose Use REST API, then Create a Workers AI API Token.", "Copy the token and your Account ID.", "Paste the Account ID into the box in step 2 so the commands below are complete."],
    keyUrl: "https://dash.cloudflare.com/?to=/:account/ai/workers-ai",
    sources: [["Pricing", "https://developers.cloudflare.com/workers-ai/platform/pricing/"], ["Get a token", "https://developers.cloudflare.com/workers-ai/get-started/rest-api/"], ["Connection details", "https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/"], ["Data use", "https://developers.cloudflare.com/workers-ai/platform/privacy/"]],
  },
];

/**
 * Launch-day banner at the top of the page. Set it when a big free model comes out, and set it back to null later.
 * Example: { service: "nvidia", model: "nvidia/new-model-id", title: "NVIDIA's new open model is here", text: "One sentence.", date: "2027-03-16" }
 * The model must also be in that service's `models` list. See docs/FREE-AI.md.
 */
export const SPOTLIGHT = null;

/**
 * "New and coming" strip on the home page. `use` opens a service and model on the page, `soon` marks something that is not out yet.
 * Open every `source` before you add or change a card.
 */
export const NEWS = [
  { tag: "Runs on your computer", name: "Gemma 4 E2B", by: "Google", text: "Small enough for many home computers. Your prompts stay with you.", use: { service: "ollama", model: "gemma4:e2b" }, source: "https://ollama.com/library/gemma4/tags" },
  { soon: true, tag: "Early 2027", name: "Nemotron 4 Super", by: "NVIDIA", text: "Announced for long coding and office-work agents. We'll add it here when you can try it.", source: "https://qz.com/nvidia-nemotron-4-open-weight-ai-models-120126" },
  { tag: "Hosted by NVIDIA", name: "Nemotron 3 Ultra", by: "NVIDIA", text: "A very large open model. NVIDIA hosts it for testing only and may use your prompts to improve its products.", use: { service: "nvidia", model: "nvidia/nemotron-3-ultra-550b-a55b" }, source: "https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b" },
  { tag: "December 2026", name: "Qwen4 35B", by: "Alibaba", text: "Reads text and images. The Apache 2.0 license allows commercial use. Needs a powerful computer.", source: "https://huggingface.co/Qwen/Qwen4-35B-A3B" },
];

/** Models a service offers for free. The first is the default. Falls back to the service's single `model`. */
export const modelsOf = (svc) => svc.models ?? [{ id: svc.model, label: svc.modelLabel, open: svc.open }];
/** The service with one of its listed models chosen. An unknown id gives the default. */
export function withModel(svc, id) {
  const m = modelsOf(svc).find((x) => x.id === id) ?? modelsOf(svc)[0];
  return { ...svc, model: m.id, modelLabel: m.label, open: m.open ?? svc.open };
}

/** Often listed as free elsewhere, but not any more. */
export const NOT_FREE = [
  { name: "GitHub Models", why: "Shut down on July 30, 2026.", url: "https://docs.github.com/en/github-models/use-github-models/prototyping-with-ai-models" },
  { name: "Mistral API", why: "Free accounts cannot make API calls without credit.", url: "https://docs.mistral.ai/admin/user-management-finops/tier" },
  { name: "Hugging Face Inference Providers", why: "Free accounts must buy credit first.", url: "https://huggingface.co/docs/inference-providers/pricing" },
  { name: "Cerebras", why: "The $5 trial needs a payment method and ends after 30 days.", url: "https://inference-docs.cerebras.ai/support/rate-limits" },
];

// `service` is the hosted suggestion. Running on your own computer is offered first for every goal, and `local` is its reason.
export const GOALS = [
  { id: "private", label: "Private files", local: "Good for notes, contracts and anything you would not upload.", service: "ollama", also: null, tool: "terminal", why: "The model runs on your computer, so your text does not leave it." },
  { id: "ask", label: "Quick questions", local: "Works offline once the model is downloaded.", service: "groq", also: "openrouter", tool: "terminal", why: "Fast replies, and prompts are not kept by default." },
  { id: "write", label: "Writing and office work", local: "Draft and edit without sending your words to a company.", service: "openrouter", also: "groq", tool: "jan", why: "One key gives you several free models in a normal chat window." },
  { id: "code", label: "Coding help", local: "A small model gives simpler reviews than a large hosted one.", service: "nvidia", also: "google", tool: "cline", why: "Coding assistants send many large requests, which the smaller daily limits cannot handle." },
  { id: "build", label: "Add AI to my app", local: "Build and test with no account and no daily limit.", service: "cloudflare", also: "groq", tool: "python", why: "The free allowance is clear, and it stops instead of charging you." },
];

export const TOOLS = [
  { id: "terminal", label: "Command line" },
  { id: "jan", label: "Chat app (Jan)" },
  { id: "vscode", label: "VS Code" },
  { id: "cline", label: "Cline" },
  { id: "cursor", label: "Cursor" },
  { id: "claude", label: "Claude Code" },
  { id: "python", label: "Python" },
];

/** Choosing a goal keeps the person where they are: on their own computer, or on a hosted service. */
export const serviceFor = (goal, local) => (local ? SERVICES.find((s) => s.local).id : goal.service);
export const byId = (list, id) => list.find((x) => x.id === id);

// Referral links, by service id, once a company has accepted ModelMath into its program. Example:
//   { groq: "https://example.com/?ref=modelmath" }
// Only the sign-up button uses this, and the page then shows REFERRAL_NOTE above it. It must never affect GOALS or the order of SERVICES.
export const REFERRALS = {};
export const REFERRAL_NOTE = "We may be paid if you sign up through this button. That does not change what we suggest.";
export function signupLink(s, referrals = REFERRALS) {
  const url = referrals[s.id];
  return url ? { url, rel: "sponsored noopener", note: REFERRAL_NOTE } : { url: s.keyUrl, rel: "noopener", note: "" };
}

/** The public command-line tool, shown on the home page and the guide. */
export const CLI = { repo: "https://github.com/modelmath-io/tools", install: "npm install -g github:modelmath-io/tools\nmodelmath setup" };

/** Cloudflare account ids are 32 hex characters. Anything else is ignored, so page input never reaches a command. */
export const cleanAccount = (s) => (/^[0-9a-f]{32}$/i.test(String(s ?? "").trim()) ? String(s).trim() : "YOUR_ACCOUNT_ID");
export const baseUrl = (svc, account) => svc.base.replace("{account_id}", cleanAccount(account));

export function daysOld(checked, now = Date.now()) {
  return Math.max(0, Math.floor((now - Date.parse(checked + "T00:00:00Z")) / 864e5));
}

/** One-time setup that gives the terminal an `ask` command. The key is typed at a hidden prompt, never placed in the command. */
export function shellSetup(svc, os, account) {
  const url = baseUrl(svc, account) + "/chat/completions";
  if (os === "windows") {
    return {
      key: `$env:AI_KEY = [Net.NetworkCredential]::new("", (Read-Host "Paste your key" -AsSecureString)).Password`,
      setup: `$env:AI_URL = "${url}"
$env:AI_MODEL = "${svc.model}"
function ask {
  $text = @($input) -join "\`n"
  $question = $args -join " "
  if ($text) { $question += "\`n\`n" + $text }
  $body = @{ model = $env:AI_MODEL; messages = @(@{ role = "user"; content = $question }) } | ConvertTo-Json -Depth 5
  $bytes = [Text.Encoding]::UTF8.GetBytes($body)
  $headers = @{ Authorization = "Bearer $env:AI_KEY" }
  try { (Invoke-RestMethod -Uri $env:AI_URL -Method Post -Headers $headers -ContentType "application/json" -Body $bytes).choices[0].message.content }
  catch { if ($_.ErrorDetails.Message) { Write-Error $_.ErrorDetails.Message } else { Write-Error $_.Exception.Message } }
}`,
    };
  }
  return {
    key: `printf 'Paste your key, then press Enter: '; read -rs AI_KEY; export AI_KEY; echo`,
    setup: `export AI_URL='${url}'
export AI_MODEL='${svc.model}'
ask() {
  command -v jq >/dev/null || { echo 'Install jq first: brew install jq, or sudo apt install jq' >&2; return 1; }
  { [ -t 0 ] || cat; } |
    jq -Rs --arg m "$AI_MODEL" --arg q "$*" '{model: $m, messages: [{role: "user", content: (if . == "" then $q else $q + "\\n\\n" + . end)}]}' |
    curl -sS "$AI_URL" -H "Authorization: Bearer $AI_KEY" -H 'Content-Type: application/json' -d @- |
    jq -r '(if type == "array" then .[0] else . end) | .choices[0].message.content // .error.message? // .errors[0].message? // tostring'
}`,
  };
}

/** Commands to copy once `ask` is set up. `mac`, `linux` and `win` differ only where the system does. */
export const RECIPES = [
  { group: "Everyday work", title: "Ask anything", sh: `ask "Explain compound interest in 3 sentences"`, win: `ask "Explain compound interest in 3 sentences"` },
  { group: "Everyday work", title: "Summarize a text file", sh: `cat notes.txt | ask "Summarize this in 5 bullets, then list the action items"`, win: `Get-Content notes.txt | ask "Summarize this in 5 bullets, then list the action items"` },
  { group: "Everyday work", title: "Fix the text you just copied", mac: `pbpaste | ask "Fix the grammar and keep my tone. Return only the text." | pbcopy`, linux: `xclip -selection clipboard -o | ask "Fix the grammar and keep my tone. Return only the text."`, win: `Get-Clipboard | ask "Fix the grammar and keep my tone. Return only the text." | Set-Clipboard` },
  { group: "Everyday work", title: "Draft an email and save it", sh: `ask "Write a short, polite email moving Friday's meeting to Monday" > email.txt`, win: `ask "Write a short, polite email moving Friday's meeting to Monday" > email.txt` },
  { group: "Data", title: "Understand a spreadsheet export", sh: `head -n 50 data.csv | ask "What is in this data? List 3 patterns and anything that looks wrong"`, win: `Get-Content data.csv -TotalCount 50 | ask "What is in this data? List 3 patterns and anything that looks wrong"` },
  { group: "Coding", title: "Test an idea for your app", sh: `ask "Is this review positive or negative? Answer in one word: Arrived late but works great"`, win: `ask "Is this review positive or negative? Answer in one word: Arrived late but works great"` },
  { group: "Coding", title: "Write a commit message", sh: `git diff --staged | ask "Write a one-line commit message for this change"`, win: `git diff --staged | ask "Write a one-line commit message for this change"` },
  { group: "Coding", title: "Review your changes", sh: `git diff | ask "Review this change. List real bugs only, with the file and line"`, win: `git diff | ask "Review this change. List real bugs only, with the file and line"` },
  { group: "Coding", title: "Explain a failing test", sh: `npm test 2>&1 | tail -n 60 | ask "Why does this fail, and what is the smallest fix?"`, win: `npm test 2>&1 | Select-Object -Last 60 | ask "Why does this fail, and what is the smallest fix?"` },
];
/** The one command the home page shows for each goal, by recipe title. */
export const GOAL_RECIPE = { ask: "Ask anything", write: "Draft an email and save it", code: "Review your changes", build: "Test an idea for your app", private: "Summarize a text file" };
export const guessOs = (ua) => (/Windows/.test(ua) ? "windows" : /Linux/.test(ua) && !/Android/.test(ua) ? "linux" : "mac");
export function recipeFor(r, os, svc) {
  const cmd = os === "windows" ? r.win : r[os] ?? r.sh;
  // Ollama has its own command, so a local model needs no key, no jq and no ask command. It reads piped text as part of the prompt.
  return svc?.local ? cmd.replace(/\bask "/, `ollama run --hidethinking ${svc.model} "`) : cmd;
}

/** Setup for each tool: { steps, blocks: [{ label, code }], note, unavailable }. */
export function toolGuide(toolId, svc, os, account) {
  const base = baseUrl(svc, account);
  const key = svc.local ? "ollama" : "your key";
  const details = `Base URL:  ${base}\nAPI key:   ${key}\nModel ID:  ${svc.model}`;
  const agentWarn = svc.id === "groq" ? "Groq's free limit of 8,000 tokens a minute is too small for most coding assistants. NVIDIA or Google will work better here."
    : svc.id === "openrouter" ? "A coding assistant can use all 50 free requests in one sitting."
    : svc.local ? "Small local models struggle with coding assistants. You need a larger model and plenty of memory." : "";
  switch (toolId) {
    case "terminal": {
      const open = os === "windows" ? "Open PowerShell." : "Open Terminal.";
      if (svc.local) {
        return {
          steps: [open, "Run the first box once to download the model.", "Run the second box to ask it something.", "Try any ready-made command below."],
          blocks: [{ label: "1. Download the model", code: `ollama pull ${svc.model}` }, { label: "2. Ask a question", code: recipeFor(RECIPES[0], os, svc) }],
          note: "Speed depends on your computer. The first answer is slower while the model loads.", source: "https://docs.ollama.com/cli",
        };
      }
      const s = shellSetup(svc, os, account);
      return {
        steps: [open, "Run the first box and paste your key when asked. It stays hidden and is not saved.", "Paste the second box. You now have an ask command.", "Try any ready-made command below."],
        blocks: [{ label: "1. Enter your key", code: s.key }, { label: "2. Add the ask command", code: s.setup }],
        note: "This lasts until you close the window." + (os === "windows" ? "" : " It needs jq, which comes with recent versions of macOS."),
      };
    }
    case "jan":
      return { steps: ["Install Jan from jan.ai and open it.", "Go to Settings, then Model Providers, and choose Add Provider.", "Keep OpenAI-compatible as the format and copy in the details below.", "Choose Create. If no models appear, choose + and enter the model ID yourself."], blocks: [{ label: "Copy these in", code: details }], source: "https://docs.jan.ai/desktop/remote-models/custom-endpoint" };
    case "vscode": {
      const responses = svc.id === "openrouter";
      return {
        steps: ["Open the Command Palette and run Chat: Manage Language Models.", "Choose Add Models, then Custom Endpoint.", `Enter a name and your key, then choose ${responses ? "Responses" : "Chat Completions"} as the API type.`, "VS Code opens a settings file. Put the block below in the models list and save.", "Pick the model in the chat model menu."],
        blocks: [{ label: "Model entry", code: JSON.stringify({ id: svc.model, name: `${svc.modelLabel} (${svc.name})`, url: `${base}/${responses ? "responses" : "chat/completions"}`, toolCalling: true, vision: false, maxInputTokens: svc.id === "groq" ? 6000 : 28000, maxOutputTokens: svc.id === "groq" ? 1500 : 4000 }, null, 2) }],
        note: agentWarn, source: "https://code.visualstudio.com/docs/agent-customization/model-providers",
      };
    }
    case "cline":
      return { steps: ["Install the Cline extension in VS Code.", "Open Cline's settings and set API Provider to OpenAI Compatible.", "Copy in the details below and save."], blocks: [{ label: "Copy these in", code: details }], note: agentWarn, source: "https://docs.cline.bot/provider-config/openai-compatible" };
    case "cursor":
      return { steps: [], blocks: [], unavailable: "Cursor (its help pages now call it Grok Build) does not document how to connect services like these to its own chat, and its staff have said that using your own key can need a paid plan. The command line works in Cursor's terminal at no cost.", switchTool: "terminal" };
    case "claude":
      if (!svc.local) return { steps: [], blocks: [], unavailable: `Claude Code can run free models through Ollama on your own computer. We don't have a tested free setup for it with ${svc.name}.`, switchTo: "ollama" };
      return { steps: ["Install Claude Code.", "In Ollama's settings, raise the context length to 64k or more.", "Run the command below and pick a local model that supports tools."], blocks: [{ label: "Start Claude Code with a local model", code: "ollama launch claude" }], note: agentWarn, source: "https://docs.ollama.com/integrations/claude-code" };
    case "python":
      return {
        steps: ["Run the first box to install the library.", svc.local ? "Save the second box as ask.py and run it." : "Set AI_KEY in your terminal, using the first box under Command line.", ...(svc.local ? [] : ["Save the second box as ask.py and run it."])],
        blocks: [{ label: "Install", code: "pip install openai" }, { label: "ask.py", code: `import os
from openai import OpenAI

client = OpenAI(
    base_url="${base}",
    api_key=${svc.local ? '"ollama"' : 'os.environ["AI_KEY"]'},
)
reply = client.chat.completions.create(
    model="${svc.model}",
    messages=[{"role": "user", "content": "Say hello in one sentence."}],
)
print(reply.choices[0].message.content)` }],
        note: "Keep the key on your server. Never put it in a web page or a public repository.",
      };
  }
}
