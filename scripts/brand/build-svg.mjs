import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ImageTracer from 'imagetracerjs';
import sharp from 'sharp';
import { brandPath, maskPath, readRgba, scratchDir } from './lib.mjs';

const svgOut = brandPath('arata-mask.svg');
const previewOut = path.join(scratchDir, 'svg-preview.png');

const image = await readRgba(maskPath);
const imageData = {
  width: image.width,
  height: image.height,
  data: new Uint8ClampedArray(image.data),
};

const palette = [
  { r: 0, g: 0, b: 0, a: 0 },
  { r: 0, g: 0, b: 0, a: 255 },
  { r: 247, g: 0, b: 0, a: 255 },
  { r: 44, g: 44, b: 44, a: 255 },
  { r: 204, g: 204, b: 206, a: 255 },
  { r: 255, g: 204, b: 0, a: 255 },
  { r: 255, g: 255, b: 255, a: 255 },
];

const svgRaw = ImageTracer.imagedataToSVG(imageData, {
  pal: palette,
  ltres: 0.75,
  qtres: 0.75,
  pathomit: 12,
  rightangleenhance: true,
  numberofcolors: 7,
  colorquantcycles: 1,
  blurradius: 0,
  roundcoords: 1,
  desc: false,
  viewbox: true,
});

const svgCleaned = svgRaw.replace(/<path[^>]*opacity="0"[^>]*\/>/g, '');
const bytes = Buffer.byteLength(svgCleaned, 'utf8');

await mkdir(scratchDir, { recursive: true });
await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#0A0A0D' } })
  .composite([{ input: await sharp(Buffer.from(svgCleaned)).png().toBuffer() }])
  .png()
  .toFile(previewOut);

if (bytes < 120_000) {
  await writeFile(svgOut, svgCleaned, 'utf8');
} else {
  await rm(svgOut, { force: true });
}

console.log(JSON.stringify({ svgBytes: bytes, kept: bytes < 120_000 }));
