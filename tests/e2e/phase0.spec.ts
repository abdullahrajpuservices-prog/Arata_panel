import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env['E2E_ADMIN_PASSWORD'] ?? '';
const MASTER_KEY = process.env['E2E_MASTER_KEY'] ?? '';
const SCREENSHOT_DIR = process.env['ARATA_SCREENSHOT_DIR'];

async function maybeScreenshot(page: Page, name: string) {
  if (!SCREENSHOT_DIR) return;
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.evaluate('document.fonts.ready');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`), fullPage: false });
}

async function assertWatermarkAndNoOverflow(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const watermark = page.getByTestId('developer-watermark');
  await expect(watermark).toBeVisible();
  await expect(watermark).toHaveText('Made By @its_blaze7');

  const box = await watermark.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    expect(box.x + box.width).toBeGreaterThan(width * 0.5);
    expect(box.y + box.height).toBeGreaterThan(height * 0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  }

  const noOverflow = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(noOverflow).toBe(true);
}

test.describe('Phase 0 Gate, Auth, and Watermark', () => {
  test('watermark visible on every route at 360px and 1280px without collision or horizontal overflow', async ({
    page,
  }) => {
    expect(SEED_PASSWORD.length).toBeGreaterThan(0);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const skip = page.getByRole('button', { name: /skip intro/i });
    if (await skip.isVisible()) {
      await skip.click();
    }
    await expect(page.getByTestId('gate-intro')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'VISITOR / MEMBER' })).toBeVisible();

    for (const width of [360, 768, 1280]) {
      const height = width === 768 ? 1024 : 800;
      await assertWatermarkAndNoOverflow(page, width, height);
      await maybeScreenshot(page, `gate-${width}`);
    }

    for (const route of ['/login', '/panel', '/unknown-route']) {
      await page.goto(route);
      for (const width of [360, 768, 1280]) {
        const height = width === 768 ? 1024 : 800;
        await assertWatermarkAndNoOverflow(page, width, height);
        if (route === '/login') await maybeScreenshot(page, `login-${width}`);
        if (route === '/panel') {
          if (width === 360) {
            const bottomNav = page.locator('[data-bottom-nav]');
            await expect(bottomNav).toBeVisible();
            const navBox = await bottomNav.boundingBox();
            const wmBox = await page.getByTestId('developer-watermark').boundingBox();
            expect(navBox).not.toBeNull();
            expect(wmBox).not.toBeNull();
            if (navBox && wmBox) {
              expect(wmBox.y + wmBox.height).toBeLessThanOrEqual(navBox.y);
            }
          }
          await maybeScreenshot(page, `panel-${width}`);
        }
      }
    }
  });

  test('reduced motion skips gate intro automatically and visitor/admin routes work', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      reducedMotion: 'reduce',
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    await page.goto('/');
    await expect(page.getByTestId('gate-intro')).toBeHidden();
    await page.getByRole('link', { name: /enter visitor panel/i }).click();
    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByText('Visitor // Read-Only')).toBeVisible();

    await page.goto('/');
    await page.getByRole('link', { name: /admin sign in/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await context.close();
  });

  test('seed password forces change, master key shows banner, and 5 wrong logins trigger lock', async ({
    page,
  }) => {
    expect(SEED_PASSWORD.length).toBeGreaterThan(0);
    expect(MASTER_KEY.length).toBeGreaterThan(0);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');

    await page.getByLabel(/display name/i).fill('Blaze');
    await page.getByLabel(/access password/i).fill(SEED_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/change-password$/);
    await assertWatermarkAndNoOverflow(page, 360, 800);
    await assertWatermarkAndNoOverflow(page, 1280, 800);

    await page.goto('/panel');
    await expect(page).toHaveURL(/\/change-password$/);

    const newCustomPassword = 'CustomArataPassword!2026';
    await page.getByLabel(/current password or master key/i).fill(SEED_PASSWORD);
    await page.getByLabel(/^new password/i).fill(newCustomPassword);
    await page.getByLabel(/confirm new password/i).fill(newCustomPassword);
    await page.getByRole('button', { name: /save custom password/i }).click();

    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByText('Admin // Blaze')).toBeVisible();

    const resultsSwitch = page.getByRole('switch', { name: /member results/i });
    await expect(resultsSwitch).toHaveAttribute('aria-checked', 'false');
    await resultsSwitch.click();
    await expect(resultsSwitch).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('button', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/login');
    await page.getByLabel(/display name/i).fill('Blaze');
    await page.getByLabel(/access password/i).fill(MASTER_KEY);
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByTestId('master-key-banner')).toBeVisible();

    await page.getByRole('button', { name: /sign out/i }).click();
    await page.goto('/login');

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await page.getByLabel(/display name/i).fill('Blaze');
      await page.getByLabel(/access password/i).fill('wrong-attempt-value');
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page.getByTestId('login-error')).toBeVisible();
    }

    await page.getByLabel(/display name/i).fill('Blaze');
    await page.getByLabel(/access password/i).fill(newCustomPassword);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByTestId('login-error')).toContainText(/too many failed attempts/i);
  });
});
