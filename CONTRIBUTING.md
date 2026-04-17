# Contributing

Thanks for your interest! This plugin is small and the codebase is still forming, so contributions are especially welcome.

## Quick start

```bash
git clone https://github.com/ofa1/logseq-qmd.git
cd logseq-qmd
npm install
npm run dev   # watch build
```

To load the in-development build in Logseq: Settings → Advanced → enable Developer Mode → Plugins → "Load unpacked plugin" → select the `logseq-qmd/` folder (not `dist/`).

Reload the plugin after each rebuild (Plugins → ⟳).

## Code style

- TypeScript strict mode.
- No runtime dependencies other than `@logseq/libs`. If a PR adds a dependency, include a justification in the description.
- Keep modules under ~300 lines; split if they grow past that.
- Prefer vanilla DOM over frameworks in UI code — the plugin runs inside Logseq's renderer and we want to stay fast and small.
- Document the **why** in comments, not the what.

## Before you open a PR

```bash
npm run typecheck
npm test
npm run build
```

All three should pass. CI runs them on Node 20 and 22.

## Issues

For bugs, please include:
- Logseq version
- OS and architecture
- `qmd --version`
- Output of `qmd status` (redact paths if needed)
- Plugin settings (Settings → Plugins → QMD Search)
- Steps to reproduce

For features, please describe the use case first. The plugin tries to stay small and focused, so not every feature is a good fit — but if your use case is compelling it probably is.

## Roadmap

See [`docs/design.md`](docs/design.md) for the phased roadmap. The MCP bridge (Phase 3) is the biggest open piece and a great first project if you want to contribute something substantial.
