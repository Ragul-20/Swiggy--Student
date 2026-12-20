import { expect, test } from '@playwright/test';

test.describe('Deep Cross-Module End-to-End Workflows', () => {
  test.beforeEach(async ({ page, request }) => {
    await request.post('/api/ecosystem/reset');
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
  });

  test('Campus Crave compatible pool suggestion + Partner Drop launch -> Activation -> Ready -> Completed', async ({
    page,
  }) => {
    // 1. Verify compatible craving suggestion appears when typing similar dish
    await page.goto('/campus-crave');
    await page.getByRole('button', { name: 'Post a Craving' }).click();
    await page.getByPlaceholder('e.g. Chicken biryani under ₹120').fill('Chicken Biryani');
    await expect(page.locator('body')).toContainText('Similar active craving pool found on your campus');
    await page.getByRole('button', { name: 'Cancel' }).click();

    // 2. Sign in as Partner and launch a new Food Drop (minOrders = 2)
    await page.goto('/login');
    await page.getByRole('button', { name: /Nizam Biryani Partner/ }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);

    await page.goto('/restaurant/create-drop');
    await expect(page.getByText('Offer Dish Title')).toBeVisible();
    await page.locator('input[type="text"]').first().fill('QA Batch Biryani Special');
    const numericInputs = page.locator('input[type="number"]');
    await numericInputs.nth(2).fill('2');
    await page.getByRole('button', { name: 'Publish Food Drop to Campus' }).click();
    await expect(page).toHaveURL(/\/restaurant\/offers/);
    // Partner stays in Partner portal; switch to Student A to confirm
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/campus-crave');
    await expect(page.locator('body')).toContainText('QA Batch Biryani Special');

    await page.getByText('QA Batch Biryani Special').first().click();
    await expect(page).toHaveURL(/\/campus-crave\/drop-/);

    await page.getByRole('button', { name: /Confirm Order · ₹/ }).click();
    await page.getByRole('button', { name: /Hold ₹\d+ & Confirm/ }).click();
    await expect(page.locator('body')).toContainText('1 / 2 confirmed orders');

    // 3. Switch to Student B (Diya) and confirm 1 plate -> ACTIVATED (2/2)
    await page.goto('/campus-crave');
    await page.getByRole('button', { name: 'Diya' }).click();
    await expect(page.locator('body')).toContainText('Active: Diya Nair');
    await page.getByText('QA Batch Biryani Special').first().click();
    await page.getByRole('button', { name: /Confirm Order · ₹/ }).click();
    await expect(page.locator('body')).toContainText('ACTIVATES the group deal immediately');
    await page.getByRole('button', { name: /Hold ₹\d+ & Confirm/ }).click();
    await expect(page.locator('body')).toContainText('ACTIVATED');

    // 4. Switch to Partner -> Advance Prep Stage -> Mark Batch Completed
    await page.goto('/login');
    await page.getByRole('button', { name: /Nizam Biryani Partner/ }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);
    await page.goto('/restaurant/offers');
    await page.getByRole('button', { name: 'Ready for Pickup' }).first().click();
    await expect(page.locator('body')).toContainText('READY FOR PICKUP');
    await page.getByRole('button', { name: 'Mark Batch Completed' }).first().click();

    // 5. Verify Student Aarav sees DELIVERED status on /orders
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/orders');
    await expect(page.locator('body')).toContainText('QA Batch Biryani Special');
    await expect(page.locator('body')).toContainText('DELIVERED');
  });

  test('Restaurant Partner Orders status transition, Kitchen Onboarding & Platform Admin Approval + Campaign', async ({
    page,
  }) => {
    // 1. Restaurant Partner updates an existing order status
    await page.goto('/login');
    await page.getByRole('button', { name: /Nizam Biryani Partner/ }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);
    await page.goto('/restaurant/orders');
    const orderStatusSelect = page.locator('select').nth(1);
    await orderStatusSelect.selectOption('READY_FOR_PICKUP');
    await expect(orderStatusSelect).toHaveValue('READY_FOR_PICKUP');

    // 2. Restaurant Onboarding submission
    await page.goto('/restaurant/onboarding');
    await page.getByPlaceholder('e.g. Chettinad Hostel Express').fill('Chettinad Midnight Kitchen');
    await page.getByRole('button', { name: /Submit & Open Partner Portal/ }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);
    await expect(page.locator('body')).toContainText('Chettinad Midnight Kitchen');

    // 3. Platform Admin approves new kitchen and launches campaign
    await page.goto('/login');
    await page.getByRole('button', { name: /Platform Operations Admin/ }).click();
    await expect(page).toHaveURL(/\/admin/);
    await page.getByRole('button', { name: 'Pending Approval' }).first().click();
    await expect(page.getByPlaceholder('Campaign Title')).toBeVisible();
    await page.getByPlaceholder('Campaign Title').fill('Midterm Chai Boost');
    await page.getByPlaceholder('Campaign Description').fill('Free cutting chai with snacks');
    await page.getByRole('button', { name: /Launch Campaign/i }).click();
    await expect(page.locator('body')).toContainText('Midterm Chai Boost');
  });

  test('Dedicated Student & Partner registration routes and Account Settings persistence', async ({
    page,
  }) => {
    await page.goto('/profile');
    await page.getByRole('main').getByRole('button', { name: 'Sign Out' }).click();

    await page.goto('/register/partner');
    await expect(page.locator('body')).toContainText('Partner Sign up');
    await page.getByPlaceholder('e.g. Rohan Verma').fill('Chef Karthik');
    await page.getByPlaceholder('aarav.sharma@smail.iitm.ac.in').fill('karthik.kitchen@iitm.ac.in');
    await page.getByPlaceholder('Min 6 characters').fill('partner123');
    await page.getByRole('button', { name: 'Create Campus Account' }).click();
    await expect(page).toHaveURL(/\/restaurant\/onboarding/);

    await page.goto('/register/student');
    await expect(page.locator('body')).toContainText('Sign up');

    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await expect(page.locator('body')).toContainText('Profile & preferences saved');
  });
});
