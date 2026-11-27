import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env['E2E_ADMIN_PASSWORD'] ?? '';
const MASTER_KEY = process.env['E2E_MASTER_KEY'] ?? '';
const SCREENSHOT_DIR = process.env['ARATA_SCREENSHOT_DIR'];

async function capture(page: Page, name: string) {
  if (!SCREENSHOT_DIR) return;
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.evaluate('document.fonts.ready');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`), fullPage: false });
}

async function assertCleanLayout(page: Page) {
  const noOverflow = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(noOverflow).toBe(true);
  await expect(page.getByTestId('developer-watermark')).toBeVisible();
}

test.describe('Complete ARATA PANEL End-to-End', () => {
  test('enforces visitor privacy boundaries and renders clean responsive screens', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/panel');
    await expect(page.getByText('6').first()).toBeVisible();
    await assertCleanLayout(page);
    await capture(page, 'panel-1280');

    await page.goto('/panel/members');
    await expect(page.getByRole('heading', { name: /members & dossiers/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Kuroda' })).toBeVisible();
    const membersContent = await page.content();
    expect(membersContent).not.toContain('renji_priv#7788');
    expect(membersContent).not.toContain('PRIVATE_TRIAL_NOTE');
    await assertCleanLayout(page);
    await capture(page, 'members-1280');

    await page.setViewportSize({ width: 768, height: 1024 });
    await assertCleanLayout(page);
    await capture(page, 'members-768');

    await page.setViewportSize({ width: 360, height: 800 });
    await assertCleanLayout(page);
    await capture(page, 'members-360');

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/panel/roles');
    await expect(page.getByRole('heading', { name: /roles & permissions/i })).toBeVisible();
    await assertCleanLayout(page);
    await capture(page, 'roles-1280');

    await page.goto('/panel/leaderboard');
    await expect(page.getByRole('heading', { name: /leaderboard & podium/i })).toBeVisible();
    await expect(page.getByText('RANK #01')).toBeVisible();
    await assertCleanLayout(page);
    await capture(page, 'leaderboard-1280');

    await page.goto('/panel/results');
    await expect(page.getByRole('heading', { name: /results are private/i })).toBeVisible();

    await page.goto('/panel/wars');
    await expect(
      page.getByRole('heading', { name: /wars & achievements are private/i }),
    ).toBeVisible();

    await page.goto('/panel/settings');
    await expect(page.getByRole('heading', { name: /admin access required/i })).toBeVisible();
  });

  test('supports full admin workflow with 2-password auth, CRUD, grading, wars, audit, and signed backup', async ({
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
    const customPassword = 'ArataOwnerPassword!2026';
    await page.getByLabel(/current password or master key/i).fill(SEED_PASSWORD);
    await page.getByLabel(/^new password/i).fill(customPassword);
    await page.getByLabel(/confirm new password/i).fill(customPassword);
    await page.getByRole('button', { name: /save custom password/i }).click();
    await expect(page).toHaveURL(/\/panel$/);

    await page.getByRole('button', { name: /sign out/i }).click();
    await page.goto('/login');
    await page.getByLabel(/display name/i).fill('Blaze');
    await page.getByLabel(/access password/i).fill(MASTER_KEY);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByTestId('master-key-banner')).toBeVisible();

    await page.goto('/panel/members');
    await page.getByRole('button', { name: /add member/i }).click();
    await page.getByLabel(/^display name/i).fill('Kazuki');
    await page.getByLabel(/roblox username/i).fill('Kazuki_Arata');
    await page.getByLabel(/discord tag/i).fill('kazuki#9999');
    await page.getByRole('button', { name: /create member/i }).click();
    await expect(page.getByRole('link', { name: 'Kazuki' })).toBeVisible();

    await page.getByRole('button', { name: /remove kazuki/i }).click();
    await expect(page.getByRole('link', { name: 'Kazuki' })).toHaveCount(0);
    await page.getByRole('button', { name: /undo remove/i }).click();
    await expect(page.getByRole('link', { name: 'Kazuki' })).toBeVisible();

    await page.getByRole('link', { name: 'Kazuki' }).click();
    await expect(page).toHaveURL(/\/panel\/members\//);
    await expect(page.getByTestId('member-private-dossier')).toContainText('kazuki#9999');

    await page.goto('/panel/roles');
    await page.getByRole('button', { name: /create role/i }).click();
    await page.getByLabel(/^role name/i).fill('Vanguard');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^create role$/i })
      .click();
    await expect(page.getByTestId('role-row-Vanguard')).toBeVisible();
    await page.getByRole('button', { name: /delete vanguard/i }).click();
    await page.getByRole('button', { name: /confirm delete/i }).click();
    await expect(page.getByTestId('role-row-Vanguard')).toHaveCount(0);

    await page.goto('/panel/results');
    await expect(page.getByRole('heading', { name: /results & grade engine/i })).toBeVisible();
    await page.getByLabel('Member').selectOption({ label: 'Kuroda' });
    await page.getByRole('button', { name: /save kuroda results/i }).click();
    await page.getByRole('tab', { name: 'Trends' }).click();
    await expect(page.getByRole('img', { name: /grade trend chart/i })).toBeVisible();
    await capture(page, 'results-1280');

    await page.goto('/panel/wars');
    await page.getByRole('button', { name: /log war/i }).click();
    await page.getByLabel(/opponent clan/i).fill('Onyx Syndicate');
    await page.getByRole('dialog').getByRole('button', { name: 'Renji', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /save war/i })
      .click();
    await expect(page.getByRole('heading', { name: /vs onyx syndicate/i })).toBeVisible();
    await capture(page, 'wars-1280');

    await page.getByRole('tab', { name: 'Achievements' }).click();
    await expect(page.getByRole('heading', { name: 'First Victory' })).toBeVisible();

    await page.goto('/panel/settings');
    await expect(page.getByRole('heading', { name: /settings, security & backup/i })).toBeVisible();
    await page.getByRole('tab', { name: 'Audit Log' }).click();
    await expect(page.getByText('wars.upsert').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Backup & Restore' }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export backup json/i }).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();

    if (backupPath) {
      const raw = readFileSync(backupPath, 'utf8');
      const parsed = JSON.parse(raw) as { schemaVersion: number; checksum: string; data: unknown };
      expect(parsed.schemaVersion).toBe(1);
      expect(parsed.checksum).toMatch(/^[a-f0-9]{64}$/);

      const tamperedBuffer = Buffer.from(
        JSON.stringify({ ...parsed, data: { ...(parsed.data as object), wars: [] } }),
      );
      await page.getByLabel(/restore from verified backup file/i).setInputFiles({
        name: 'tampered.json',
        mimeType: 'application/json',
        buffer: tamperedBuffer,
      });
      await expect(page.getByTestId('backup-restore-error')).toBeVisible();

      await page.getByLabel(/restore from verified backup file/i).setInputFiles({
        name: 'valid.json',
        mimeType: 'application/json',
        buffer: Buffer.from(raw),
      });
      await expect(page.getByText(/checksum verified — diff preview/i)).toBeVisible();
    }

    await capture(page, 'settings-1280');
    await page.setViewportSize({ width: 360, height: 800 });
    await assertCleanLayout(page);
    await capture(page, 'settings-360');
  });
});
