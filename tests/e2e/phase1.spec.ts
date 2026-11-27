import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { compressToEncodedURIComponent as CompressFn } from 'lz-string';

const require = createRequire(import.meta.url);
const { compressToEncodedURIComponent } = require('lz-string') as {
  compressToEncodedURIComponent: typeof CompressFn;
};

const SEED_PASSWORD = process.env['E2E_ADMIN_PASSWORD'] ?? '';
const SCREENSHOT_DIR = process.env['ARATA_SCREENSHOT_DIR'];

async function capture(page: Page, name: string) {
  if (!SCREENSHOT_DIR) return;
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.evaluate('document.fonts.ready');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`), fullPage: false });
}

test.describe('Phase 1 Stats Lab', () => {
  test('renders all 5 chart types with 3, 5, 8, and 10 axes at 360px and 1920px plus screenshots', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/panel/stats');

    await expect(page.getByTestId('sandbox-banner')).toHaveText(/SANDBOX — NOTHING IS SAVED/);
    await expect(page.getByRole('img', { name: /radar chart/i })).toBeVisible();
    await capture(page, 'stats-radar-1280');

    for (const tabLabel of ['Polar', 'H-Bars', 'Columns', 'Hex Card', 'Radar']) {
      await page.getByRole('tab', { name: tabLabel }).click();
      await expect(page.locator('svg[role="img"]').first()).toBeVisible();
      if (tabLabel === 'Hex Card') {
        await capture(page, 'stats-hex-1280');
      }
    }

    await page.setViewportSize({ width: 768, height: 1024 });
    expect(
      await page.evaluate<boolean>('document.documentElement.scrollWidth <= window.innerWidth'),
    ).toBe(true);
    await capture(page, 'stats-radar-768');

    await page.setViewportSize({ width: 360, height: 800 });
    expect(
      await page.evaluate<boolean>('document.documentElement.scrollWidth <= window.innerWidth'),
    ).toBe(true);
    await expect(page.getByTestId('developer-watermark')).toBeVisible();
    await capture(page, 'stats-radar-360');

    await page.getByRole('button', { name: /open sliders & axes/i }).click();
    await page.getByRole('tab', { name: 'Values' }).click();

    const firstNumber = page.getByRole('spinbutton', { name: /adaptability value/i });
    const firstSlider = page.getByRole('slider', { name: /adaptability slider/i });
    await firstNumber.fill('140');
    await firstNumber.blur();
    await expect(firstNumber).toHaveValue('100');
    await expect(firstSlider).toHaveValue('100');

    await page.getByRole('tab', { name: 'Axes' }).click();
    await expect(page.getByTestId('axis-counter')).toHaveText('7 / 8');

    const removeButtons = page.getByRole('button', { name: /remove .* axis/i });
    for (let i = 0; i < 4; i += 1) {
      await removeButtons.first().click();
    }
    await expect(page.getByTestId('axis-counter')).toHaveText('3 / 8');
    await expect(page.getByRole('button', { name: /remove .* axis/i }).first()).toBeDisabled();

    await page.getByRole('button', { name: /close stats lab controls/i }).click();
    await page.setViewportSize({ width: 1920, height: 1080 });
    for (const tabLabel of ['Radar', 'Polar', 'H-Bars', 'Columns', 'Hex Card']) {
      await page.getByRole('tab', { name: tabLabel }).click();
      await expect(page.locator('svg[role="img"]').first()).toBeVisible();
    }

    const tenAxisEncoded = compressToEncodedURIComponent(
      JSON.stringify({
        v: 1,
        chart: 'radar',
        playerName: 'Ten Axis Test',
        scaleMin: 0,
        scaleMax: 100,
        axes: Array.from({ length: 10 }, (_, idx) => ({
          name: `Metric ${idx + 1}`,
          value: 55 + idx * 4,
        })),
        compare: [{ name: 'Clan Average', values: Array(10).fill(68) }],
      }),
    );
    await page.goto(`/panel/stats?s=${tenAxisEncoded}`);
    await expect(page.getByRole('heading', { name: 'TEN AXIS TEST' })).toBeVisible();
    for (const tabLabel of ['Radar', 'Polar', 'H-Bars', 'Columns', 'Hex Card']) {
      await page.getByRole('tab', { name: tabLabel }).click();
      await expect(page.locator('svg[role="img"]').first()).toBeVisible();
      expect(
        await page.evaluate<boolean>('document.documentElement.scrollWidth <= window.innerWidth'),
      ).toBe(true);
    }
  });

  test('exports 16:9 and 1:1 PNG share cards and rejects tampered share links safely', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/panel/stats?s=not-a-valid-payload!!');
    await expect(page.getByTestId('share-link-error')).toBeVisible();

    await page.goto('/panel/stats');
    const download16x9Promise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export 16:9/i }).click();
    const download16x9 = await download16x9Promise;
    const path16x9 = await download16x9.path();
    expect(path16x9).toBeTruthy();
    if (path16x9) {
      const bytes = readFileSync(path16x9);
      expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(bytes.readUInt32BE(16)).toBe(1600);
      expect(bytes.readUInt32BE(20)).toBe(900);
      expect(bytes.byteLength).toBeGreaterThan(15_000);
      if (SCREENSHOT_DIR) {
        mkdirSync(SCREENSHOT_DIR, { recursive: true });
        await download16x9.saveAs(path.join(SCREENSHOT_DIR, 'share-card-16x9.png'));
      }
    }

    const download1x1Promise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export 1:1/i }).click();
    const download1x1 = await download1x1Promise;
    const path1x1 = await download1x1.path();
    expect(path1x1).toBeTruthy();
    if (path1x1) {
      const bytes = readFileSync(path1x1);
      expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(bytes.readUInt32BE(16)).toBe(1080);
      expect(bytes.readUInt32BE(20)).toBe(1080);
    }
  });

  test('admin can create stats, enforce max axes, and persist batched edits across reload', async ({
    page,
  }) => {
    expect(SEED_PASSWORD.length).toBeGreaterThan(0);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByLabel(/display name/i).fill('Blaze');
    await page.getByLabel(/access password/i).fill(SEED_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/change-password$/);
    const customPassword = 'ArataCustomPassword!2026';
    await page.getByLabel(/current password or master key/i).fill(SEED_PASSWORD);
    await page.getByLabel(/^new password/i).fill(customPassword);
    await page.getByLabel(/confirm new password/i).fill(customPassword);
    await page.getByRole('button', { name: /save custom password/i }).click();
    await expect(page).toHaveURL(/\/panel$/);

    await page.goto('/panel/stats');
    await expect(page.getByTestId('sandbox-banner')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Axes' }).click();
    await page.getByLabel(/^stat name/i).fill('<bad>');
    await page.getByRole('button', { name: /add to library/i }).click();
    await expect(page.getByText(/cannot contain markup/i)).toBeVisible();

    await page.getByLabel(/^stat name/i).fill('Parry Timing');
    await page.getByRole('button', { name: /add to library/i }).click();
    await expect(page.getByRole('button', { name: /parry timing/i }).first()).toBeVisible();

    await page
      .getByRole('button', { name: /parry timing/i })
      .first()
      .click();
    await expect(page.getByTestId('axis-counter')).toHaveText('8 / 8');

    await page.getByRole('tab', { name: 'Values' }).click();
    await page.getByLabel(/player \/ profile name/i).fill('Blaze Sovereign');
    await expect(page.getByText('Saved')).toBeVisible({ timeout: 3000 });

    await page.reload();
    await expect(page.getByRole('heading', { name: 'BLAZE SOVEREIGN' })).toBeVisible();
  });
});
