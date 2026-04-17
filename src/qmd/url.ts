/**
 * Parse qmd:// URLs.
 *
 * qmd formats file references as `qmd://<collection>/<relative-path>.md`.
 * Example: `qmd://logseq-pages/knowledge/load-testing.md`
 */

export interface ParsedQmdUrl {
  collection: string;
  /** Path relative to the collection root, including the .md suffix. */
  path: string;
  /** Filename without extension. */
  basename: string;
}

const QMD_URL_RE = /^qmd:\/\/([^/]+)\/(.+)$/;

export function parseQmdUrl(url: string): ParsedQmdUrl | null {
  const m = url.match(QMD_URL_RE);
  if (!m) return null;
  const [, collection, path] = m;
  const basename = path.replace(/\.md$/, '').split('/').pop() ?? path;
  return { collection, path, basename };
}

/**
 * True if this qmd URL points at a file inside a Logseq graph (pages or
 * journals). `logseq-knowledge`, `pi-memory`, etc. are NOT Logseq graphs
 * even though they may live nearby.
 */
export function isLogseqCollection(collection: string): boolean {
  return collection === 'logseq-pages' || collection === 'logseq-journals';
}
