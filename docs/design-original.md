# Design notes

## Why a plugin, not a standalone MCP server?

qmd already ships with `qmd mcp` — a working stdio MCP server. Any MCP client (Claude Desktop, Cursor, Pi, etc.) can point at that binary today and get hybrid search over your markdown collections.

So why build a Logseq plugin at all? Two reasons:

### 1. In-graph UX

An MCP server gives you search in your *agent's* UI. It doesn't give you search inside Logseq itself. The plugin adds:

- A slash command (`/qmd`) and command palette entry
- A search panel that respects your theme
- "Click a hit → jump to the block" navigation

These are things the MCP server, by architecture, cannot do.

### 2. Graph-aware enrichment

qmd sees your graph as a pile of markdown files. It doesn't know that `2025_11_10.md` is Monday's journal, that the line it matched is part of block `5f3e...`, or that this page has 12 backlinks. Logseq knows all of that.

The plugin bridges the gap: every qmd hit is decorated with `pageName`, `blockUuid`, `tags`, `backlinkCount`, `journalDate`, and page properties. This is the piece that no other Logseq or Obsidian plugin does — they either do graph CRUD *or* semantic search, never both together.

## Phases

### Phase 1 — Search UI (this release)

- `QmdClient` — shells out to `qmd query|search|vsearch --json`
- `enrichHit` — maps qmd URL → Logseq page → block/tags/backlinks
- Panel UI with slash command + command palette

### Phase 2 — Auto-reindex

Debounce `logseq.DB.onChanged` to 30 s windows, run `qmd update` in a child process. Off by default — qmd's on-demand indexing is already fast.

### Phase 3 — MCP bridge

The flagship feature. Spawn `qmd mcp` as a child, bridge its stdio to either:

- **Transparent pass-through** (easy): forward MCP requests verbatim, decorate responses with Logseq metadata before returning.
- **Wrapper server** (more work): expose our own tool set (`qmd_search`, `qmd_get`, `qmd_backlinks`, `qmd_related`, etc.) that internally calls both qmd AND the Logseq API.

Leaning toward **wrapper server**, because the MCP tool surface is the primary UX for agents and we want it to be Logseq-native. Example tools:

```
qmd_search(query, mode?, collection?, limit?)
  → [{score, page, block_uuid, snippet, tags, backlinks}]

qmd_related(page_name, limit?)
  → semantically similar pages ranked by embedding similarity

qmd_backlinks(page_name)
  → incoming references from anywhere in the graph

qmd_get_block(block_uuid)
  → block content + ancestors + children + refs
```

### Phase 4 — HTTP/SSE bridge

Optional. Exposes the same MCP surface on `http://localhost:<port>/mcp` for browser-side consumers (e.g. Quick-hosted web apps, Shopify Sidekick). Localhost-only; never auto-exposed.

## Non-goals

- **Replacing Logseq's native search.** Logseq's built-in search is fast and good at what it does. `logseq-qmd` is additive.
- **Embedding the search engine in the plugin.** Shelling out to qmd keeps the plugin tiny and lets upstream improvements flow in automatically.
- **Mobile/web Logseq support.** The plugin uses Node `child_process`. Desktop only.
- **DB-mode support in v0.x.** Targeting classic file-mode first; DB mode API is still evolving.

## Open questions

- **Block-uuid accuracy.** Current implementation returns the first block on a matched page. Better: parse qmd's `@@ -L,N @@` line markers from the snippet and find the Logseq block that owns that line range. Needs a reliable file↔block-offset map; qmd doesn't surface one today.
- **Cross-collection navigation.** When a hit is in `pi-memory` (not the Logseq graph), should we open it in an external editor? Show it inline in the panel? Copy the path? TBD.
- **Rerank latency vs UX.** qmd's LLM rerank can take 2-10s. Current UX is a full-panel spinner. Better: stream BM25 hits immediately, then refine with reranked order when it lands.
