import { describe, it, expect } from 'vitest';
import { qmdPathToPageName } from '../src/logseq/paths';

describe('qmdPathToPageName', () => {
  it('converts a journal filename to a dash-separated date', () => {
    expect(qmdPathToPageName('2025_11_10.md', 'logseq-journals')).toBe(
      '2025-11-10',
    );
  });

  it('unescapes triple-underscore slashes in page names', () => {
    expect(
      qmdPathToPageName('knowledge___load-testing.md', 'logseq-pages'),
    ).toBe('knowledge/load-testing');
  });

  it('strips folder hierarchy before decoding', () => {
    expect(qmdPathToPageName('nested/dir/foo.md', 'logseq-pages')).toBe('foo');
  });

  it('returns null for non-Logseq collections', () => {
    expect(qmdPathToPageName('foo.md', 'pi-memory')).toBeNull();
    expect(qmdPathToPageName('bar.md', 'logseq-knowledge')).toBeNull();
  });
});
