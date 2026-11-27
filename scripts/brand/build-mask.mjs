import { copyFile, mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import {
  brandPath,
  compositeOver,
  maskPath,
  originalCopyPath,
  readRgba,
  rgbaToSharp,
  scratchDir,
  sourceLogoPath,
} from './lib.mjs';

const exteriorAlphaCeiling = 8;
const nearWhiteFloor = 240;
const fringeLightFloor = 200;
const specklePixelLimit = 40;
const mattedMaskSizes = [512, 256, 128];

const neighbourOffsets = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function createPixelAccess({ data, width, height }) {
  const alphaAt = (index) => data[index * 4 + 3];
  const minChannelAt = (index) =>
    Math.min(data[index * 4], data[index * 4 + 1], data[index * 4 + 2]);
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  return { alphaAt, minChannelAt, inBounds };
}

function isExteriorLike(access, index) {
  const alpha = access.alphaAt(index);
  return alpha <= exteriorAlphaCeiling || access.minChannelAt(index) >= nearWhiteFloor;
}

function floodExterior(image) {
  const { width, height } = image;
  const access = createPixelAccess(image);
  const visited = new Uint8Array(width * height);
  const queue = [];
  const enqueue = (x, y) => {
    const index = y * width + x;
    if (!visited[index] && isExteriorLike(access, index)) {
      visited[index] = 1;
      queue.push(index);
    }
  };
  for (let x = 0; x < width; x += 1) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const x = index % width;
    const y = (index - x) / width;
    for (const [dx, dy] of neighbourOffsets) {
      if (access.inBounds(x + dx, y + dy)) enqueue(x + dx, y + dy);
    }
  }
  return visited;
}

function clearExterior(image, exterior) {
  let newlyCleared = 0;
  for (let index = 0; index < exterior.length; index += 1) {
    if (exterior[index]) {
      if (image.data[index * 4 + 3] > exteriorAlphaCeiling) newlyCleared += 1;
      image.data[index * 4 + 3] = 0;
    }
  }
  return newlyCleared;
}

function erodeLightFringe(image, exterior) {
  const { width, height, data } = image;
  const access = createPixelAccess(image);
  const toErode = [];
  for (let index = 0; index < width * height; index += 1) {
    const alpha = access.alphaAt(index);
    if (alpha === 0 || alpha === 255 || access.minChannelAt(index) < fringeLightFloor) continue;
    const x = index % width;
    const y = (index - x) / width;
    const touchesExterior = neighbourOffsets.some(
      ([dx, dy]) => access.inBounds(x + dx, y + dy) && exterior[(y + dy) * width + x + dx],
    );
    if (touchesExterior) toErode.push(index);
  }
  for (const index of toErode) data[index * 4 + 3] = 0;
  return toErode.length;
}

function removeSpeckles(image) {
  const { width, height, data } = image;
  const seen = new Uint8Array(width * height);
  let removedPixels = 0;
  for (let start = 0; start < width * height; start += 1) {
    if (seen[start] || data[start * 4 + 3] === 0) continue;
    const component = [start];
    seen[start] = 1;
    for (let head = 0; head < component.length; head += 1) {
      const index = component[head];
      const x = index % width;
      const y = (index - x) / width;
      for (const [dx, dy] of neighbourOffsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const neighbour = ny * width + nx;
        if (!seen[neighbour] && data[neighbour * 4 + 3] > 0) {
          seen[neighbour] = 1;
          component.push(neighbour);
        }
      }
    }
    if (component.length < specklePixelLimit) {
      for (const index of component) data[index * 4 + 3] = 0;
      removedPixels += component.length;
    }
  }
  return removedPixels;
}

function neutraliseTransparentColour(image) {
  for (let offset = 0; offset < image.data.length; offset += 4) {
    if (image.data[offset + 3] === 0) {
      image.data[offset] = 0;
      image.data[offset + 1] = 0;
      image.data[offset + 2] = 0;
    }
  }
}

function countEnclosedTransparentRegions({ data, width, height }, exterior) {
  const seen = new Uint8Array(width * height);
  const regions = [];
  for (let start = 0; start < width * height; start += 1) {
    if (seen[start] || exterior[start] || data[start * 4 + 3] !== 0) continue;
    const component = [start];
    seen[start] = 1;
    for (let head = 0; head < component.length; head += 1) {
      const index = component[head];
      const x = index % width;
      const y = (index - x) / width;
      for (const [dx, dy] of neighbourOffsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const neighbour = ny * width + nx;
        if (!seen[neighbour] && !exterior[neighbour] && data[neighbour * 4 + 3] === 0) {
          seen[neighbour] = 1;
          component.push(neighbour);
        }
      }
    }
    regions.push(component);
  }
  return regions;
}

function fillEnclosedRegionsWithPaper(image, regions) {
  const paper = [255, 255, 255];
  for (const region of regions) {
    for (const index of region) {
      image.data.set([...paper, 255], index * 4);
    }
  }
}

async function buildMask() {
  await mkdir(scratchDir, { recursive: true });
  await copyFile(sourceLogoPath, originalCopyPath);

  const image = await readRgba(originalCopyPath);
  const exterior = floodExterior(image);
  const clearedOpaqueWhite = clearExterior(image, exterior);
  const erodedFringe = erodeLightFringe(image, exterior);
  const removedSpeckles = removeSpeckles(image);
  const enclosedRegions = countEnclosedTransparentRegions(image, floodExterior(image));
  fillEnclosedRegionsWithPaper(image, enclosedRegions);
  neutraliseTransparentColour(image);

  await rgbaToSharp(image).png({ compressionLevel: 9 }).toFile(maskPath);

  console.log(
    JSON.stringify({
      clearedOpaqueWhitePixels: clearedOpaqueWhite,
      erodedLightFringePixels: erodedFringe,
      removedSpecklePixels: removedSpeckles,
      enclosedTransparentRegionsFilledWhite: enclosedRegions.map((region) => region.length),
    }),
  );
}

async function buildSizes() {
  for (const size of mattedMaskSizes) {
    await sharp(maskPath)
      .resize(size, size, { kernel: 'lanczos3' })
      .png({ compressionLevel: 9 })
      .toFile(brandPath(`arata-mask-${size}.png`));
  }
}

async function buildHalves() {
  const image = await readRgba(maskPath);
  const { width, height, data } = image;
  const half = width / 2;
  const left = Buffer.from(data);
  const right = Buffer.from(data);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const target = x < half ? right : left;
      target.fill(0, offset, offset + 4);
    }
  }
  await rgbaToSharp({ data: left, width, height })
    .png({ compressionLevel: 9 })
    .toFile(brandPath('arata-mask-left.png'));
  await rgbaToSharp({ data: right, width, height })
    .png({ compressionLevel: 9 })
    .toFile(brandPath('arata-mask-right.png'));
}

async function buildScratchPreviews() {
  const backgrounds = { ink: '#0A0A0D', grey: '#808080', crimson: '#E3151A' };
  for (const [name, colour] of Object.entries(backgrounds)) {
    await compositeOver(maskPath, colour, `${scratchDir}\\mask-on-${name}.png`);
  }
}

await buildMask();
await buildSizes();
await buildHalves();
await buildScratchPreviews();
console.log('mask, sizes and halves written');
