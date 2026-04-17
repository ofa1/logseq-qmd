/**
 * Pure helpers for mapping between qmd file paths and Logseq page names.
 *
 * Kept in a separate module (free of `@logseq/libs` imports) so it's easy
 * to unit-test without a browser/Logseq environment.
 */

/**
 * Map a qmd relative path to a Logseq page name.
 *
 * - Journals: `2025_11_10.md` → `2025-11-10`
 * - Pages:    `knowledge___load-testing.md` → `knowledge/load-testing`
 *             (Logseq escapes `/` in page names as `___` in filenames.)
 *
 * Returns `null` for non-Logseq collections.
 */
export function qmdPathToPageName(
  path: string,
  collection: string,
): string | null {
  const withoutExt = path.replace(/\.md$/, '');
  if (collection === 'logseq-journals') {
    return withoutExt.replace(/_/g, '-');
  }
  if (collection === 'logseq-pages') {
    const filename = withoutExt.split('/').pop() ?? withoutExt;
    return filename.replace(/___/g, '/');
  }
  return null;
}
