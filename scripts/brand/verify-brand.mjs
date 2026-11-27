import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  brandPath,
  maskPath,
  opaqueThreshold,
  projectRoot,
  readRgba,
  sourceLogoPath,
} from './lib.mjs';

const EXPECTED_SOURCE_SHA256 = 'EFFA08FE0302ACC1B06FB5D35178B131CAC40D42FFB43E3AC7D13ABF4BFE48BA';

const sourceBytes = await readFile(sourceLogoPath);
const actualHash = createHash('sha256').update(sourceBytes).digest('hex').toUpperCase();
assert.equal(actualHash, EXPECTED_SOURCE_SHA256, 'Original assets/ARATA_2.0.png hash changed!');

const expectedDimensions = [
  ['arata-original.png', 1000, 1000],
  ['arata-mask.png', 1000, 1000],
  ['arata-mask-512.png', 512, 512],
  ['arata-mask-256.png', 256, 256],
  ['arata-mask-128.png', 128, 128],
  ['arata-mask-left.png', 1000, 1000],
  ['arata-mask-right.png', 1000, 1000],
  ['favicon-16.png', 16, 16],
  ['favicon-32.png', 32, 32],
  ['apple-touch-icon.png', 180, 180],
  ['icon-192.png', 192, 192],
  ['icon-512.png', 512, 512],
  ['icon-maskable-512.png', 512, 512],
  ['og-image.png', 1200, 630],
];

for (const [fileName, width, height] of expectedDimensions) {
  const meta = await sharp(brandPath(fileName)).metadata();
  assert.equal(meta.width, width, `${fileName} width`);
  assert.equal(meta.height, height, `${fileName} height`);
}

const icoStat = await stat(brandPath('favicon.ico'));
assert.ok(icoStat.size > 500, 'favicon.ico missing or empty');

const manifest = JSON.parse(await readFile(brandPath('site.webmanifest'), 'utf8'));
assert.equal(manifest.name, 'ARATA PANEL');
assert.equal(manifest.short_name, 'ARATA');

const mask = await readRgba(maskPath);
assert.equal(mask.data[3], 0, 'corner (0,0) must be transparent');
const centreOffset = (500 * mask.width + 500) * 4;
assert.ok(mask.data[centreOffset + 3] >= opaqueThreshold, 'centre face pixel must remain opaque');

const leftHalf = await readRgba(brandPath('arata-mask-left.png'));
const rightHalf = await readRgba(brandPath('arata-mask-right.png'));
assert.equal(
  leftHalf.data[(500 * leftHalf.width + 500) * 4 + 3],
  0,
  'left half right-side must be clear',
);
assert.equal(
  rightHalf.data[(500 * rightHalf.width + 499) * 4 + 3],
  0,
  'right half left-side must be clear',
);

const kanjiStat = await stat(path.join(projectRoot, 'src', 'design', 'kanji.ts'));
assert.ok(kanjiStat.size < 30_000, `kanji.ts too large: ${kanjiStat.size} bytes`);

console.log('verify-brand passed');
