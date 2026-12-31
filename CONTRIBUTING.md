# Contributing

The most useful help is a corrected fact, or a new service that people can use at no cost. An issue with a link to the service's own page is enough.

## Rules for the service list

- Every fact needs a link to the service's own page. Say so when a fact comes from users instead.
- "No cost" means that a new person can use it without paying. If it needs a card or runs out, it goes in the "not free any more" list.
- Update a `checked` date only after opening the source pages.
- "Private" is only for models that run on the person's own computer. Every hosted service says where the text goes.
- Payment never changes the order or the suggestions. Referral links must be labeled.

The list lives in `data/free-data.js`. That file, `cloud-data.js` (rental prices), `open-math.js` and `plan-files.js` are copies of the ones that the ModelMath site uses, so both give the same numbers. A maintainer makes accepted changes in the site first, then copies them here with `node scripts/sync-data.js <the site's public folder>`.

Coding models are in `data/coding-models.js`. Each one needs a score on the same independent test as the others. A score from the company that made the model is not enough.

## Code

```sh
npm test        # no installation needed
npm run docs    # rebuilds docs/OPTIONS.md
```

The command has no dependencies, on purpose: it handles people's keys, so all of it should be easy to read. Only `src/api.js` uses the network. Never add tracking, and never print a key.
