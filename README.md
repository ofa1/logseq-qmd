# logseq-qmd — archived

> **🪦 Archived / abandoned.** This project does not work and will not be finished.
>
> It turns out Logseq's plugin sandbox makes the architecture this plugin needs *impossible*, not just hard. I'm leaving the code and this writeup up in case someone else is considering the same idea and wants to save the time.
>
> **I have since migrated from Logseq to Obsidian.** Anyone looking for hybrid BM25 + vector + LLM-rerank search on a personal markdown graph should look at [obsidian-semantic-mcp](https://github.com/aaronsb/obsidian-semantic-mcp) or [Sonar](https://forum.obsidian.md/t/ann-sonar-offline-semantic-search-and-agentic-ai-chat-for-obsidian-powered-by-llama-cpp/110765), which don't have the sandbox problem described below.

---

## What this was trying to be

A Logseq plugin that embeds [qmd] (Tobi Lütke's hybrid BM25 + vector + LLM-rerank search CLI) and exposes the results inside Logseq — plus a graph-aware MCP bridge that agents like Claude Desktop / Cursor could talk to.

[qmd]: https://github.com/tobi/qmd

## Why it can't work as designed

Logseq's desktop app loads plugins inside an Electron renderer configured with:

```
{ nodeIntegration: false, nodeIntegrationInWorker: false, contextIsolation: true }
```

There is no manifest flag that unlocks it — not `"main": true`, not `"mode": "shadow"`, nothing. `nodeIntegration: false` is not just a default; it's hard-coded in `src/electron/window.cljs` and applied to every plugin window, shadow-mode included.

The practical consequence: **plugins cannot use `require('child_process')`, `require('fs')`, or any `node:*` module.** Every version of this plugin's design depended on at least one of those:

| Design attempt | Depends on | Outcome |
|---|---|---|
| Shell out to system `qmd` | `child_process` | ❌ Blocked by sandbox |
| Bundle qmd in-process | `better-sqlite3`, `node-llama-cpp` (native modules) | ❌ No Node APIs *and* Electron ABI mismatch |
| Auto-`npm install` qmd on first run | `child_process` + `fs` | ❌ Blocked by sandbox |

I spent a real session discovering each of these in turn. The scaffold looked fine. Typecheck passed, tests passed, the bundle was 20 KB, the install UX looked polished. Load it in Logseq and **nothing happens, no error, no log line**. Logseq silently swallows `require is not defined` in the plugin iframe.

There's also a separate landmine where setting `logseq.main: true` in `package.json` (trying to flag the plugin as privileged) actually causes `_resolveResourceFullUrl(true)` to silently return nothing and the plugin never mounts. The "enabled" toggle in the Plugins UI lies to you. Setting it to a string path fixes *that* bug, but the sandbox still blocks everything the plugin needs to do.

## The only architecture that would work

A **long-running HTTP daemon** outside Logseq, talking to the plugin via `fetch('http://127.0.0.1:PORT/...')` from the iframe:

```
┌──────────────────────┐         ┌─────────────────────┐
│  Logseq plugin       │ fetch() │  qmd daemon         │
│  (sandboxed iframe)  │────────▶│  (user-managed)     │
│                      │         │  qmd mcp --http     │
└──────────────────────┘         └─────────────────────┘
```

Concretely, `qmd mcp --http --daemon --port 7337` already exposes MCP over Streamable-HTTP. A plugin could be a thin MCP-over-HTTP client plus some Logseq graph enrichment. But at that point the plugin is doing very little work, the user has to manage a background daemon themselves (launchd/systemd/brew services), and most of the value — a one-click install that just works — is gone.

That's not what I set out to build, and by the time I'd convinced myself of the sandbox constraints I had also decided to leave Logseq anyway. So: archived.

## Branches / history

- `main` — what's here now, including the `bootstrap-autoinstall` work that tried to vendor qmd via `npm install` at runtime. Doesn't work. The scaffold is still a reasonable reference for the general shape of a Logseq plugin with Vite + TypeScript + tests.
- Everything else was squashed into `main`.

## If you're looking for hybrid search on a personal markdown graph

- **On Obsidian:** [obsidian-semantic-mcp](https://github.com/aaronsb/obsidian-semantic-mcp), [Sonar](https://forum.obsidian.md/t/ann-sonar-offline-semantic-search-and-agentic-ai-chat-for-obsidian-powered-by-llama-cpp/110765), or [Smart Connections](https://smartconnections.app/).
- **Standalone:** [qmd] itself. Works great from the CLI, has its own MCP server, and you can point any agent at it directly. That's what I'm doing now.

## License

MIT. See [LICENSE](LICENSE).
