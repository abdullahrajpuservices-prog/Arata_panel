import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const brandDir = path.join(projectRoot, 'public', 'brand');
export const scratchDir = path.join(projectRoot, 'scratch', 'brand');
export const sourceLogoPath = path.join(projectRoot, 'assets', 'ARATA_2.0.png');
export const originalCopyPath = path.join(brandDir, 'arata-original.png');
export const maskPath = path.join(brandDir, 'arata-mask.png');

export const palette = {
  ink: '#0A0A0D',
  charcoal: '#1C1C22',
  slate: '#26262E',
  ash: '#C9C9CE',
  crimson: '#E3151A',
  crimsonText: '#FF4A4D',
  crimsonDeep: '#9E0F13',
  bone: '#F2EFE8',
  gold: '#FFC400',
};

export const opaqueThreshold = 128;

export function brandPath(fileName) {
  return path.join(brandDir, fileName);
}

export async function readRgba(input) {
  const { data, info } = await sharp(input)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

export function rgbaToSharp({ data, width, height }) {
  return sharp(data, { raw: { width, height, channels: 4 } });
}

export async function alphaBoundingBox(input) {
  const { data, width, height } = await readRgba(input);
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] >= opaqueThreshold) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

export async function compositeOver(input, background, outputPath) {
  const { width, height } = await sharp(input).metadata();
  await sharp({ create: { width, height, channels: 3, background } })
    .composite([{ input }])
    .png()
    .toFile(outputPath);
}
