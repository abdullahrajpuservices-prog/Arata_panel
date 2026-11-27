import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import {
  alphaBoundingBox,
  brandPath,
  maskPath,
  opaqueThreshold,
  palette,
  readRgba,
  scratchDir,
} from './lib.mjs';

const maskableSafeRadiusRatio = 0.4;
const touchIconWidthRatio = 0.78;
const installIconWidthRatio = 0.82;

const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

async function croppedMask() {
  const box = await alphaBoundingBox(maskPath);
  return sharp(maskPath).extract(box);
}

async function fitMask(targetWidth, canvasSize, background) {
  const cropped = await croppedMask();
  const resized = await cropped.resize({ width: targetWidth, kernel: 'lanczos3' }).png().toBuffer();
  return sharp({
    create: { width: canvasSize, height: canvasSize, channels: 4, background },
  })
    .composite([{ input: resized, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function tightFavicon(size) {
  return fitMask(size, size, transparent);
}

async function inkIcon(size, widthRatio) {
  return fitMask(Math.round(size * widthRatio), size, palette.ink);
}

async function maxRadiusFromCentre(buffer) {
  const { data, width, height } = await readRgba(buffer);
  const centreX = (width - 1) / 2;
  const centreY = (height - 1) / 2;
  let farthest = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] >= opaqueThreshold) {
        farthest = Math.max(farthest, Math.hypot(x - centreX, y - centreY));
      }
    }
  }
  return farthest;
}

async function maskableIcon(size) {
  const probeWidth = 1000;
  const probe = await fitMask(probeWidth, probeWidth + 200, transparent);
  const farthest = await maxRadiusFromCentre(probe);
  const targetWidth = Math.floor((probeWidth * maskableSafeRadiusRatio * size) / farthest);
  return fitMask(targetWidth, size, palette.ink);
}

function encodeIco(pngBuffers) {
  const headerSize = 6;
  const entrySize = 16;
  const header = Buffer.alloc(headerSize + entrySize * pngBuffers.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngBuffers.length, 4);
  let imageOffset = header.length;
  pngBuffers.forEach(({ size, buffer }, index) => {
    const entryOffset = headerSize + entrySize * index;
    header.writeUInt8(size >= 256 ? 0 : size, entryOffset);
    header.writeUInt8(size >= 256 ? 0 : size, entryOffset + 1);
    header.writeUInt8(0, entryOffset + 2);
    header.writeUInt8(0, entryOffset + 3);
    header.writeUInt16LE(1, entryOffset + 4);
    header.writeUInt16LE(32, entryOffset + 6);
    header.writeUInt32LE(buffer.length, entryOffset + 8);
    header.writeUInt32LE(imageOffset, entryOffset + 12);
    imageOffset += buffer.length;
  });
  return Buffer.concat([header, ...pngBuffers.map(({ buffer }) => buffer)]);
}

function buildManifest() {
  return {
    name: 'ARATA PANEL',
    short_name: 'ARATA',
    description: 'Clan management for Ishin',
    start_url: '/',
    display: 'standalone',
    theme_color: palette.ink,
    background_color: palette.ink,
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/brand/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}

async function buildPreviewSheet() {
  const sizes = [16, 32, 48];
  const tiles = [];
  for (const [index, background] of [palette.ink, '#FFFFFF', '#3C4043'].entries()) {
    for (const [column, size] of sizes.entries()) {
      const icon = await sharp(brandPath(`favicon-${size === 48 ? 32 : size}.png`))
        .resize(size, size)
        .png()
        .toBuffer();
      tiles.push({ input: icon, left: 20 + column * 70, top: 20 + index * 70, background });
    }
  }
  const sheet = sharp({
    create: { width: 240, height: 230, channels: 3, background: '#808080' },
  });
  const layers = [];
  for (const tile of tiles) {
    layers.push({
      input: await sharp({
        create: { width: 64, height: 64, channels: 3, background: tile.background },
      })
        .png()
        .toBuffer(),
      left: tile.left - 8,
      top: tile.top - 8,
    });
    layers.push({ input: tile.input, left: tile.left, top: tile.top });
  }
  await sheet
    .composite(layers)
    .resize({ width: 960, kernel: 'nearest' })
    .png()
    .toFile(`${scratchDir}\\favicon-sheet.png`);
}

const favicon16 = await tightFavicon(16);
const favicon32 = await tightFavicon(32);
const favicon48 = await tightFavicon(48);
await writeFile(brandPath('favicon-16.png'), favicon16);
await writeFile(brandPath('favicon-32.png'), favicon32);
await writeFile(
  brandPath('favicon.ico'),
  encodeIco([
    { size: 16, buffer: favicon16 },
    { size: 32, buffer: favicon32 },
    { size: 48, buffer: favicon48 },
  ]),
);
await writeFile(brandPath('apple-touch-icon.png'), await inkIcon(180, touchIconWidthRatio));
await writeFile(brandPath('icon-192.png'), await inkIcon(192, installIconWidthRatio));
await writeFile(brandPath('icon-512.png'), await inkIcon(512, installIconWidthRatio));
await writeFile(brandPath('icon-maskable-512.png'), await maskableIcon(512));
await writeFile(brandPath('site.webmanifest'), `${JSON.stringify(buildManifest(), null, 2)}\n`);
await buildPreviewSheet();
console.log('favicons, icons and manifest written');
