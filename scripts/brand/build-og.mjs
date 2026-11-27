import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { brandPath, projectRoot } from './lib.mjs';
import { KANJI_DOUKE } from '../../src/design/kanji.ts';

async function loadBase64(filePath) {
  return (await readFile(filePath)).toString('base64');
}

const displayFontB64 = await loadBase64(
  path.join(
    projectRoot,
    'node_modules',
    '@fontsource',
    'big-shoulders-display',
    'files',
    'big-shoulders-display-latin-800-normal.woff2',
  ),
);

const bodyFontB64 = await loadBase64(
  path.join(
    projectRoot,
    'node_modules',
    '@fontsource',
    'chakra-petch',
    'files',
    'chakra-petch-latin-600-normal.woff2',
  ),
);

const maskB64 = await loadBase64(brandPath('arata-mask-512.png'));

const kanjiMarkup = `<svg viewBox="${KANJI_DOUKE.viewBox}" aria-hidden="true" class="kanji">
  ${KANJI_DOUKE.paths.map((d) => `<path d="${d}" fill="#F2EFE8"/>`).join('')}
</svg>`;

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: 'Big Shoulders Display';
    font-weight: 800;
    font-style: normal;
    src: url(data:font/woff2;base64,${displayFontB64}) format('woff2');
  }
  @font-face {
    font-family: 'Chakra Petch';
    font-weight: 600;
    font-style: normal;
    src: url(data:font/woff2;base64,${bodyFontB64}) format('woff2');
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    background: #0A0A0D;
    color: #F2EFE8;
    font-family: 'Chakra Petch', sans-serif;
  }
  .canvas {
    position: relative;
    width: 1200px;
    height: 630px;
    background: #0A0A0D;
    overflow: hidden;
  }
  .harlequin {
    position: absolute;
    inset: 0;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'%3E%3Cpath d='M32 0 64 32 32 64 0 32Z' fill='%23F2EFE8'/%3E%3C/svg%3E");
    background-size: 64px 64px;
    opacity: 0.04;
  }
  .crimson-wedge {
    position: absolute;
    inset: 0;
    background: #E3151A;
    clip-path: polygon(0 0, 495px 0, 355px 630px, 0 630px);
  }
  .crimson-wedge::after {
    content: '';
    position: absolute;
    inset: 0;
    background-image: radial-gradient(circle, #0A0A0D 1.2px, transparent 1.8px);
    background-size: 8px 8px;
    opacity: 0.25;
  }
  .seam {
    position: absolute;
    inset: 0;
    background: #0A0A0D;
    clip-path: polygon(490px 0, 504px 0, 364px 630px, 350px 630px);
  }
  .panel-wrap {
    position: absolute;
    top: 36px;
    left: 520px;
    right: 44px;
    bottom: 52px;
    filter: drop-shadow(6px 6px 0 #E3151A);
  }
  .right-panel {
    width: 100%;
    height: 100%;
    background: #1C1C22;
    border: 2px solid #0A0A0D;
    clip-path: polygon(22px 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%, 0 22px);
    padding: 58px 56px 52px 62px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 20px;
    overflow: hidden;
  }
  .kanji {
    position: absolute;
    right: -14px;
    bottom: -18px;
    width: 390px;
    opacity: 0.05;
    pointer-events: none;
  }
  .mask-plate {
    position: absolute;
    left: 62px;
    top: 50%;
    transform: translateY(-50%);
    width: 430px;
    height: 430px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0A0A0D;
    border: 3px solid #0A0A0D;
    box-shadow: 8px 8px 0 #9E0F13;
    clip-path: polygon(28px 0, 100% 0, 100% calc(100% - 28px), calc(100% - 28px) 100%, 0 100%, 0 28px);
    padding: 22px;
  }
  .mask-plate img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .tag {
    display: inline-flex;
    align-self: flex-start;
    padding: 6px 14px;
    background: #26262E;
    border: 2px solid #FFC400;
    color: #FFC400;
    font-size: 15px;
    letter-spacing: 0.22em;
    text-transform: uppercase;
  }
  h1 {
    font-family: 'Big Shoulders Display', sans-serif;
    font-weight: 800;
    font-size: 132px;
    line-height: 0.88;
    letter-spacing: -0.015em;
    text-transform: uppercase;
    color: #F2EFE8;
    position: relative;
    z-index: 1;
  }
  .slash {
    width: 340px;
    height: 12px;
    background: #E3151A;
    clip-path: polygon(0 60%, 5% 15%, 100% 0, 95% 80%, 0 100%);
  }
  .subtitle {
    font-size: 26px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #C9C9CE;
    position: relative;
    z-index: 1;
  }
  .watermark {
    position: absolute;
    right: 18px;
    bottom: 12px;
    font-size: 13px;
    letter-spacing: 0.09em;
    color: rgba(201, 201, 206, 0.72);
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="harlequin"></div>
    <div class="crimson-wedge"></div>
    <div class="seam"></div>
    <div class="panel-wrap">
      <section class="right-panel">
        ${kanjiMarkup}
        <span class="tag">ISHIN CLAN // ROSTER &amp; LAB</span>
        <h1>ARATA PANEL</h1>
        <div class="slash"></div>
        <p class="subtitle">Clan management for Ishin</p>
      </section>
    </div>
    <div class="mask-plate">
      <img src="data:image/png;base64,${maskB64}" alt="Arata crest" />
    </div>
    <p class="watermark">Made By @its_blaze7</p>
  </div>
</body>
</html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate('document.fonts.ready');
  await page.screenshot({ path: brandPath('og-image.png'), type: 'png' });
} finally {
  await browser.close();
}

console.log('og-image.png written');
