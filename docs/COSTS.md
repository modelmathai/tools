# Costs from the command line

Three commands work out what AI costs. Add `--json` to any of them for scripts. `modelmath help cost` lists every option.

## A team's plan

Fill in the [Team AI plan](https://modelmath.io/blueprint), save the plan file, and get the same estimate in your terminal:

```sh
modelmath plan my-team.json
modelmath plan my-team.json --json
modelmath plan my-team.json --pdf --excel
```

The file holds your answers, not the results, so an old file gives an estimate at today's prices. `--pdf` and `--excel` save the files in the folder you are in, and `--force` replaces files that are already there. In Excel, change any yellow cell and the totals update.

To write a file by hand, start from the example:

```sh
modelmath plan --example > my-team.json
```

If the file names a group, tool or kind of work that does not exist, the command says so and lists the ones that do.

## One model

```sh
modelmath cost glm-5.3 --in 5M --out 1M
modelmath cost qwen4-35b --job coding --messages 50 --mac 64
modelmath cost qwen4-35b --self-host --gpu-price 2.50 --hours 10 --days 20
```

You see the cost a month through an API and on a rented machine, the price per million tokens, test scores, context size, license, memory needed, and a command to try it. A model without a public score says "no score".

Say how much you use it in one of two ways: tokens a month (`--in` and `--out`), or a kind of work and how many a day (`--job` and `--messages`).

## Models side by side

```sh
modelmath compare glm-5.3 kimi-k3.1-pro
modelmath compare glm-5.3 kimi-k3.1-pro --in 5M --out 1M --json
modelmath compare glm-5.3 kimi-k3.1-pro --web
```

Name 2 to 4 models. `--web` also opens the comparison on modelmath.io, where you can share the link.

## What the numbers assume

- **API:** list prices on OpenRouter, without caching or batch discounts, tax or credit fees.
- **Self-hosting is an estimate:** the hourly price times the hours the machine is on, busy or not, plus $0.10 per GB a month to keep the model file. The cheapest single machine with enough memory is used. Change it with `--hours`, `--days` and `--gpu-price`. Your own price is used as it is, without the storage cost or a check that the model fits.
- **Speed is not checked.** The command shows how many tokens a second the work needs on average, so you can compare that with what your machine does.
- **Your own computer** counts as $0, without electricity.

Every answer lists its assumptions, and the JSON has the source and date of each score and rental price.

## The JSON

`cost` and `compare` give `"format": "modelmath-cost"` or `"modelmath-compare"` with `"version": 1`. New fields can be added without a new version. A value that is not known is `null`, never 0. Amounts are in US dollars.

```sh
modelmath compare glm-5.3 kimi-k3.1-pro --json | jq '.models[] | {name, cost: .api.monthly_usd}'
```

`plan --json` gives the site's own answer, the same as `POST https://modelmath.io/api/blueprint`.

## What is sent where

Prices and scores are read from modelmath.io. For `plan`, the answers in your file, including the team name, are sent to modelmath.io, which works out the cost and does not store them. Your keys are never sent there.
