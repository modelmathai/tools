# Contributing

## Share a tool or a lesson

Have you built or learned something that helps people set up AI and saves time, cost or energy? **[Fill in this form](https://github.com/modelmathai/tools/issues/new?template=share.yml)**. It is the one way to share both, and you need only a GitHub account.

1. **You fill in the form.** It asks what your tool or lesson does, what it saves and how you know, what people need first, the steps, how to check and undo them, and what it can read or send.
2. **An automatic check replies** within a few minutes and lists anything to fix. Edit your submission and it checks again.
3. **A maintainer reads it,** may try your commands on a new, temporary Linux and Mac computer, and approves it, asks a question, or closes it with a reason.
4. **Once approved, it is published** as its own page in the [community list](community/README.md), with your GitHub name. GitHub emails you a thank-you with the link, unless you turned its emails off.

### Ideas

Small is fine. One clear page that saves someone an hour is worth sharing.

| Idea | For example |
| --- | --- |
| Run AI privately | Set up an open model on a certain laptop, with the speed you got |
| Pay less | Cache repeated prompts, send easy work to a smaller model, or run jobs in batches, with the bill before and after |
| Ready-made skills and connectors | A skill or an MCP server that does one job well |
| Editor setup | A working setup for VS Code, Cursor or Claude Code, with the settings file |
| Prompt tests | A small set of prompts that shows which model is good enough for a task |
| Track use and spending | A script that shows what each project or person spends, or warns before a limit |
| Use less energy | Measure the power that a model draws, or compare a smaller model on the same task |
| Lessons learned | What you tried, what failed, and the numbers before and after |

### What gets approved

- It helps people set up or use AI, and a newcomer can follow the steps.
- The saving has a before and an after. An estimate is fine when you say that it is one.
- It says what it can read, change or send, and what costs money.
- A tool has public source code and an open-source license. The code stays in your repository, and we link to it.
- You say if you made it or are paid by its maker. No referral links.

To change a published page, edit your submission and leave a comment, and a maintainer will approve it again.

## Correct a fact or suggest a service

A corrected fact, or a new service that people can use at no cost, is always welcome. [Open an issue](https://github.com/modelmathai/tools/issues/new/choose) with a link to the service's own page.

## Rules for the service list

- Every fact needs a link to the service's own page. Say so when a fact comes from users instead.
- "No cost" means that a new person can use it without paying. If it needs a card or runs out, it goes in the "not free any more" list.
- Update a `checked` date only after opening the source pages.
- "Private" is only for models that run on the person's own computer. Every hosted service says where the text goes.
- Payment never changes the order or the suggestions. Referral links must be labeled.

The list lives in `data/free-data.js`. That file, `cloud-data.js` (rental prices), `open-math.js` and `plan-files.js` are copies of the ones that the ModelMath site uses, so both give the same numbers. A maintainer makes accepted changes in the site first, then copies them here with `node scripts/sync-data.js <the site's public folder>`.

Coding models are in `data/coding-models.js`. Each one needs a score on the same independent test as the others. A score from the company that made the model is not enough.

## Code for the `modelmath` command

For a change to the command itself, open a pull request.

```sh
npm test        # no installation needed
npm run docs    # rebuilds docs/OPTIONS.md
```

The command has no dependencies, on purpose: it handles people's keys, so all of it should be easy to read. Only `src/api.js` uses the network. Never add tracking, and never print a key.
