# The model helper

The model helper lets your AI assistant look up current models, prices, limits and test scores while you work. It is an MCP server, which is the standard way to give an assistant a new tool.

## Set it up

First install the command. You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install -g github:modelmathai/tools
```

Then add it to your assistant once.

### Claude Code

```sh
claude mcp add --scope user modelmath-helper -- modelmath mcp
```

To check it, type `/mcp` in Claude Code.

### VS Code

```sh
code --add-mcp '{"name":"modelmath-helper","type":"stdio","command":"modelmath","args":["mcp"]}'
```

If your shell changes the quotes, as some on Windows do, follow [VS Code's own guide](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) and use the values above.

### Cursor

Add this to `.cursor/mcp.json` in your home folder. If the file already lists other servers, add only the `modelmath-helper` part.

```json
{
  "mcpServers": {
    "modelmath-helper": { "type": "stdio", "command": "modelmath", "args": ["mcp"] }
  }
}
```

### If it does not start

An app opened from the desktop may not find the command. Run `which modelmath` in a terminal (`where modelmath` on Windows) and use the full path it shows in place of `modelmath`. On Windows, you can also set the command to `cmd` and the arguments to `/c`, `modelmath`, `mcp`.

## What you can ask

| Ask | What it uses |
| --- | --- |
| "What is the cheapest model that is good at coding and reads images?" | `find_models` |
| "Which open model has the best score under $1 per million tokens?" | `find_models` |
| "Is there a cheaper match for claude-opus-5-6?" | `find_cheaper` |
| "Compare Sonnet and Haiku for 10,000 requests a month, with 3,000 tokens in and 500 out" | `compare_models` |

If your assistant answers from memory, add "use modelmath-helper" to your question.

## What it reads and sends

- It downloads one public list, `https://modelmath.io/api/catalog`, and keeps it for 15 minutes. The request is the same for everyone and holds nothing about you or your question.
- It works out the answer on your computer. Your assistant still sends your question, and this answer, to the company that runs it.
- It cannot read your files or keys, and it changes nothing.

## How far to trust it

- **Prices** are list prices from public sources. The company's own price can differ, and caching and batch discounts are not included. When two sources disagree, the answer says so.
- **Scores** come from Artificial Analysis, and many models have none. The helper says when quality is unknown, and never counts a model without a score as a match in `find_cheaper`.
- **Cheapest** means for three tokens read per token written, unless you give your own token counts. Models also use different numbers of tokens for the same work.
- Test a model on your own work before you switch.

## The helper and the ModelMath connection

[modelmath.io](https://modelmath.io/#connect) also offers a connection that needs an account and a key, and has a daily limit. It can do more, such as testing your own prompt and planning for a team. You can use both. This helper is for quick questions without signing in.

## Remove it

Run `claude mcp remove --scope user modelmath-helper`, or delete the `modelmath-helper` part from the settings of Cursor or VS Code.
