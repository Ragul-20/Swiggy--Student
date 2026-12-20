import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:3000';

test.describe('14 - Logout Flow Across All 4 Roles, Session Revocation, History & Network Failure', () => {
  test.beforeEach(async ({ request }) => {
    const resetRes = await request.post(`${BASE}/api/ecosystem/reset`);
    expect(resetRes.status()).toBe(200);
  });

  test('Logout works cleanly for Student, Restaurant Partner, Campus Admin, and Platform Admin + blocks reload and protected URLs', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const roles = [
      {
        label: 'Student',
        cardText: /Aarav Sharma/i,
        accountFirstName: 'Aarav',
        protectedPath: '/home',
      },
      {
        label: 'Restaurant Partner',
        cardText: /Nizam Biryani Partner/i,
        accountFirstName: 'Nizam',
        protectedPath: '/restaurant/dashboard',
      },
      {
        label: 'Campus Admin',
        cardText: /Meenakshi Iyer/i,
        accountFirstName: 'Meenakshi',
        protectedPath: '/campus-admin',
      },
      {
        label: 'Platform Admin',
        cardText: /Platform Operations Admin/i,
        accountFirstName: 'Platform',
        protectedPath: '/admin',
      },
    ];

    for (const r of roles) {
      await page.goto('/');
      await page.locator('header').getByRole('button', { name: 'Demo Login', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: /Demo Login/i });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: r.cardText }).click();
      await expect(page).toHaveURL(new RegExp(`${r.protectedPath}$`));

      // Click navbar user dropdown -> Logout
      await page.locator('header').getByRole('button', { name: r.accountFirstName, exact: true }).click();
      await page.locator('header').getByRole('button', { name: 'Logout' }).click();

      // Redirects to public landing page & clears authenticated session
      await expect(page).toHaveURL(/\/$/);
      await expect(page.locator('header').getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();

      // Reload stays logged out
      await page.reload();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.locator('header').getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();

      // Manually visiting the protected dashboard URL opens the Auth Drawer instead of dashboard
      await page.goto(r.protectedPath);
      await expect(
        page.getByRole('dialog', { name: 'Swiggy Student Authentication Drawer' })
      ).toBeVisible();
    }
  });

  test('Browser back button after logout never exposes protected dashboard or cached private data', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);

    // Navigate deeper so /home sits behind in browser history
    await page.goto('/orders');
    await expect(page.getByRole('heading', { name: 'My Orders' })).toBeVisible();

    // Logout from navbar dropdown -> replaces /orders with /
    await page.locator('header').getByRole('button', { name: /Aarav/ }).click();
    await page.locator('header').getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/$/);

    // Hit browser Back button -> lands on /home, which MUST block access & show Auth Drawer
    await page.goBack();
    await expect(
      page.getByRole('dialog', { name: 'Swiggy Student Authentication Drawer' })
    ).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Hey Aarav, ready to eat smart?');
  });

  test('Backend POST /api/auth/logout invalidates both refresh token and access JWT and clears cookies', async ({
    playwright,
  }) => {
    const ctx = await playwright.request.newContext({ baseURL: BASE });
    const loginRes = await ctx.post('/api/auth/login', {
      data: { email: 'aarav.sharma@smail.iitm.ac.in', password: 'demo123' },
    });
    expect(loginRes.status()).toBe(200);
    const { token: accessToken } = await loginRes.json();

    // Session works before logout
    const meBefore = await ctx.get('/api/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(meBefore.status()).toBe(200);

    // Logout revokes session on backend and clears both cookies
    const logoutRes = await ctx.post('/api/auth/logout', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(logoutRes.status()).toBe(200);
    const setCookies = logoutRes
      .headersArray()
      .filter((h) => h.name.toLowerCase() === 'set-cookie')
      .map((h) => h.value);
    expect(setCookies.some((v) => v.startsWith('swiggy_access_token=;') || v.includes('swiggy_access_token=;'))).toBe(true);
    expect(setCookies.some((v) => v.startsWith('swiggy_refresh_token=;') || v.includes('swiggy_refresh_token=;'))).toBe(true);

    // Previously captured Bearer access token is now rejected (401)
    const meAfter = await ctx.get('/api/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(meAfter.status()).toBe(401);

    const wsAfter = await ctx.get('/api/workspace', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(wsAfter.status()).toBe(401);

    // Refresh cookie is also revoked (401)
    const refreshAfter = await ctx.post('/api/auth/refresh');
    expect(refreshAfter.status()).toBe(401);

    // Session check returns authenticated: false
    const sessAfter = await ctx.get('/api/auth/session');
    expect(sessAfter.status()).toBe(200);
    expect((await sessAfter.json()).authenticated).toBe(false);

    await ctx.dispose();
  });

  test('Network error during logout displays clear error and does not falsely report logout success', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);

    // Simulate network failure on POST /api/auth/logout
    await page.route('**/api/auth/logout', (route) => route.abort('failed'));

    await page.locator('header').getByRole('button', { name: /Aarav/ }).click();
    await page.locator('header').getByRole('button', { name: 'Logout' }).click();

    await expect(page.locator('body')).toContainText(/Logout failed|Failed to fetch|Network/i);
    await expect(page.locator('body')).not.toContainText('Signed out cleanly.');
    await expect(page).toHaveURL(/\/home/);
  });
});
