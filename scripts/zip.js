#!/usr/bin/env node
/**
 * Packages the extension into dist/license-detector-<target>.zip for
 * loading unpacked or uploading to a store. The checked-in manifest declares
 * both `background.service_worker` (Chrome) and `background.scripts`
 * (Firefox) so it loads unpacked in either browser, but each browser warns
 * about the key it doesn't support, so the zipped manifest keeps only the
 * key for the chosen `target`.
 */
import {ZipArchive} from 'archiver';
import {createWriteStream, existsSync} from 'node:fs';
import {mkdir, readFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const target = process.argv[2] ?? 'chrome';
const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const distDir = join(root, 'dist');

const requiredFiles = [
  'src/data/license-index.json', 'src/icons/icon-neutral-16.png'
];
for (const required of requiredFiles) {
  if (existsSync(join(root, required))) {
    continue;
  }

  console.error(`Missing ${required} — run \`npm run build\` first.`);
  process.exit(1);
}

await mkdir(distDir, {recursive: true});
const outPath = join(distDir, `license-detector-${target}.zip`);
const output = createWriteStream(outPath);
const archive = new ZipArchive({zlib: {level: 9}});

archive.pipe(output);
const manifest = JSON.parse(
  await readFile(join(root, 'manifest.json'), 'utf8')
);
if (target === 'firefox') {
  delete manifest.background.service_worker;
} else {
  delete manifest.background.scripts;
  delete manifest.browser_specific_settings;
}
archive.append(`${JSON.stringify(manifest, null, 2)}\n`, {
  name: 'manifest.json'
});
archive.directory(join(root, 'src'), 'src', (entry) => {
  // Skip macOS Finder metadata, which store linters flag as unintended.
  return entry.name.endsWith('.DS_Store') ? false : entry;
});

output.on('close', () => {
  console.log(`Wrote ${outPath} (${archive.pointer()} bytes)`);
});

await archive.finalize();
