import { expect, test } from '@playwright/test';

test.describe('Authentication First, Access Control, Registration & Notifications', () => {
  test.beforeEach(async ({ page, request }) => {
    await request.post('/api/ecosystem/reset');
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
  });

  test('Logged-out access opens right-side Auth Drawer; Student cannot self-register as Admin or access Admin routes', async ({
    page,
  }) => {
    // 1. Visiting protected route while logged out opens the right-side Auth Drawer over dark backdrop
    await page.goto('/campus-crave');
    await expect(page.getByRole('dialog', { name: 'Swiggy Student Authentication Drawer' })).toBeVisible();
    await expect(page.locator('body')).toContainText('Student life. Smarter bites. Better prices.');

    // 2. Closing drawer returns to public landing page
    await page.getByLabel('Close authentication panel').click();
    await expect(page).toHaveURL(/\/$/);

    // 3. Ordinary Create Account only exposes Student & Restaurant Partner roles (never Admin)
    await page.goto('/signup');
    const roleOptions = await page.getByRole('dialog').locator('select').first().locator('option').allTextContents();
    expect(roleOptions).toEqual(['Student', 'Restaurant Partner']);

    // 4. Sign up as Student -> Onboarding -> Student Dashboard -> Reload Persistence -> Logout
    await page.getByPlaceholder('e.g. Rohan Verma').fill('Rohan Verma');
    await page.getByPlaceholder('aarav.sharma@smail.iitm.ac.in').fill('rohan.verma@iitm.ac.in');
    await page.getByPlaceholder('Min 6 characters').fill('secret123');
    await page.getByPlaceholder('e.g. CS23B042').fill('CS24B101');
    await page.getByRole('button', { name: 'Create Campus Account' }).click();

    await expect(page).toHaveURL(/\/onboarding/);
    await page.getByRole('button', { name: 'Pure Veg' }).click();
    await page.getByRole('button', { name: 'Save & Open Student Dashboard' }).click();
    await expect(page).toHaveURL(/\/home/);
    await expect(page.locator('body')).toContainText('Hey Rohan, ready to eat smart?');

    await page.reload();
    await expect(page.locator('body')).toContainText('Hey Rohan, ready to eat smart?');

    // 5. Strict role isolation: Student cannot open Platform Admin or Restaurant Partner dashboards
    await page.goto('/admin');
    await expect(page.locator('body')).toContainText('Role Access Restricted');
    await page.goto('/restaurant/dashboard');
    await expect(page.locator('body')).toContainText('Role Access Restricted');

    // Student header should NOT render Platform Admin / Restaurant Partner links
    await page.goto('/home');
    await expect(page.locator('header')).not.toContainText('Platform Ops');
    await expect(page.locator('header')).not.toContainText('Campus Console');

    // 6. Logout blocks protected routes again
    await page.goto('/profile');
    await page.getByRole('main').getByRole('button', { name: 'Sign Out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/home');
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('Email sign-in, wrong-password rejection, and Phone OTP sign-in flows', async ({ page }) => {
    await page.goto('/login');

    // Quick register local student to verify wrong password check
    await page.getByRole('button', { name: 'create an account' }).click();
    await page.getByPlaceholder('e.g. Rohan Verma').fill('Priya Nair');
    await page.getByPlaceholder('aarav.sharma@smail.iitm.ac.in').fill('priya@iitm.ac.in');
    await page.getByPlaceholder('Min 6 characters').fill('pass1234');
    await page.getByRole('button', { name: 'Create Campus Account' }).click();
    await expect(page).toHaveURL(/\/onboarding/);

    // Sign out first
    await page.goto('/profile');
    await page.getByRole('main').getByRole('button', { name: 'Sign Out' }).click();

    // Wrong password rejected in drawer
    await page.goto('/login');
    await page.getByPlaceholder('aarav.sharma@smail.iitm.ac.in').fill('priya@iitm.ac.in');
    await page.getByPlaceholder('Min 6 characters').fill('wrongpass');
    await page.locator('form').getByRole('button', { name: 'Sign In' }).click();
    await expect(page.locator('body')).toContainText('Incorrect password');

    // Valid sign-in as Partner redirects cleanly to Restaurant Dashboard
    await page.getByPlaceholder('aarav.sharma@smail.iitm.ac.in').fill('partner@nizambiryani.demo');
    await page.getByPlaceholder('Min 6 characters').fill('demo123');
    await page.locator('form').getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);

    // Logout & test Phone OTP Login
    await page.goto('/profile');
    await page.getByRole('main').getByRole('button', { name: 'Sign Out' }).click();

    await page.goto('/login');
    await page.getByRole('button', { name: /Phone OTP/ }).click();
    await page.getByPlaceholder('e.g. 9876543210').fill('9876543210');
    await page.getByRole('button', { name: 'Send OTP' }).click();
    await expect(page.locator('body')).toContainText('Local Demo Mode OTP: 123456');
    await page.getByPlaceholder('Enter 6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Verify OTP & Continue' }).click();
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test('Forgot password and reset password flows', async ({ page, request }) => {
    const resetEmail = `reset-stu-${Date.now()}@smail.iitm.ac.in`;
    const reg = await request.post('http://localhost:3000/api/auth/register', {
      data: {
        name: 'Reset Flow Student',
        email: resetEmail,
        password: 'password123',
        role: 'STUDENT',
        campusId: 'iit-madras',
      },
    });
    expect(reg.status()).toBe(201);

    await page.goto('/login');
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.getByPlaceholder('aarav.sharma@smail.iitm.ac.in').fill(resetEmail);
    await page.getByRole('button', { name: 'Send Recovery Link' }).click();
    await expect(page.locator('body')).toContainText('recovery link generated');

    await page.goto('/reset-password');
    await page.getByPlaceholder('Min 6 characters').fill('newpass123');
    await page.getByPlaceholder('Re-enter password').fill('newpass123');
    await page.getByRole('button', { name: 'Save New Password' }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('Notifications dropdown scopes alerts to active user & campus', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/campuses');
    await page.getByRole('button', { name: 'Switch to Anna University' }).click();
    await page.goto('/notifications');
    await expect(page.locator('body')).toContainText("You're all caught up!");

    const bellButton = page.getByLabel('Notifications');
    await expect(bellButton.locator('span')).toHaveCount(0);
  });
});
