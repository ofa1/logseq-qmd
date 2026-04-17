import { describe, it, expect } from 'vitest';
import { parseQmdUrl, isLogseqCollection } from '../src/qmd/url';

describe('parseQmdUrl', () => {
  it('parses a page URL', () => {
    expect(parseQmdUrl('qmd://logseq-pages/knowledge/load-testing.md')).toEqual(
      {
        collection: 'logseq-pages',
        path: 'knowledge/load-testing.md',
        basename: 'load-testing',
      },
    );
  });

  it('parses a journal URL', () => {
    expect(parseQmdUrl('qmd://logseq-journals/2025-11-10.md')).toEqual({
      collection: 'logseq-journals',
      path: '2025-11-10.md',
      basename: '2025-11-10',
    });
  });

  it('returns null for non-qmd URLs', () => {
    expect(parseQmdUrl('file:///tmp/foo.md')).toBeNull();
    expect(parseQmdUrl('qmd:/not-a-url')).toBeNull();
  });

  it('handles nested paths', () => {
    expect(
      parseQmdUrl('qmd://pi-memory/history/daily/2026-03/2026-03-09.md'),
    ).toEqual({
      collection: 'pi-memory',
      path: 'history/daily/2026-03/2026-03-09.md',
      basename: '2026-03-09',
    });
  });
});

describe('isLogseqCollection', () => {
  it('recognizes pages and journals', () => {
    expect(isLogseqCollection('logseq-pages')).toBe(true);
    expect(isLogseqCollection('logseq-journals')).toBe(true);
  });
  it('rejects everything else', () => {
    expect(isLogseqCollection('logseq-knowledge')).toBe(false);
    expect(isLogseqCollection('pi-memory')).toBe(false);
    expect(isLogseqCollection('')).toBe(false);
  });
});
