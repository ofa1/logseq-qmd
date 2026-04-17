# logseq-qmd

**Hybrid search for Logseq, powered by [qmd].** BM25 + semantic vectors + LLM re-ranking, with Logseq-aware block metadata. Built for humans and AI agents.

[qmd]: https://github.com/tobi/qmd

> ⚠️ Alpha. Functional but not polished. Feedback and PRs very welcome.

---

## Why this exists

Logseq's native search is keyword-only. The official Semantic Search plugin is vector-only and needs a local Ollama server. Meanwhile, the Obsidian community has converged on **hybrid search** (BM25 + vector + rerank) as the best pattern, with plugins like [obsidian-semantic-mcp](https://github.com/aaronsb/obsidian-semantic-mcp) and [Sonar](https://forum.obsidian.md/t/ann-sonar-offline-semantic-search-and-agentic-ai-chat-for-obsidian-powered-by-llama-cpp/110765).

**qmd** is Tobi Lütke's hybrid-search CLI (github.com/tobi/qmd). It ships with:

- BM25 full-text + vector similarity + cross-encoder rerank
- A built-in MCP server (`qmd mcp`)
- Multi-collection support (index your Logseq graph **and** other folders)
- Zero external dependencies — no Ollama, no Docker, no cloud

`logseq-qmd` wraps qmd as a Logseq plugin and adds what qmd alone cannot know: **the graph**. Every hit is enriched with block uuid, page properties, tags, backlinks, and journal date, and opens at the exact block when you click it.

## Features

- **⌘⇧P → QMD: Search** or `/qmd` slash command — search from anywhere
- **Three modes**: hybrid (best quality), BM25 (fastest), vector only
- **Click a result → opens at the block** in your graph
- **Multi-collection aware** — search your Logseq graph alongside other markdown folders (research papers, code docs, Pi memory, etc.)
- **Graph enrichment** — results include tags, backlink count, journal date, page properties, first block uuid
- **Dark/light theme aware** — uses Logseq's CSS variables

### Planned

- [ ] **MCP bridge** — expose a Logseq-aware MCP server that Claude Desktop / Cursor / agents can consume. Wraps `qmd mcp` and decorates every tool response with Logseq graph metadata.
- [ ] **Auto-reindex** — debounced `qmd update` on graph changes
- [ ] **DB-mode graph support** — currently targets Logseq file-mode (classic)
- [ ] **Cross-platform binary paths** — Linux and Windows install guides

## Install

### Prerequisites

1. **Install qmd**
   ```bash
   brew install tobi/tap/qmd
   qmd --version  # should print 2.0.1 or later
   ```

2. **Add your Logseq graph as a qmd collection**
   ```bash
   # Pages — where Logseq stores non-journal notes
   qmd collection add logseq-pages ~/path/to/your-graph/pages

   # Journals — daily notes
   qmd collection add logseq-journals ~/path/to/your-graph/journals

   qmd update && qmd embed
   ```
   Add as many other collections as you want (`logseq-knowledge/`, research, code docs, etc.) — they'll all be searchable from inside Logseq.

### Install the plugin

**From the Marketplace** (once published):
Settings → Plugins → Marketplace → search "qmd" → Install.

**From source / unpacked:**
```bash
git clone https://github.com/ofa1/logseq-qmd.git
cd logseq-qmd
npm install && npm run build
```
Then in Logseq: Settings → Advanced → enable Developer Mode → Plugins → "Load unpacked plugin" → pick the `logseq-qmd` folder.

## Configure

Settings → Plugins → QMD Search:

| Setting | Default | Notes |
|---|---|---|
| Path to qmd binary | *(auto-detect)* | Override if `qmd` isn't on `$PATH` |
| Default search mode | `query` | Hybrid with rerank. Slowest (~5-10s) but best quality. |
| Max results | 20 | |
| Debounce (ms) | 250 | Lower = more responsive, higher = fewer CLI calls |
| Enrich with Logseq metadata | on | Adds block uuid, tags, backlinks, journal date |

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│ Logseq desktop                                           │
│                                                          │
│  ┌──────────────┐    ┌──────────────────────────────┐    │
│  │ Search panel │◄──►│ logseq-qmd plugin            │    │
│  │  (⌘⇧P / /qmd)│    │                              │    │
│  └──────────────┘    │  ┌─ QmdClient ─────────────┐ │    │
│                      │  │ child_process → qmd CLI │ │    │
│                      │  └─────────────────────────┘ │    │
│                      │                              │    │
│                      │  ┌─ Enrichment ────────────┐ │    │
│                      │  │ logseq.Editor / DB      │ │    │
│                      │  │  → block uuid, tags,    │ │    │
│                      │  │     backlinks, props    │ │    │
│                      │  └─────────────────────────┘ │    │
│                      └──────────┬───────────────────┘    │
└─────────────────────────────────┼────────────────────────┘
                                  │
                         ┌────────▼────────┐
                         │  qmd binary     │
                         │  (BM25 + vec    │
                         │   + LLM rerank) │
                         └────────┬────────┘
                                  │
                         ┌────────▼────────┐
                         │ SQLite index    │
                         │ ~/.cache/qmd/   │
                         └─────────────────┘
```

### Why shell out to `qmd` instead of embedding it?

- **qmd is in active development.** Shelling out means we pick up every upstream improvement automatically — new embedding models, better rerankers, index format changes.
- **Respects user config.** Your `qmd collection` setup, model choices, and index location are untouched.
- **Plugin stays under 50 KB.** No bundled ML models in the Logseq plugin.

The trade-off is a per-call process startup cost (~30-50ms on Apple Silicon), which is negligible next to BM25 search (~100ms) and irrelevant next to rerank (~2s+).

## Roadmap — MCP bridge

Once the search UX is stable, the plugin will spawn a child `qmd mcp` process and expose a **Logseq-aware MCP server**. External agents (Claude Desktop, Cursor, etc.) will be able to call tools like:

```
qmd_search(query, mode) → enriched hits with page/block/tag metadata
qmd_get(block_uuid)     → full block content with ancestors + refs
qmd_backlinks(page)     → incoming refs from anywhere in the graph
```

This is the novel piece — every existing Logseq MCP server does CRUD over the HTTP API, and none enrich hybrid-search results with block-level metadata. See [`docs/design.md`](docs/design.md) for the full plan.

## Related projects

- **[qmd](https://github.com/tobi/qmd)** — the search engine this plugin wraps
- **[obsidian-semantic-mcp](https://github.com/aaronsb/obsidian-semantic-mcp)** — closest Obsidian equivalent
- **Logseq MCP servers** (all CRUD-focused, no semantic search):
  - [dailydaniel/logseq-mcp](https://github.com/dailydaniel/logseq-mcp)
  - [ergut/mcp-logseq](https://github.com/ergut/mcp-logseq)
  - [jimsynz/logseq-mcp-server](https://github.com/jimsynz/logseq-mcp-server)

## Contributing

PRs welcome. Please open an issue first for anything larger than a bug fix.

```bash
npm install
npm run dev       # watch-mode build → dist/
npm test          # vitest
npm run typecheck
```

To test changes end-to-end: load the `dist/` folder as an unpacked plugin in Logseq (Settings → Plugins → Load unpacked), then reload it whenever you rebuild.

## License

MIT © Omair Ahmed. See [LICENSE](LICENSE).
