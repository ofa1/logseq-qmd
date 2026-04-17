/**
 * qmd CLI wrapper.
 *
 * Shells out to the `qmd` binary and parses its JSON output. All calls are
 * async and never throw on non-zero exit — errors are returned as part of
 * the result so the UI can render them.
 *
 * `qmd` must be on $PATH, or its absolute path must be provided via the
 * `qmdPath` setting. Homebrew installs it at `/opt/homebrew/bin/qmd` on
 * Apple Silicon, `/usr/local/bin/qmd` on Intel.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';

const execFileAsync = promisify(execFile);

export interface QmdHit {
  docid: string;
  score: number;
  /** qmd URL of the form `qmd://<collection>/<relative-path>.md` */
  file: string;
  title: string;
  /** Human-readable collection context string. */
  context: string;
  /** Unified-diff-style snippet with line markers like `@@ -1,3 @@`. */
  snippet: string;
}

export interface QmdSearchResult {
  ok: boolean;
  hits: QmdHit[];
  durationMs: number;
  error?: string;
  /** Stderr from qmd (warnings, status messages). Always surfaced for debug. */
  stderr?: string;
}

export interface QmdClientOptions {
  /** Absolute path to the qmd binary. Falls back to `qmd` on $PATH. */
  binary?: string;
  /** Max execution time for a single qmd call, ms. Defaults to 30s. */
  timeoutMs?: number;
}

const DEFAULT_BINARY_CANDIDATES = [
  '/opt/homebrew/bin/qmd',
  '/usr/local/bin/qmd',
  'qmd',
];

export class QmdClient {
  private readonly binary: string;
  private readonly timeoutMs: number;

  constructor(opts: QmdClientOptions = {}) {
    this.binary = opts.binary ?? QmdClient.findBinary();
    this.timeoutMs = opts.timeoutMs ?? 30_000;
  }

  /**
   * Find the qmd binary. Checks common install paths, then falls back to
   * bare `qmd` (which the system resolver will look up on $PATH).
   */
  static findBinary(): string {
    for (const candidate of DEFAULT_BINARY_CANDIDATES) {
      if (candidate === 'qmd') return candidate;
      if (existsSync(candidate)) return candidate;
    }
    return 'qmd';
  }

  /**
   * Hybrid search (BM25 + vector + LLM rerank). This is qmd's recommended
   * mode. Slower than `search` but much higher quality.
   */
  async query(q: string): Promise<QmdSearchResult> {
    return this.run(['query', q, '--json']);
  }

  /** Fast BM25-only search. No LLM. ~100ms typical. */
  async search(q: string): Promise<QmdSearchResult> {
    return this.run(['search', q, '--json']);
  }

  /** Vector-only similarity search. No BM25, no rerank. */
  async vsearch(q: string): Promise<QmdSearchResult> {
    return this.run(['vsearch', q, '--json']);
  }

  /** Check that the binary is reachable and return its version. */
  async version(): Promise<string | null> {
    try {
      const { stdout } = await execFileAsync(this.binary, ['--version'], {
        timeout: 5_000,
      });
      return stdout.trim();
    } catch {
      return null;
    }
  }

  private async run(args: string[]): Promise<QmdSearchResult> {
    const started = Date.now();
    try {
      const { stdout, stderr } = await execFileAsync(this.binary, args, {
        timeout: this.timeoutMs,
        // qmd output can be large — bump from the default 1 MB buffer.
        maxBuffer: 16 * 1024 * 1024,
      });
      const hits = QmdClient.parseJson(stdout);
      return {
        ok: true,
        hits,
        durationMs: Date.now() - started,
        stderr: stderr?.trim() || undefined,
      };
    } catch (err: unknown) {
      const e = err as NodeJS.ErrnoException & {
        stdout?: string;
        stderr?: string;
      };
      return {
        ok: false,
        hits: [],
        durationMs: Date.now() - started,
        error: e.message,
        stderr: e.stderr?.toString().trim() || undefined,
      };
    }
  }

  /**
   * qmd prints progress/status lines to stdout BEFORE the JSON array on
   * some subcommands. Find the first `[` at the start of a line and parse
   * from there.
   */
  private static parseJson(stdout: string): QmdHit[] {
    const jsonStart = stdout.search(/^\[/m);
    const payload = jsonStart >= 0 ? stdout.slice(jsonStart) : stdout;
    const parsed = JSON.parse(payload);
    if (!Array.isArray(parsed)) return [];
    return parsed as QmdHit[];
  }
}
