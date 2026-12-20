import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:3000';

test.describe('10 - Homepage Demo Login Modal & 4-Role Access', () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${BASE}/api/ecosystem/reset`);
  });

  test('Homepage displays Demo Login in navbar and hero and signs into all 4 roles', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Navbar Demo Login button and Hero shortcut are visible
    const navDemoBtn = page.locator('header').getByRole('button', { name: 'Demo Login', exact: true });
    await expect(navDemoBtn).toBeVisible();
    await expect(page.getByRole('button', { name: /Demo Login \(Student · Partner · Admin\)/i })).toBeVisible();

    // Check no horizontal overflow on desktop
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);

    const roleChecks = [
      { cardText: /Aarav Sharma/i, urlRegex: /\/home$/ },
      { cardText: /Nizam Biryani Partner/i, urlRegex: /\/restaurant\/dashboard$/ },
      { cardText: /Meenakshi Iyer/i, urlRegex: /\/campus-admin$/ },
      { cardText: /Platform Operations Admin/i, urlRegex: /\/admin$/ },
    ];

    for (const check of roleChecks) {
      await page.goto('/');
      await page.locator('header').getByRole('button', { name: 'Demo Login', exact: true }).click();

      const dialog = page.getByRole('dialog', { name: /Demo Login/i });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('Student', { exact: true }).first()).toBeVisible();
      await expect(dialog.getByText('Restaurant Partner', { exact: true }).first()).toBeVisible();
      await expect(dialog.getByText('Campus Admin', { exact: true }).first()).toBeVisible();
      await expect(dialog.getByText('Platform Admin', { exact: true }).first()).toBeVisible();

      await dialog.getByRole('button', { name: check.cardText }).click();
      await expect(page).toHaveURL(check.urlRegex);

      // Logout cleanly before testing next role
      await page.request.post(`${BASE}/api/auth/logout`);
    }
  });

  test('Mobile viewport can open Demo Login from hero and hamburger menu', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);

    await page.getByRole('button', { name: 'Toggle Menu' }).click();
    const drawerDemoBtn = page.getByRole('button', { name: /Demo Login \(4 Roles\)/i });
    await expect(drawerDemoBtn).toBeVisible();
    await drawerDemoBtn.click();

    await expect(page.getByRole('dialog', { name: /Demo Login/i })).toBeVisible();
  });

  test('Backend demo-login blocks non-seeded registered user IDs', async ({ request }) => {
    const email = `non-demo-${Date.now()}@iitm.ac.in`;
    const reg = await request.post(`${BASE}/api/auth/register`, {
      data: {
        name: 'Real Student',
        email,
        password: 'password123',
        role: 'STUDENT',
        campusId: 'iit-madras',
      },
    });
    expect(reg.status()).toBe(201);
    const { user } = await reg.json();

    const demoAttempt = await request.post(`${BASE}/api/auth/demo-login`, {
      data: { userId: user.id },
    });
    expect(demoAttempt.status()).toBe(403);
  });

  test('Sign In page shows Demo Accounts — Try the App and autofills real /api/auth/login', async ({ page }) => {
    await page.goto('/login');
    const dialog = page.getByRole('dialog', { name: 'Swiggy Student Authentication' });
    await expect(dialog.getByText('Demo Accounts — Try the App')).toBeVisible();

    const useButtons = dialog.getByRole('button', { name: /Use Demo Account/i });
    expect(await useButtons.count()).toBeGreaterThanOrEqual(4);

    // Clicking "Use Demo Account" hits real POST /api/auth/login (not /api/auth/demo-login)
    const [loginRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/login') && r.request().method() === 'POST'),
      dialog.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click(),
    ]);
    expect(loginRes.status()).toBe(200);
    await expect(page).toHaveURL(/\/home$/);
  });
});
