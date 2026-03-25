import { createWriteStream } from 'node:fs';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import * as http from 'node:http';
import * as https from 'node:https';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..', '..');
const DEFAULT_DOCS_URL = 'https://nightly.link/godotengine/godot-docs/workflows/build_offline_docs/master/godot-docs-html-stable.zip';

interface SearchIndexShape {
  docnames?: string[];
  filenames?: string[];
  alltitles?: Record<string, Array<[number, string | null]>>;
}

export interface DocsStatus {
  docsUrl: string;
  docsDirectory: string;
  extractedDirectory: string;
  zipPath: string;
  extracted: boolean;
  zipPresent: boolean;
  indexedPages: number;
}

export class GodotDocsManager {
  private searchIndex: SearchIndexShape | null = null;

  readonly docsUrl = process.env.GODOTPAL_DOCS_URL || DEFAULT_DOCS_URL;
  readonly docsDirectory = join(REPO_ROOT, 'godot_doc');
  readonly nestedExtractedDirectory = join(this.docsDirectory, 'godot-docs-html-stable');
  readonly zipPath = join(this.docsDirectory, 'godot-docs-html-stable.zip');

  async ensureAvailable(forceDownload = false, forceIndex = false): Promise<DocsStatus> {
    mkdirSync(this.docsDirectory, { recursive: true });

    const needsExtract = forceDownload || !this.hasExtractedDocs();
    if (needsExtract) {
      if (forceDownload || !existsSync(this.zipPath)) {
        await this.downloadFile(this.docsUrl, this.zipPath);
      }

      await this.extractZip(this.zipPath, this.docsDirectory);
      this.searchIndex = null;
    }

    if (this.hasExtractedDocs()) {
      this.deleteZipIfPresent();
    }

    if (forceIndex) {
      await this.getSearchIndex();
    }

    return await this.status();
  }

  async status(): Promise<DocsStatus> {
    const extractedDirectory = this.getExtractedDirectory();
    let indexedPages = 0;
    if (existsSync(this.getSearchIndexPath())) {
      try {
        const index = await this.getSearchIndex();
        indexedPages = index.docnames?.length || index.filenames?.length || 0;
      } catch {
        indexedPages = 0;
      }
    }

    return {
      docsUrl: this.docsUrl,
      docsDirectory: this.docsDirectory,
      extractedDirectory,
      zipPath: this.zipPath,
      extracted: this.hasExtractedDocs(),
      zipPresent: existsSync(this.zipPath),
      indexedPages,
    };
  }

  async search(query: string, limit = 8): Promise<Array<Record<string, unknown>>> {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
      throw new Error('query must be a non-empty string');
    }

    const searchIndex = await this.getSearchIndex();
    const docnames = searchIndex.docnames || [];
    const filenames = searchIndex.filenames || [];
    const alltitles = searchIndex.alltitles || {};
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);

    const ranked = Object.entries(alltitles)
      .map(([title, refs]) => {
        const firstRef = refs[0];
        const docId = firstRef?.[0];
        const anchor = firstRef?.[1];
        const path = this.resolveDocPath(docId, filenames, docnames, anchor);
        const loweredTitle = title.toLowerCase();
        let score = 0;
        if (loweredTitle.includes(normalizedQuery)) {
          score += 60;
        }
        for (const term of terms) {
          if (loweredTitle.includes(term)) {
            score += 15;
          }
          if (path.toLowerCase().includes(term)) {
            score += 10;
          }
        }
        return {
          title,
          path,
          score,
        };
      })
      .filter((entry) => entry.score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, limit)
      .map((entry) => ({
        title: entry.title,
        path: entry.path,
        score: entry.score,
      }));

    return ranked;
  }

  async readPage(relativePath?: string, symbol?: string, maxChars = 12000): Promise<Record<string, unknown>> {
    let targetPath = relativePath?.trim();

    if (!targetPath && symbol) {
      const classPage = `classes/class_${symbol.trim().toLowerCase()}.html`;
      if (existsSync(join(this.getExtractedDirectory(), classPage))) {
        targetPath = classPage;
      }
    }

    if (!targetPath && symbol) {
      const results = await this.search(symbol, 1);
      targetPath = typeof results[0]?.path === 'string' ? results[0].path : undefined;
    }

    if (!targetPath) {
      throw new Error('Provide relativePath or symbol.');
    }

    const docsRoot = this.getExtractedDirectory();
    const sanitizedTarget = targetPath.split('#')[0];
    const fullPath = resolve(docsRoot, sanitizedTarget);
    if (!fullPath.startsWith(docsRoot)) {
      throw new Error('Requested path is outside the docs directory.');
    }
    if (!existsSync(fullPath)) {
      throw new Error(`Doc page not found: ${targetPath}`);
    }

    const html = readFileSync(fullPath, 'utf8');
    return {
      path: targetPath,
      title: this.extractTitle(html, targetPath),
      text: this.cleanHtml(html).slice(0, maxChars),
    };
  }

  private hasExtractedDocs(): boolean {
    return existsSync(join(this.docsDirectory, 'index.html')) || existsSync(join(this.nestedExtractedDirectory, 'index.html'));
  }

  private getExtractedDirectory(): string {
    if (existsSync(join(this.nestedExtractedDirectory, 'index.html'))) {
      return this.nestedExtractedDirectory;
    }

    return this.docsDirectory;
  }

  private getSearchIndexPath(): string {
    return join(this.getExtractedDirectory(), 'searchindex.js');
  }

  private async getSearchIndex(): Promise<SearchIndexShape> {
    if (this.searchIndex) {
      return this.searchIndex;
    }

    const searchIndexPath = this.getSearchIndexPath();
    if (!existsSync(searchIndexPath)) {
      throw new Error(`Sphinx search index not found: ${searchIndexPath}`);
    }

    const raw = readFileSync(searchIndexPath, 'utf8').trim();
    const prefix = 'Search.setIndex(';
    const suffix = ')';
    if (!raw.startsWith(prefix) || !raw.endsWith(suffix)) {
      throw new Error('Unexpected Sphinx search index format.');
    }

    const jsonText = raw.slice(prefix.length, raw.length - suffix.length);
    this.searchIndex = JSON.parse(jsonText) as SearchIndexShape;
    return this.searchIndex;
  }

  private resolveDocPath(
    docId: number | undefined,
    filenames: string[],
    docnames: string[],
    anchor: string | null | undefined,
  ): string {
    const rawPath = (typeof docId === 'number' && (filenames[docId] || docnames[docId]))
      ? (filenames[docId] || `${docnames[docId]}.html`)
      : 'index.html';
    const basePath = rawPath.endsWith('.rst') ? `${rawPath.slice(0, -4)}.html` : rawPath;

    return anchor ? `${basePath}#${anchor}` : basePath;
  }

  private extractTitle(html: string, fallback: string): string {
    const match = html.match(/<title>(.*?)<\/title>/is);
    return match?.[1]?.replace(/\s+/g, ' ').trim() || fallback;
  }

  private cleanHtml(html: string): string {
    return this.decodeEntities(
      html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    );
  }

  private decodeEntities(text: string): string {
    return text
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  private async downloadFile(url: string, destination: string, redirectsRemaining = 5): Promise<void> {
    await new Promise<void>((resolvePromise, rejectPromise) => {
      const client = url.startsWith('https:') ? https : http;
      const request = client.get(url, (response) => {
        const statusCode = response.statusCode ?? 0;
        if (statusCode >= 300 && statusCode < 400 && response.headers.location) {
          response.resume();
          if (redirectsRemaining <= 0) {
            rejectPromise(new Error(`Too many redirects downloading docs from ${url}`));
            return;
          }
          const nextUrl = new URL(response.headers.location, url).toString();
          this.downloadFile(nextUrl, destination, redirectsRemaining - 1).then(resolvePromise, rejectPromise);
          return;
        }

        if (statusCode !== 200) {
          response.resume();
          rejectPromise(new Error(`Failed downloading docs from ${url}. HTTP ${statusCode}.`));
          return;
        }

        const output = createWriteStream(destination);
        response.pipe(output);
        output.on('finish', () => {
          output.close();
          resolvePromise();
        });
        output.on('error', rejectPromise);
      });

      request.on('error', rejectPromise);
    });
  }

  private async extractZip(zipPath: string, destination: string): Promise<void> {
    if (!existsSync(zipPath)) {
      throw new Error(`Zip archive not found: ${zipPath}`);
    }

    mkdirSync(destination, { recursive: true });

    await execFileAsync('tar', ['-xf', zipPath, '-C', destination]);
  }

  private deleteZipIfPresent(): void {
    if (existsSync(this.zipPath)) {
      unlinkSync(this.zipPath);
    }
  }
}
