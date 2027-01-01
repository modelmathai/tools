# ModelMath tools

**Private AI. Open models. From your terminal.**

Run an open model on your own computer, and your text stays with you: no account, no key, no daily limit. When you need a larger model, use a hosted service with your own key. It costs nothing to start either way.

```console
$ modelmath setup
Where should your AI run?

  1. On my computer (private). Your text stays here. No account or key.
  2. On a hosted service. Larger models, but your text goes to a company.
```

| Where it runs | Where your text goes |
| --- | --- |
| **Your own computer**, with Ollama | Stays on your computer |
| Groq, Cloudflare | Goes to that company. Not used for training, or not kept by default |
| NVIDIA, Google, OpenRouter | Goes to that company, which may use it to improve its products or train models |

See [every option in detail](docs/OPTIONS.md), with limits, sources and the date each was checked.

## Install

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install -g github:modelmathai/tools
modelmath setup
```

To run models on your own computer, also install [Ollama](https://ollama.com/download) and open it. Setup then offers to download a model of 4.6 to 7.5 GB. Speed depends on your computer, and long tasks such as reviewing code can take minutes on a slow one.

## Getting a key

Models on your own computer need no key. For a hosted service, you create your own key on its website. Setup shows the steps, and they are also here: [NVIDIA](docs/KEYS.md#nvidia), [OpenRouter](docs/KEYS.md#openrouter), [Google](docs/KEYS.md#google), [Groq](docs/KEYS.md#groq), [Cloudflare](docs/KEYS.md#cloudflare).

## Everyday work

```sh
modelmath ask "Explain compound interest in 3 sentences"
modelmath ask "What is in this data?" -f sales.csv
modelmath summarize notes.txt
modelmath fix email.txt
modelmath chat
```

You can also pipe text in:

```sh
npm test 2>&1 | modelmath explain
```

## Coding with open models

`modelmath code` starts [OpenCode](https://opencode.ai), an open-source coding assistant, on an open model with an independent test score:

```sh
modelmath code           # pick from the list
modelmath code kimi      # Kimi K3.1 Pro, hosted by NVIDIA at no cost, for testing only
modelmath code glm       # GLM-5.3 through OpenRouter, at no cost, 50 requests a day
modelmath code qwen      # Qwen4 35B on your own computer, if it has about 48 GB of memory
modelmath code deepseek  # DeepSeek V4.1 Flash through OpenRouter, paid by you
```

It sets up the service if needed, shows where your code goes, and asks before each edit and command. It does not add files to your project. See [the models, scores and sources](docs/CODING.md).

For smaller jobs:

```sh
modelmath commit    # suggests a message for your staged changes
modelmath review    # looks for bugs in your uncommitted changes
```

## Ask your AI assistant about models

AI assistants often give old prices and model names. The model helper lets Claude Code, Cursor and VS Code look them up in [ModelMath's list](https://modelmath.io), while you work. It needs no account or key, and has no daily limit.

```sh
claude mcp add --scope user modelmath-helper -- modelmath mcp   # Claude Code
```

Then ask, for example:

- "What is the cheapest model that is good at coding and reads images?"
- "Is there a cheaper match for the model this project uses?"
- "What would 10,000 requests a month cost on Sonnet and on Haiku?"

Each answer shows the price, the test scores, the date and a link. See [the setup for Cursor and VS Code, and what it can read](docs/HELPER.md).

## Your other tools

`modelmath connect` lists guides for Jan, VS Code, Cline, Claude Code, Python, OpenCode and Aider, filled in for the model you chose. It also explains why Cursor's own chat is not supported.

For programs that take an OpenAI-style address, `modelmath run` fills in your key and model for you:

```sh
modelmath connect opencode --write
modelmath run -- opencode
```

The program you start can read your key, so use it only with programs you trust.

## Examples

- [Chat app](examples/chat-app): a small chat page with no dependencies
- [Commit message helper](examples/commit-hook): suggests a message each time you run `git commit`

## Your text and your key

- With Ollama, your text does not leave your computer. The command refuses Ollama's cloud models, which run on its servers.
- With a hosted service, your text and key go straight to that company, and the command tells you what it may do with them. ModelMath does not receive either, and there is no tracking.
- The model helper downloads ModelMath's public list and answers on your computer, so ModelMath does not receive your question. Your assistant still sends it to the company that runs it.
- Your key is saved in one file that only your account can read. It is not encrypted. `modelmath status` shows where it is, and `modelmath forget` deletes it.
- Before text from files, pipes and git goes to a hosted service, it is checked for common kinds of passwords and keys. This does not catch everything.

## Keeping AI costs down

1. **Start at no cost.** Use your own computer or a no-cost service for everyday work.
2. **Pay only for hard tasks.** Paid models are used only by `modelmath code`, and only after you agree. It shows the highest price first and sends that limit with every request, so OpenRouter refuses anything above it.
3. **Set a spending limit** on your key at [openrouter.ai/keys](https://openrouter.ai/keys). The price limit above is per token, so only this caps the total. The command warns you if your key has none.
4. **Send less.** Start a new session for each task, because a long one sends its history again with every request.

On Google, leave billing off for your project. On Groq and Cloudflare, do not add a payment method unless you want to pay. Hosted services can change their limits and rules at any time.

## Settings for scripts

Set `MODELMATH_GROQ_KEY` (or `_NVIDIA_`, `_OPENROUTER_`, `_GOOGLE_`, `_CLOUDFLARE_`) to use a key without saving it, and name the service with `-s groq`. Cloudflare also needs `MODELMATH_CLOUDFLARE_ACCOUNT`.

Behind a company proxy, use Node.js 24 or newer and set `NODE_USE_ENV_PROXY=1`.

## Shared by the community

See [tools and lessons from other people](community/README.md) that save time, cost or energy. Have one? [Share it with this form](https://github.com/modelmathai/tools/issues/new?template=share.yml).

## Help keep it right

Limits change often. If a fact is wrong, please [open an issue](../../issues/new/choose). See [CONTRIBUTING.md](CONTRIBUTING.md).

This project is independent. It is not made or endorsed by the services it lists. [MIT license](LICENSE).
