import { createWriteStream, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as http from 'node:http';
import * as https from 'node:https';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = resolve(__dirname, '..');
const docsUrl = process.env.GODOTPAL_DOCS_URL || 'https://nightly.link/godotengine/godot-docs/workflows/build_offline_docs/master/godot-docs-html-stable.zip';
const docsDirectory = join(repoRoot, 'godot_doc');
const nestedExtractedDirectory = join(docsDirectory, 'godot-docs-html-stable');
const zipPath = join(docsDirectory, 'godot-docs-html-stable.zip');
const forceDownload = process.argv.includes('--force-download');

function hasExtractedDocs() {
  return existsSync(join(docsDirectory, 'index.html')) || existsSync(join(nestedExtractedDirectory, 'index.html'));
}

function getExtractedDirectory() {
  if (existsSync(join(nestedExtractedDirectory, 'index.html'))) {
    return nestedExtractedDirectory;
  }

  return docsDirectory;
}

function deleteZipIfPresent() {
  if (existsSync(zipPath)) {
    unlinkSync(zipPath);
    return true;
  }

  return false;
}

async function downloadFile(url, destination, redirectsRemaining = 5) {
  await new Promise((resolvePromise, rejectPromise) => {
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
        downloadFile(nextUrl, destination, redirectsRemaining - 1).then(resolvePromise, rejectPromise);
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

async function extractZip() {
  await execFileAsync('tar', ['-xf', zipPath, '-C', docsDirectory]);
}

async function main() {
  mkdirSync(docsDirectory, { recursive: true });

  const needsExtract = forceDownload || !hasExtractedDocs();
  if (needsExtract) {
    if (forceDownload || !existsSync(zipPath)) {
      console.log(`Downloading Godot docs from: ${docsUrl}`);
      await downloadFile(docsUrl, zipPath);
    } else {
      console.log(`Docs zip already present: ${zipPath}`);
    }

    console.log(`Extracting docs to: ${docsDirectory}`);
    await extractZip();
  } else {
    console.log(`Docs already extracted: ${getExtractedDirectory()}`);
  }

  const deletedZip = hasExtractedDocs() ? deleteZipIfPresent() : false;

  console.log('');
  console.log('GodotPal docs are ready.');
  console.log(`Extracted: ${getExtractedDirectory()}`);
  console.log(deletedZip ? 'Downloaded zip removed after extraction.' : 'No docs zip retained.');
  console.log('');
  console.log('Add this MCP server to Codex:');
  console.log('');
  console.log('[mcp_servers.godotpal]');
  console.log('command = "node"');
  console.log('args = ["G:\\Coding\\GodotPal\\build\\index.js"]');
  console.log('enabled = true');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
