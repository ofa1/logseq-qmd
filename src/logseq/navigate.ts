/**
 * Navigate Logseq to the page/block that a qmd hit points at.
 */

import '@logseq/libs';
import type { EnrichedHit } from './enrichment';

/**
 * Open a hit in Logseq. Prefers scrolling to the specific block if we
 * enriched one; otherwise falls back to opening the page.
 */
export async function openHit(hit: EnrichedHit): Promise<void> {
  if (!hit.pageName) {
    await logseq.UI.showMsg(
      `Hit is outside the Logseq graph: ${hit.file}`,
      'warning',
    );
    return;
  }
  if (hit.blockUuid) {
    await logseq.Editor.scrollToBlockInPage(hit.pageName, hit.blockUuid);
  } else {
    await logseq.App.pushState('page', { name: hit.pageName });
  }
}
