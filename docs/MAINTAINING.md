# Looking after this repository

- In the repository's settings, turn on **Private vulnerability reporting**, which `SECURITY.md` relies on.
- After each change, check that the tests pass on the Actions tab. They run on Mac, Windows and Linux.

People can install it from GitHub straight away. To offer the shorter `npm install -g modelmath`, create a free npm account, run `npm publish`, and change the install line in `README.md`.

## Keeping it up to date

Every Monday, a check fails if any service or rental price was last checked over 30 days ago. Update the site's `public/free-data.js` (services) or `public/cloud-data.js` (rental prices) first, then run:

```sh
node scripts/sync-data.js ../modelmath/public
npm test
```

This also copies the shared calculations and the PDF and Excel code. To try the cost commands against a local copy of the site, set `MODELMATH_SITE=http://localhost:8787`.

For coding models, open the sources in `data/coding-models.js`, correct the scores and prices, update `checked`, then run `npm run docs`.

GitHub turns scheduled checks off after 60 days without activity in a public repository.
