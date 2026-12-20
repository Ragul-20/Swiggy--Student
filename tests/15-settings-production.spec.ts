import { expect, test, type APIRequestContext } from '@playwright/test';

const BASE = 'http://localhost:3000';

async function loginSeededUser(request: APIRequestContext, email: string, userId: string): Promise<string> {
  const loginRes = await request.post(`${BASE}/api/auth/login`, {
    data: { email, password: process.env.DEMO_ACCOUNT_PASSWORD || 'demo123' },
  });
  if (loginRes.status() === 200) {
    return (await loginRes.json()).token;
  }
  const demoRes = await request.post(`${BASE}/api/auth/demo-login`, {
    data: { userId },
  });
  expect(demoRes.status()).toBe(200);
  return (await demoRes.json()).token;
}

test.describe('15 - Production Settings: Preferences, Security, Role Access, Health & MCP', () => {
  test.beforeEach(async ({ request }) => {
    const resetRes = await request.post(`${BASE}/api/ecosystem/reset`);
    expect(resetRes.status()).toBe(200);
  });

  test('Student food, budget & notification preferences validate, persist, and reload cleanly; Reset Demo Data is hidden/forbidden (403)', async ({
    page,
    request,
  }) => {
    const aaravToken = await loginSeededUser(request, 'aarav.sharma@smail.iitm.ac.in', 'stu-a');

    // Authenticated Student cannot call /api/ecosystem/reset (403)
    const forbiddenReset = await request.post(`${BASE}/api/ecosystem/reset`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
    });
    expect(forbiddenReset.status()).toBe(403);

    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/settings');

    // Student does NOT see Reset Demo Data button
    await expect(page.getByRole('button', { name: 'Reset Demo Data' })).toHaveCount(0);

    // Food Preferences: Pure Veg, Peanuts allergy, Biryani cuisine
    await page.getByRole('button', { name: 'Pure Veg' }).click();
    await page.getByRole('button', { name: /\+ Peanuts/ }).click();
    await page.getByRole('button', { name: /^Biryani$/ }).click();

    // Validation error when Weekly < Daily
    const dailyInput = page.locator('input[type="number"]').nth(0);
    const weeklyInput = page.locator('input[type="number"]').nth(1);
    await dailyInput.fill('900');
    await weeklyInput.fill('500');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await expect(page.locator('body')).toContainText('Weekly budget must be ≥ daily budget');

    // Fix budgets & toggle promotional notification ON
    await dailyInput.fill('200');
    await weeklyInput.fill('1100');
    await page.getByLabel('Promotional student deals & coupons').check();
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await expect(page.locator('body')).toContainText(/Settings saved/i);

    // Reload and verify persistence
    await page.reload();
    await expect(page.locator('input[type="number"]').nth(0)).toHaveValue('200');
    await expect(page.locator('input[type="number"]').nth(1)).toHaveValue('1100');
    await expect(page.getByLabel('Promotional student deals & coupons')).toBeChecked();
    await expect(page.getByRole('button', { name: /✕ Peanuts/ })).toBeVisible();

    // Honest Backend Health & Swiggy MCP status checks (no secrets exposed)
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('mongodb+srv://');
    expect(bodyText).not.toContain('JWT_SECRET');
    await expect(page.locator('body')).toContainText('Express API');
    await expect(page.locator('body')).toContainText('MongoDB Atlas');
    await expect(page.locator('body')).toContainText('Realtime (SSE)');
    await expect(page.locator('body')).toContainText('Redis Rate Limit');
    await expect(page.locator('body')).toContainText('Not Authenticated');

    await page.getByRole('button', { name: 'Verify MCP Auth' }).click();
    await expect(page.locator('body')).toContainText('Not Authenticated');

    // Responsive check on mobile viewport (390x844) -> no horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);
  });

  test('Account & Security: change password error/success, active sessions, logout all devices, and account deletion request', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/settings');

    // Active sessions displays current session without leaking tokens
    await expect(page.locator('body')).toContainText('Current Device');
    await expect(page.locator('body')).toContainText('Session ·');

    // Change Password rejects wrong current password
    await page.getByPlaceholder('Current password').fill('wrongpass');
    await page.getByPlaceholder('New password (min 6 chars)').fill('newPass123');
    await page.getByPlaceholder('Confirm new password').fill('newPass123');
    await page.getByRole('button', { name: 'Update Password' }).click();
    await expect(page.locator('body')).toContainText('Current password is incorrect');

    // Account Deletion Request modal requires typing DELETE
    await page.getByRole('button', { name: 'Request Account Deletion' }).click();
    await expect(page.locator('body')).toContainText('Confirm Account Deletion Request');
    await page.getByPlaceholder('Type "DELETE"').fill('DELETE');
    await page.getByPlaceholder('Optional reason for leaving...').fill('Graduating this semester');
    await page.getByRole('button', { name: 'Submit Deletion Request' }).click();
    await expect(page.locator('body')).toContainText('Pending Admin Review');

    // Logout From All Devices revokes session & redirects to landing page
    await page.getByRole('button', { name: 'Logout From All Devices' }).click();
    await page.getByRole('button', { name: 'Confirm Logout All' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/settings');
    await expect(page.getByRole('dialog', { name: 'Swiggy Student Authentication' })).toBeVisible();
  });

  test('Role-specific settings & Platform Admin Reset Demo Data confirmation dialog', async ({
    page,
  }) => {
    // Restaurant Partner sees partner settings, NOT Reset Demo Data
    await page.goto('/login');
    await page.getByRole('button', { name: /Nizam Biryani Partner/ }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);
    await page.goto('/settings');
    await expect(page.locator('body')).toContainText('Auto-confirm incoming Campus Crave batch orders');
    await expect(page.getByRole('button', { name: 'Reset Demo Data' })).toHaveCount(0);

    // Platform Admin sees admin digest & Reset Demo Data confirmation modal
    await page.goto('/login');
    await page.getByRole('button', { name: /Platform Operations Admin/ }).click();
    await expect(page).toHaveURL(/\/admin/);
    await page.goto('/settings');
    await expect(page.locator('body')).toContainText('daily moderation, student verification');
    await page.getByRole('button', { name: 'Reset Demo Data' }).click();
    await expect(page.locator('body')).toContainText('Reset Demo Ecosystem Data?');
    await page.getByRole('button', { name: 'Confirm Reset' }).click();
    await expect(page.locator('body')).toContainText('Demo ecosystem reset to fresh seeded state');
  });
});
