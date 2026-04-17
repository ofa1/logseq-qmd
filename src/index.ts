/**
 * logseq-qmd — entry point.
 *
 * Wires up:
 *   1. Settings schema (GUI form in Logseq → Plugins).
 *   2. Slash command `/qmd` + command palette entry (QMD: Search graph).
 *   3. Search panel UI that shells out to the `qmd` CLI.
 *   4. Logseq-aware enrichment (block uuid, tags, backlinks, journal date).
 *
 * See README.md for architecture and the MCP bridge roadmap.
 */

import '@logseq/libs';
import { QmdClient } from './qmd/client';
import type { QmdHit } from './qmd/client';
import { enrichHits, type EnrichedHit } from './logseq/enrichment';
import { registerPanel, type SearchMode } from './ui/panel';
import { SETTINGS_SCHEMA, getSettings } from './settings';

async function main(): Promise<void> {
  logseq.useSettingsSchema(SETTINGS_SCHEMA);

  const settings = getSettings();
  const client = new QmdClient({
    binary: settings.qmdPath || undefined,
  });

  // Verify the qmd binary is reachable. Surface an actionable error if not.
  const version = await client.version();
  if (!version) {
    logseq.UI.showMsg(
      `[QMD] Could not find the \`qmd\` binary. Install it with \`brew install tobi/tap/qmd\` or set "Path to qmd binary" in plugin settings.`,
      'error',
      { timeout: 0 },
    );
    return;
  }
  console.log(`[logseq-qmd] using qmd ${version}`);

  const doSearch = async (
    query: string,
    mode: SearchMode,
  ): Promise<EnrichedHit[]> => {
    const result = await runSearch(client, query, mode);
    if (!result.ok) {
      logseq.UI.showMsg(`[QMD] ${result.error ?? 'search failed'}`, 'error');
      return [];
    }
    const hits = result.hits.slice(0, getSettings().maxResults);
    if (!getSettings().enableEnrichment) return hits;
    try {
      return await enrichHits(hits);
    } catch (err) {
      console.warn('[logseq-qmd] enrichment failed — returning raw hits', err);
      return hits;
    }
  };

  registerPanel(doSearch);

  logseq.UI.showMsg(`[QMD] Loaded. qmd ${version} — press ⌘⇧P → "QMD: Search".`);
}

async function runSearch(
  client: QmdClient,
  query: string,
  mode: SearchMode,
): Promise<{ ok: boolean; hits: QmdHit[]; error?: string }> {
  switch (mode) {
    case 'search':
      return client.search(query);
    case 'vsearch':
      return client.vsearch(query);
    case 'query':
    default:
      return client.query(query);
  }
}

logseq.ready(main).catch((err) => {
  console.error('[logseq-qmd] fatal', err);
});
