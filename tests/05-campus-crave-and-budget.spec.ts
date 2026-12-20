import { expect, test } from '@playwright/test';

test.describe('Campus Crave, Student Pass & Smart Student Budget', () => {
  test.beforeEach(async ({ page, request }) => {
    await request.post('/api/ecosystem/reset');
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
  });

  test('Post craving, join craving pool, and activate Food Drop at min threshold', async ({
    page,
  }) => {
    await page.goto('/campus-crave');

    // Post a new craving
    await page.getByRole('button', { name: 'Post a Craving' }).click();
    await page.getByPlaceholder('e.g. Chicken biryani under ₹120').fill('Paneer Roll Combo');
    await page.getByRole('button', { name: 'Launch Craving Pool' }).click();
    await expect(page.locator('body')).toContainText('Paneer Roll Combo');

    // Switch to Student B and join the newly posted craving
    await page.getByRole('button', { name: 'Diya' }).click();
    await expect(page.locator('body')).toContainText('Active: Diya Nair');
    await page.getByRole('button', { name: 'Join Craving' }).first().click();
    await expect(page.locator('body')).toContainText('2 students craving');

    // Switch back to Aarav and confirm 2 plates on drop-1 (currently 18/20) to reach 20/20 and ACTIVATE deal!
    await page.getByRole('button', { name: 'Aarav' }).click();
    await expect(page.locator('body')).toContainText('Active: Aarav Sharma');
    await page.goto('/campus-crave/drop-1');

    await page.getByRole('button', { name: /Confirm Order · ₹110/ }).click();
    // Increase qty in modal from 1 to 2 so 18 + 2 = 20
    await page.locator('.fixed button').filter({ has: page.locator('svg.lucide-plus') }).click();
    await expect(page.locator('body')).toContainText('ACTIVATES the group deal immediately');
    await page.getByRole('button', { name: /Hold ₹220 & Confirm/ }).click();

    await expect(page.locator('body')).toContainText('ACTIVATED');
    await expect(page.locator('body')).toContainText('20 / 20 confirmed orders');
  });

  test('Expired Food Drop refunds holds and excludes cancelled amount from Smart Budget', async ({
    page,
  }) => {
    await page.goto('/budget');
    const initialSpent = await page.locator('p.text-2xl.font-extrabold.text-\\[\\#FC4C02\\]').textContent();
    expect(initialSpent).toBe('₹420');

    // Aarav confirms 1 plate on drop-1 (18 -> 19/20, SIMULATED_HELD)
    await page.goto('/campus-crave/drop-1');
    await page.getByRole('button', { name: /Confirm Order · ₹110/ }).click();
    await page.getByRole('button', { name: /Hold ₹110 & Confirm/ }).click();

    await page.goto('/budget');
    await expect(page.locator('p.text-2xl.font-extrabold.text-\\[\\#FC4C02\\]')).toHaveText('₹530');

    // Trigger Expiry Refund Rule
    await page.goto('/campus-crave/drop-1');
    await page.getByRole('button', { name: 'Test Expiry Refund Rule' }).click();
    await expect(page.locator('body')).toContainText('CANCELLED REFUNDED');

    // Smart Budget returns to ₹420
    await page.goto('/budget');
    await expect(page.locator('p.text-2xl.font-extrabold.text-\\[\\#FC4C02\\]')).toHaveText('₹420');
  });

  test('Smart Budget: adjust limits, log manual canteen expense, and delete it', async ({
    page,
  }) => {
    await page.goto('/budget');

    await page.getByRole('button', { name: 'Adjust Limits' }).click();
    const weeklyInput = page.locator('input[type="number"]').first();
    await weeklyInput.fill('900');
    await page.getByRole('button', { name: 'Save Budget Targets' }).click();
    await expect(page.locator('body')).toContainText('₹900');

    await page.getByPlaceholder('e.g. Hostel Tea & Samosa').fill('Filter Coffee & Vada');
    await page.getByRole('button', { name: '+ Log' }).click();
    await expect(page.locator('body')).toContainText('Filter Coffee & Vada');
    await expect(page.locator('p.text-2xl.font-extrabold.text-\\[\\#FC4C02\\]')).toHaveText('₹460');

    await page.getByLabel('Remove logged expense').click();
    await expect(page.locator('body')).not.toContainText('Filter Coffee & Vada');
    await expect(page.locator('p.text-2xl.font-extrabold.text-\\[\\#FC4C02\\]')).toHaveText('₹420');
  });

  test('Student Pass: copy coupon without console error, refer bonus, and redeem points', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/student-pass');
    await page.getByRole('button', { name: 'Copy' }).first().click();
    await expect(page.locator('body')).toContainText('Copied');

    // Redeem 150 points (Aarav starts with 340)
    await page.getByRole('button', { name: 'Redeem for ₹30 Off' }).click();
    await expect(page.locator('body')).toContainText('Balance: 190 pts');

    // Referral bonus (+100 pts)
    await page.getByRole('button', { name: /Refer \(\+100 pts\)/ }).click();
    await expect(page.locator('body')).toContainText('Balance: 290 pts');
    expect(errors).toEqual([]);
  });
});
