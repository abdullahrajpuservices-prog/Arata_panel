import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tokensPath = path.join(root, 'src', 'design', 'tokens.css');
const tokensCss = await readFile(tokensPath, 'utf8');

const palette = {};
for (const match of tokensCss.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  palette[match[1]] = match[2].toUpperCase();
}

const requiredTokens = [
  'ink',
  'charcoal',
  'slate',
  'ash',
  'crimson',
  'crimson-text',
  'crimson-deep',
  'bone',
  'gold',
];

for (const token of requiredTokens) {
  assert.ok(palette[token], `Missing CSS color token --${token} in tokens.css`);
}

function channelLuminance(channelByte) {
  const srgb = channelByte / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex) {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const checks = [
  ['bone', 'ink', 4.5, 'Primary text on page background'],
  ['bone', 'charcoal', 4.5, 'Primary text on panel'],
  ['bone', 'slate', 4.5, 'Primary text on raised surface'],
  ['bone', 'crimson-deep', 4.5, 'Primary text on crimson-deep badge/button'],
  ['ash', 'ink', 4.5, 'Secondary text on page background'],
  ['ash', 'charcoal', 4.5, 'Secondary text on panel'],
  ['ash', 'slate', 4.5, 'Secondary text on raised surface'],
  ['crimson-text', 'ink', 4.5, 'Small crimson text on ink'],
  ['crimson-text', 'charcoal', 4.5, 'Small crimson text on charcoal'],
  ['crimson-text', 'slate', 4.5, 'Small crimson text on slate'],
  ['gold', 'ink', 4.5, 'Gold accent/focus ring on ink'],
  ['gold', 'charcoal', 4.5, 'Gold accent on charcoal'],
  ['gold', 'slate', 4.5, 'Gold accent on slate'],
  ['ink', 'bone', 4.5, 'Ink text on bone surface'],
  ['ink', 'gold', 4.5, 'Ink text on gold badge'],
  ['crimson', 'ink', 3.0, 'Crimson large text / graphic on ink'],
  ['crimson', 'charcoal', 3.0, 'Crimson large text / graphic on charcoal'],
  ['bone', 'crimson', 3.0, 'Bone large display text on crimson split'],
  ['ink', 'crimson', 3.0, 'Ink graphic / bold display on crimson'],
];

let failed = false;
for (const [fg, bg, minimum, label] of checks) {
  const ratio = contrastRatio(palette[fg], palette[bg]);
  const passed = ratio >= minimum;
  if (!passed) failed = true;
  console.log(
    `${passed ? 'PASS' : 'FAIL'} ${ratio.toFixed(2)}:1 (min ${minimum.toFixed(1)}:1)  --${fg} (${palette[fg]}) on --${bg} (${palette[bg]})  [${label}]`,
  );
}

if (failed) {
  process.exit(1);
}
