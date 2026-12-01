import { expect, test } from '@playwright/test';

test.describe('CDC Unified Gateway & 3-Portal E2E Flow', () => {
  test('renders unified gateway with Student, Faculty Guide, and CDC Admin selectors', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /Single Institutional Gateway/i })
    ).toBeVisible();
    await expect(page.getByText(/Student Placement & Internship Portal/i)).toBeVisible();
    await expect(page.getByText(/Faculty Guide & HOD DSA Portal/i)).toBeVisible();
    await expect(page.getByText(/CDC Admin Command & Control/i)).toBeVisible();
  });

  test('can enter Student Portal directly when backend & Postgres are running', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Open Student Workspace/i }).click();
    await expect(page).toHaveURL(/\/student\/dashboard/);
    await expect(page.getByRole('button', { name: /Download Dossier PDF/i })).toBeVisible();
  });
});
