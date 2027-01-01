# Looking after this repository

- In the repository's settings, turn on **Private vulnerability reporting**, which `SECURITY.md` relies on.
- After each change, check that the tests pass on the Actions tab. They run on Mac, Windows and Linux.

People can install it from GitHub straight away. To offer the shorter `npm install -g modelmath`, create a free npm account, run `npm publish`, and change the install line in `README.md`.

## Approving what people share

Submissions arrive as issues from the "Share a tool or a lesson" form, and are assigned to you. Look at the ones labeled [ready for review](https://github.com/modelmathai/tools/issues?q=is%3Aopen+label%3A%22ready+for+review%22).

1. Read the submission, and the check's comment, which says where to look closer. For a tool, open its source code. Do not run anything you have not read.
2. **To publish it, add the `approved` label.** The page appears in `community/` in about a minute, and the issue closes with a link to it.
3. To ask for a change, write a comment. To turn it down, close the issue.

- **Only an admin or maintainer can approve.** The label is taken off when anyone else adds it.
- **Nothing is published if the text was edited in the 10 minutes before you approved it**, so it cannot change while you read.
- **To take a page down,** remove the `approved` label. To publish a later edit, remove the label and add it again. You can do both on a closed issue.
- The workflow never runs submitted code, opens its links or uses any secret. Keep it that way.
- If you later protect the `main` branch, allow GitHub Actions to push to it, or publishing stops.

## Keeping it up to date

Every Monday, a check fails if any service was last checked over 30 days ago. For services, update the site's `public/free-data.js` first, then run:

```sh
node scripts/sync-data.js ../modelmath/public/free-data.js
npm test
```

For coding models, open the sources in `data/coding-models.js`, correct the scores and prices, update `checked`, then run `npm run docs`.

GitHub turns scheduled checks off after 60 days without activity in a public repository.
