/**
 * Logseq graph enrichment.
 *
 * Given a qmd hit pointing at a Logseq page or journal, look up the block
 * uuids, page properties, tags, and backlinks that qmd alone cannot know.
 *
 * This is the core differentiator of logseq-qmd: every other hybrid-search
 * plugin on Logseq/Obsidian returns raw snippets. We return graph-aware
 * results that agents and humans can navigate directly.
 */

import '@logseq/libs';
import type { BlockEntity, PageEntity } from '@logseq/libs/dist/LSPlugin';
import { parseQmdUrl, isLogseqCollection } from '../qmd/url';
import { qmdPathToPageName } from './paths';
import type { QmdHit } from '../qmd/client';

export { qmdPathToPageName } from './paths';

export interface EnrichedHit extends QmdHit {
  /** Logseq page name if the hit is in a logseq-* collection. */
  pageName?: string;
  /** Best-guess Logseq block uuid for the snippet (first block on the matched line). */
  blockUuid?: string;
  /** Tags on the page (from `tags::` property, `#tag` inline, or page-ref links). */
  tags?: string[];
  /** Page-level properties (`key:: value` at the top of a page). */
  properties?: Record<string, unknown>;
  /** Count of pages linking to this one. */
  backlinkCount?: number;
  /** Journal date (YYYY-MM-DD) if the hit is in logseq-journals. */
  journalDate?: string;
}

/**
 * Enrich a single qmd hit with Logseq graph metadata. Returns the hit
 * unmodified if it's not in a Logseq collection or the page cannot be
 * resolved.
 */
export async function enrichHit(hit: QmdHit): Promise<EnrichedHit> {
  const parsed = parseQmdUrl(hit.file);
  if (!parsed || !isLogseqCollection(parsed.collection)) {
    return hit;
  }

  const pageName = qmdPathToPageName(parsed.path, parsed.collection);
  if (!pageName) return hit;

  try {
    const page = (await logseq.Editor.getPage(pageName)) as
      | PageEntity
      | null;
    if (!page) return { ...hit, pageName };

    const [blocks, backlinks] = await Promise.all([
      logseq.Editor.getPageBlocksTree(pageName) as Promise<BlockEntity[]>,
      getBacklinkCount(pageName),
    ]);

    const firstBlockUuid = flatten(blocks)[0]?.uuid;
    const tags = extractTags(page, blocks);
    const properties = (page.properties ?? {}) as Record<string, unknown>;

    return {
      ...hit,
      pageName,
      blockUuid: firstBlockUuid,
      tags,
      properties,
      backlinkCount: backlinks,
      journalDate:
        parsed.collection === 'logseq-journals'
          ? pageName
          : undefined,
    };
  } catch (err) {
    console.warn('[logseq-qmd] enrichment failed for', pageName, err);
    return { ...hit, pageName };
  }
}

/**
 * Enrich many hits in parallel. Failures on individual hits don't fail the
 * batch — enrichHit already catches and downgrades to a partial hit.
 */
export async function enrichHits(hits: QmdHit[]): Promise<EnrichedHit[]> {
  return Promise.all(hits.map(enrichHit));
}

async function getBacklinkCount(pageName: string): Promise<number> {
  try {
    // DataScript query — `:block/refs` contains refs for both pages and blocks.
    const result = (await logseq.DB.datascriptQuery(
      `[:find (count ?b)
        :where
        [?p :block/name "${pageName.toLowerCase()}"]
        [?b :block/refs ?p]]`,
    )) as unknown;
    if (Array.isArray(result) && Array.isArray(result[0])) {
      return Number(result[0][0]) || 0;
    }
    return 0;
  } catch {
    return 0;
  }
}

function flatten(blocks: BlockEntity[]): BlockEntity[] {
  const out: BlockEntity[] = [];
  const walk = (bs: BlockEntity[]) => {
    for (const b of bs) {
      out.push(b);
      if (b.children?.length) walk(b.children as BlockEntity[]);
    }
  };
  walk(blocks);
  return out;
}

function extractTags(page: PageEntity, blocks: BlockEntity[]): string[] {
  const tags = new Set<string>();
  const pageTags = (page.properties as Record<string, unknown> | undefined)
    ?.tags;
  if (Array.isArray(pageTags)) {
    for (const t of pageTags) tags.add(String(t));
  }
  // Inline #hashtags on the first few blocks (cheap, not exhaustive).
  for (const b of flatten(blocks).slice(0, 50)) {
    const content = b.content ?? '';
    for (const m of content.matchAll(/(?:^|\s)#([\w-]+)/g)) {
      tags.add(m[1]);
    }
  }
  return [...tags];
}
