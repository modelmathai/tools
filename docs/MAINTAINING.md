# Looking after this repository

- In the repository's settings, turn on **Private vulnerability reporting**, which `SECURITY.md` relies on.
- After each change, check that the tests pass on the Actions tab. They run on Mac, Windows and Linux.

People can install it from GitHub straight away. To offer the shorter `npm install -g modelmath`, create a free npm account, run `npm publish`, and change the install line in `README.md`.

## Approving what people share

Submissions arrive as issues from the "Share a tool or a lesson" form, and are assigned to you. Look at the ones labeled [ready for review](https://github.com/modelmathai/tools/issues?q=is%3Aopen+label%3A%22ready+for+review%22).

1. Read the submission, and the check's comment, which says where to look closer. For a tool, open its source code. Do not run anything you have not read.
2. **To test it, add the `try it` label.** Its commands run on a new Linux and a new Mac computer at GitHub, which are deleted afterwards. A comment with the result appears within about 20 minutes. Your own computer, keys and accounts are not involved.
3. **To publish it, add the `approved` label.** The page appears in `community/` in about a minute, and the issue closes with a thank-you and a link. GitHub emails that comment to the contributor, unless they turned its emails off.
4. To ask for a change, write a comment. To turn it down, close the issue.

- **Only an admin or maintainer can approve.** The label is taken off when anyone else adds it.
- **Nothing is published if the text was edited in the 10 minutes before you approved it**, so it cannot change while you read.
- **To take a page down,** remove the `approved` label. To publish a later edit, remove the label and add it again. You can do both on a closed issue.
- A passed test means only that the commands ran. Still read the source code, and check that the saving makes sense.
- A test cannot cover Windows, steps that need a key, a graphics card or someone to click. For those, ask the contributor for the output they got. Never add your own key to a test, and do not run a stranger's tool on your own computer to check it.
- Only the sandbox job in `try.yml` runs submitted commands. It has no secrets, no permissions and no copy of this repository. Keep it that way.
- If you later protect the `main` branch, allow GitHub Actions to push to it, or publishing stops.

## Keeping it up to date

Every Monday, a check fails if any service or rental price was last checked over 30 days ago. Update the site's `public/free-data.js` (services) or `public/cloud-data.js` (rental prices) first, then run:

```sh
node scripts/sync-data.js ../modelmath/public
npm test
```

This also copies the shared calculations and the PDF and Excel code. To try the cost commands against a local copy of the site, set `MODELMATH_SITE=http://localhost:8787`.

For coding models, open the sources in `data/coding-models.js`, correct the scores and prices, update `checked`, then run `npm run docs`.

GitHub turns scheduled checks off after 60 days without activity in a public repository.
