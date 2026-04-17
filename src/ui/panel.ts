/**
 * Search panel UI.
 *
 * Rendered as a floating Logseq panel via `logseq.provideUI`. Intentionally
 * dependency-free — no React — so the plugin stays under 50 KB.
 */

import '@logseq/libs';
import type { EnrichedHit } from '../logseq/enrichment';
import { openHit } from '../logseq/navigate';

const PANEL_ID = 'logseq-qmd-panel';

type SearchHandler = (query: string, mode: SearchMode) => Promise<EnrichedHit[]>;
export type SearchMode = 'query' | 'search' | 'vsearch';

export function registerPanel(search: SearchHandler): void {
  logseq.provideStyle(styles());

  let openState = false;

  const render = (body: string) => {
    logseq.provideUI({
      key: PANEL_ID,
      path: '#app-container',
      template: `
        <div class="qmd-panel" id="${PANEL_ID}-root">
          <div class="qmd-header">
            <input
              type="text"
              class="qmd-input"
              placeholder="Search your graph (qmd hybrid)…"
              data-on-click="qmdFocusInput"
              autofocus
            />
            <select class="qmd-mode" data-on-change="qmdModeChanged">
              <option value="query">Hybrid (BM25 + vector + rerank)</option>
              <option value="search">Fast (BM25 only)</option>
              <option value="vsearch">Vector only</option>
            </select>
            <button class="qmd-close" data-on-click="qmdClose">×</button>
          </div>
          <div class="qmd-body">${body}</div>
        </div>
      `,
    });
  };

  const open = () => {
    openState = true;
    render(emptyState());
    // Wire up events after the DOM lands.
    queueMicrotask(attachInputHandler);
  };

  const close = () => {
    openState = false;
    logseq.provideUI({ key: PANEL_ID, template: '' });
  };

  // Logseq exposes handler hooks via `data-on-click="fnName"` →
  // `logseq.provideModel({ fnName: () => {} })`.
  logseq.provideModel({
    qmdClose: () => close(),
    qmdFocusInput: () => {},
    qmdModeChanged: () => {
      const sel = document.querySelector<HTMLSelectElement>(
        `#${PANEL_ID}-root .qmd-mode`,
      );
      currentMode = (sel?.value as SearchMode) ?? 'query';
    },
    qmdOpenHit: async (_e: unknown, { dataset }: HTMLElement) => {
      const idx = Number(dataset.idx);
      const hit = lastResults[idx];
      if (hit) await openHit(hit);
    },
  });

  let currentMode: SearchMode = 'query';
  let lastResults: EnrichedHit[] = [];
  let lastQuery = '';

  function attachInputHandler(): void {
    const root = document.getElementById(`${PANEL_ID}-root`);
    if (!root) return;
    const input = root.querySelector<HTMLInputElement>('.qmd-input');
    if (!input) return;
    input.focus();

    let timer: number | undefined;
    input.addEventListener('input', (ev) => {
      const q = (ev.target as HTMLInputElement).value.trim();
      lastQuery = q;
      window.clearTimeout(timer);
      if (!q) {
        render(emptyState());
        queueMicrotask(attachInputHandler);
        return;
      }
      render(loadingState(q));
      timer = window.setTimeout(async () => {
        const hits = await search(q, currentMode);
        if (lastQuery !== q) return; // stale
        lastResults = hits;
        render(resultsState(hits, q));
        queueMicrotask(attachInputHandler);
      }, 250);
    });
  }

  logseq.App.registerCommandPalette(
    { key: 'qmd-search', label: 'QMD: Search graph' },
    () => (openState ? close() : open()),
  );
  logseq.Editor.registerSlashCommand('qmd', async () => {
    if (!openState) open();
  });
}

function emptyState(): string {
  return `<div class="qmd-empty">
    Type to search across pages, journals, and linked collections.
    <div class="qmd-hint">
      Hybrid mode combines BM25 + semantic vectors with LLM rerank.
    </div>
  </div>`;
}

function loadingState(q: string): string {
  return `<div class="qmd-loading">Searching for <b>${escapeHtml(q)}</b>…</div>`;
}

function resultsState(hits: EnrichedHit[], q: string): string {
  if (!hits.length) {
    return `<div class="qmd-empty">No hits for <b>${escapeHtml(q)}</b>.</div>`;
  }
  return `<ol class="qmd-results">
    ${hits
      .map(
        (h, i) => `
      <li class="qmd-hit" data-idx="${i}" data-on-click="qmdOpenHit">
        <div class="qmd-hit-title">
          <span class="qmd-score">${h.score.toFixed(2)}</span>
          ${escapeHtml(h.pageName ?? h.title)}
        </div>
        <div class="qmd-hit-meta">
          <span class="qmd-collection">${escapeHtml(collectionLabel(h.file))}</span>
          ${h.tags?.length ? `<span class="qmd-tags">${h.tags.slice(0, 4).map((t) => `#${escapeHtml(t)}`).join(' ')}</span>` : ''}
          ${h.backlinkCount ? `<span class="qmd-backlinks">⇽ ${h.backlinkCount}</span>` : ''}
        </div>
        <div class="qmd-snippet">${renderSnippet(h.snippet)}</div>
      </li>`,
      )
      .join('')}
  </ol>`;
}

function collectionLabel(file: string): string {
  const m = file.match(/^qmd:\/\/([^/]+)\//);
  return m?.[1] ?? 'unknown';
}

function renderSnippet(snippet: string): string {
  const cleaned = snippet
    .replace(/^@@.*?@@\s*/m, '')
    .split('\n')
    .slice(0, 4)
    .map((l) => escapeHtml(l.replace(/^[-+]\s?/, '')))
    .join('<br/>');
  return cleaned;
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        c
      ]!),
  );
}

function styles(): string {
  return `
    .qmd-panel {
      position: fixed;
      top: 10vh;
      left: 50%;
      transform: translateX(-50%);
      width: min(780px, 90vw);
      max-height: 75vh;
      background: var(--ls-secondary-background-color, #1e1e1e);
      color: var(--ls-primary-text-color, #e0e0e0);
      border: 1px solid var(--ls-border-color, #444);
      border-radius: 8px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.5);
      z-index: 9999;
      display: flex;
      flex-direction: column;
      font-family: var(--ls-font-family, -apple-system, system-ui, sans-serif);
    }
    .qmd-header {
      display: flex;
      gap: 8px;
      padding: 10px;
      border-bottom: 1px solid var(--ls-border-color, #444);
    }
    .qmd-input {
      flex: 1;
      padding: 6px 10px;
      font-size: 14px;
      background: var(--ls-primary-background-color, #111);
      color: inherit;
      border: 1px solid var(--ls-border-color, #444);
      border-radius: 4px;
    }
    .qmd-mode {
      font-size: 12px;
      background: var(--ls-primary-background-color, #111);
      color: inherit;
      border: 1px solid var(--ls-border-color, #444);
      border-radius: 4px;
      padding: 4px;
    }
    .qmd-close {
      background: transparent;
      border: 0;
      color: inherit;
      font-size: 20px;
      cursor: pointer;
      padding: 0 8px;
    }
    .qmd-body {
      overflow-y: auto;
      padding: 8px;
    }
    .qmd-empty, .qmd-loading {
      padding: 24px;
      text-align: center;
      opacity: 0.7;
    }
    .qmd-hint {
      margin-top: 8px;
      font-size: 11px;
      opacity: 0.6;
    }
    .qmd-results { list-style: none; margin: 0; padding: 0; }
    .qmd-hit {
      padding: 10px;
      border-bottom: 1px solid var(--ls-border-color, #333);
      cursor: pointer;
    }
    .qmd-hit:hover { background: var(--ls-tertiary-background-color, #2a2a2a); }
    .qmd-hit-title { font-weight: 600; }
    .qmd-score {
      display: inline-block;
      min-width: 36px;
      margin-right: 6px;
      padding: 1px 4px;
      font-size: 11px;
      background: var(--ls-active-primary-color, #4b8bf4);
      color: white;
      border-radius: 3px;
    }
    .qmd-hit-meta {
      font-size: 11px;
      opacity: 0.7;
      margin: 4px 0;
      display: flex;
      gap: 10px;
    }
    .qmd-snippet {
      font-size: 12px;
      opacity: 0.85;
      margin-top: 4px;
      padding: 6px;
      background: var(--ls-primary-background-color, #111);
      border-radius: 4px;
      line-height: 1.5;
    }
  `;
}
