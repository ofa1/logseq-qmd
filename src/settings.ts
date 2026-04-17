/**
 * Plugin settings schema.
 *
 * Logseq renders these as a GUI form under Plugins → Settings.
 */

import '@logseq/libs';
import type { SettingSchemaDesc } from '@logseq/libs/dist/LSPlugin';

export interface Settings {
  qmdPath: string;
  defaultMode: 'query' | 'search' | 'vsearch';
  maxResults: number;
  debounceMs: number;
  enableEnrichment: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  qmdPath: '',
  defaultMode: 'query',
  maxResults: 20,
  debounceMs: 250,
  enableEnrichment: true,
};

export const SETTINGS_SCHEMA: SettingSchemaDesc[] = [
  {
    key: 'qmdPath',
    type: 'string',
    default: '',
    title: 'Path to qmd binary',
    description:
      'Absolute path to the qmd executable. Leave blank to auto-detect (checks /opt/homebrew/bin/qmd, /usr/local/bin/qmd, then $PATH).',
  },
  {
    key: 'defaultMode',
    type: 'enum',
    default: 'query',
    enumChoices: ['query', 'search', 'vsearch'],
    enumPicker: 'radio',
    title: 'Default search mode',
    description:
      'query = hybrid (BM25 + vector + LLM rerank, best quality, ~10s). search = BM25 only (fastest, ~100ms). vsearch = vector only.',
  },
  {
    key: 'maxResults',
    type: 'number',
    default: 20,
    title: 'Max results',
    description: 'Maximum number of hits to display in the search panel.',
  },
  {
    key: 'debounceMs',
    type: 'number',
    default: 250,
    title: 'Debounce (ms)',
    description:
      'Wait this long after the last keystroke before firing the search. Lower = more responsive, higher = fewer calls.',
  },
  {
    key: 'enableEnrichment',
    type: 'boolean',
    default: true,
    title: 'Enrich results with Logseq metadata',
    description:
      'When a hit is inside a Logseq graph, look up block uuid, tags, backlinks, and journal date. Slightly slower but much more useful.',
  },
];

export function getSettings(): Settings {
  const raw = logseq.settings ?? {};
  return { ...DEFAULT_SETTINGS, ...(raw as Partial<Settings>) };
}
