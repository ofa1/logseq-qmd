# Post-mortem: why logseq-qmd doesn't ship

## TL;DR
Logseq plugins run in a sandboxed Electron renderer with `nodeIntegration: false` and `contextIsolation: true`. No `child_process`, no `fs`, no `node:*`, no `require()`. Every plausible design for wrapping [qmd] depends on at least one of those. No manifest flag unlocks it. The sandbox is hard-coded in `src/electron/window.cljs` and applies to `"mode": "shadow"` plugins just the same as iframe plugins.

[qmd]: https://github.com/tobi/qmd

## What I tried, in order

### Attempt 1 — shell out to system qmd
Scaffolded `QmdClient` as a thin `execFile('qmd', ['query', q, '--json'])` wrapper. Plugin bundle was 10 KB. `typecheck` passed, all 10 unit tests green, build clean. Loaded it in Logseq: **no error, no console output, plugin "enabled" but doing nothing**.

Root cause: the plugin iframe literally cannot execute `require('node:child_process')`. Logseq swallows the `ReferenceError: require is not defined`.

### Attempt 2 — auto-install qmd into plugin folder via npm
"Maybe if the plugin owns the qmd binary itself, users don't need a system install." Built `src/bootstrap/installer.ts` to run `npm install @tobilu/qmd` into `<plugin>/vendor/` on first launch, with a progress UI and everything.

Still broken for the same reason: the installer needs `child_process` *and* `fs`. Both blocked.

### Attempt 3 — bundle qmd as an in-process library
"Skip the subprocess entirely — just import `@tobilu/qmd` and call it from the plugin." Didn't even try: qmd's dependencies (`better-sqlite3`, `node-llama-cpp`, `sqlite-vec`) are native modules keyed to a specific Node ABI. Logseq's Electron runtime has its own Node build that almost never matches. Even if the sandbox allowed native module loading (it doesn't), you'd need client-side `electron-rebuild` with a C++ toolchain on every user's machine.

### Attempt 4 — give up on code execution, use the Logseq Git API
Discovered `logseq.Git.execCommand(['arg', ...])` while spelunking the API. It shells out to `git`. git has `!shell-command` aliases, which means this is arbitrary command execution through a side door. It would work today. It is also literally the CVE path from the 2025 Logseq PDF RCE disclosure and will get patched. Not acceptable for a marketplace plugin.

## The `logseq.main: true` trap
Before I figured out the sandbox was the real problem, I chased a red herring. Setting `"logseq": { "main": true }` in `package.json` looks like a "make this plugin privileged" flag — it's in several community guides. It actually causes `_resolveResourceFullUrl(true)` in `LSPlugin.core.ts` to silently return nothing, and the plugin never mounts. The Settings UI shows it as enabled. No error surfaces anywhere. Commit `b5d5d3d` fixes this by removing the flag. The correct value is a string path to the entry HTML.

Fixing that bug made the plugin load. It didn't make it *work* — the sandbox was still blocking everything.

## The only architecture that could work
A long-running HTTP daemon outside Logseq, talking to the plugin via `fetch('http://127.0.0.1:PORT/...')` from the iframe:

```
┌──────────────────────┐         ┌─────────────────────┐
│  Logseq plugin       │ fetch() │  qmd daemon         │
│  (sandboxed iframe)  │────────▶│  qmd mcp --http     │
└──────────────────────┘         └─────────────────────┘
```

`qmd mcp --http --daemon --port 7337` already exists. CORS is permissive for localhost from Logseq iframes. But the user now has to manage a background daemon (launchd/systemd/brew services), and most of the point of the plugin — "install it and everything just works" — is lost.

If someone picks this up, that's the shape. I didn't build it because by the time I'd ruled out the other four paths I'd also committed to migrating off Logseq, so it wasn't worth finishing.

## Lessons
1. **Read the Electron config before writing the plugin.** `webPreferences` is the first thing that determines what's possible. I wrote ~800 lines of plugin code before I checked.
2. **"Passes typecheck and tests, ships a 20 KB bundle, looks polished" can still be 100% dead weight** if the runtime won't execute the parts that matter.
3. **Silent failure modes in sandboxed environments are brutal.** A single `console.warn` for `require is not defined` would have saved days.
4. The [logseq-rce-via-pdf CVE writeup](https://gubello.me/blog/logseq-rce-via-pdf/) is the best single source of truth on the actual sandbox state. Better than the official API docs.
