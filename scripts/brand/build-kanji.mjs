import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { projectRoot, scratchDir } from './lib.mjs';

const woffPath = path.join(
  projectRoot,
  'node_modules',
  '@fontsource',
  'noto-sans-jp',
  'files',
  'noto-sans-jp-114-900-normal.woff',
);

const outFile = path.join(projectRoot, 'src', 'design', 'kanji.ts');
const fontSize = 100;
const baselineY = 100;
const letterGap = 6;

const fontBytes = await readFile(woffPath);
const fontBuffer = fontBytes.buffer.slice(
  fontBytes.byteOffset,
  fontBytes.byteOffset + fontBytes.byteLength,
);
const font = opentype.parse(fontBuffer);

const glyphs = ['道', '化'].map((char) => font.charToGlyph(char));
let cursorX = 0;
const rawPaths = [];
let minX = Infinity;
let minY = Infinity;
let maxX = -Infinity;
let maxY = -Infinity;

for (const glyph of glyphs) {
  const glyphPath = glyph.getPath(cursorX, baselineY, fontSize);
  const box = glyphPath.getBoundingBox();
  minX = Math.min(minX, box.x1);
  minY = Math.min(minY, box.y1);
  maxX = Math.max(maxX, box.x2);
  maxY = Math.max(maxY, box.y2);
  rawPaths.push(glyphPath.toPathData(1));
  const scale = fontSize / font.unitsPerEm;
  cursorX += (glyph.advanceWidth ?? font.unitsPerEm) * scale + letterGap;
}

const pad = 2;
const vx = (minX - pad).toFixed(1);
const vy = (minY - pad).toFixed(1);
const vw = (maxX - minX + pad * 2).toFixed(1);
const vh = (maxY - minY + pad * 2).toFixed(1);
const viewBox = `${vx} ${vy} ${vw} ${vh}`;

const tsContent = [
  'export const KANJI_DOUKE = {',
  `  viewBox: '${viewBox}',`,
  '  paths: [',
  ...rawPaths.map((pathData) => `    '${pathData}',`),
  '  ],',
  '} as const;',
  '',
].join('\n');

await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, tsContent, 'utf8');

await mkdir(scratchDir, { recursive: true });
const previewSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="220" viewBox="${viewBox}">
  <rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="#0A0A0D"/>
  ${rawPaths.map((d) => `<path d="${d}" fill="#F2EFE8"/>`).join('\n  ')}
</svg>`;
await sharp(Buffer.from(previewSvg)).png().toFile(path.join(scratchDir, 'kanji.png'));

console.log(
  JSON.stringify({
    bytes: Buffer.byteLength(tsContent, 'utf8'),
    viewBox,
    pathLengths: rawPaths.map((p) => p.length),
  }),
);
