import { expect, test } from '@playwright/test';

test.describe('Food Discovery, Cart, Coupons & Orders', () => {
  test.beforeEach(async ({ page, request }) => {
    await request.post('/api/ecosystem/reset');
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
  });

  test('Filter, search, sort dishes, and inspect restaurant & food details', async ({ page }) => {
    await page.goto('/discover');

    // Quick filter: Under ₹99
    await page.getByRole('button', { name: 'Under ₹99' }).click();
    await expect(page.getByText('Idli (3 pcs) with Sambar')).toBeVisible();

    // Category filter: Dosa & Idli
    await page.getByRole('button', { name: 'Dosa & Idli', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Masala Dosa', exact: true })).toBeVisible();

    // Sort by price ascending
    await page.locator('select').selectOption('PRICE_ASC');
    const firstDishTitle = await page.locator('h3').nth(3).textContent();
    expect(firstDishTitle).toBeTruthy();

    // Visit Restaurant Detail and toggle Pure Veg
    await page.goto('/restaurants/rest-nizam-biryani');
    await expect(page.getByText('Chicken Biryani').first()).toBeVisible();
    await page.getByLabel('Pure Veg Items Only').check();
    await expect(page.getByText('Veg Biryani')).toBeVisible();
    await expect(page.getByText('Chicken Biryani', { exact: true })).toHaveCount(0);
  });

  test('FoodDetailPage resets quantity when switching to another dish via "More from..."', async ({
    page,
  }) => {
    await page.goto('/food/item-1');
    // Increase quantity to 3
    const plusBtn = page.locator('button').filter({ has: page.locator('svg.lucide-plus') }).first();
    await plusBtn.click();
    await plusBtn.click();
    await expect(page.locator('span', { hasText: /^3$/ }).first()).toBeVisible();

    // Click another dish in "More from Nizam Campus Biryani House"
    await page.getByText('Veg Biryani').first().click();
    await expect(page).toHaveURL(/\/food\/item-2/);
    // Quantity should reset to 1 for the new dish
    await expect(page.getByText('₹90', { exact: true }).first()).toBeVisible();
  });

  test('Unavailable dish cannot be added to cart from FoodDetailPage', async ({ page }) => {
    // Sign in as Restaurant Partner, pause item-1, then sign back in as Student to inspect /food/item-1
    await page.goto('/login');
    await page.getByRole('button', { name: /Nizam Biryani Partner/ }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);
    await page.goto('/restaurant/menu');
    const firstAvailBtn = page.getByRole('button', { name: 'Available' }).first();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/menu-items/') && r.request().method() === 'PUT'),
      firstAvailBtn.click(),
    ]);

    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/food/item-1');
    const addBtn = page.getByRole('button', { name: /Add to Cart|Unavailable/i });
    await expect(addBtn).toBeDisabled();
  });

  test('Full cart checkout with coupon, order tracking, cancellation, and reorder', async ({
    page,
  }) => {
    await page.goto('/discover');
    await page.getByPlaceholder('Search biryani, dosa, momos...').fill('Chicken Biryani');
    await page.getByRole('button', { name: 'Add' }).first().click();

    // Increase quantity in cart to 2 (₹240) so CAMPUS30 applies
    await page.getByRole('button', { name: /View Cart & Checkout/ }).click();
    await expect(page).toHaveURL(/\/cart/);
    await page.locator('button').filter({ has: page.locator('svg.lucide-plus') }).first().click();
    await expect(page.locator('body')).toContainText('₹240');

    await page.getByPlaceholder('Enter code (e.g. CAMPUS30)').fill('CAMPUS30');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(page.locator('body')).toContainText('CAMPUS30 applied! You save ₹30.');

    // Place order
    await page.getByRole('button', { name: /Place Demo Order/ }).click();
    await expect(page).toHaveURL(/\/orders\/ord-/);
    await expect(page.locator('body')).toContainText('Simulated Order Receipt');
    await expect(page.locator('body')).toContainText('PLACED');

    // Cancel order
    await page.getByRole('button', { name: 'Cancel Order' }).click();
    await expect(page.locator('body')).toContainText('CANCELLED');

    // Reorder adds items back to cart
    await page.getByRole('button', { name: 'Reorder Meal' }).click();
    await expect(page).toHaveURL(/\/cart/);
    await expect(page.locator('body')).toContainText('Chicken Biryani');
  });

  test('Multi-kitchen cart coupon discount applies only to eligible restaurant items', async ({
    page,
  }) => {
    // Add Chicken Biryani (₹120, rest-nizam-biryani - eligible for CAMPUS30) and Idli (₹40, rest-udupi-tiffin - NOT eligible for CAMPUS30)
    await page.goto('/food/item-1');
    await page.getByRole('button', { name: 'Add to Cart' }).click();
    await page.goto('/food/item-8');
    await page.getByRole('button', { name: 'Add to Cart' }).click();

    await page.goto('/cart');
    await page.getByPlaceholder('Enter code (e.g. CAMPUS30)').fill('CAMPUS30');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();

    // Eligible subtotal at Nizam Biryani is ₹120 < ₹129 minOrderAmount for CAMPUS30!
    // So CAMPUS30 should NOT give ₹30 off unless eligible restaurant subtotal meets minOrderAmount!
    await expect(page.locator('body')).not.toContainText('You save ₹30');
  });

  test('Unknown restaurant, food, and order URLs show proper not-found states', async ({ page }) => {
    await page.goto('/restaurants/does-not-exist');
    await expect(page.locator('body')).toContainText('Restaurant not found');

    await page.goto('/food/does-not-exist');
    await expect(page.locator('body')).toContainText('Dish not found');

    await page.goto('/orders/does-not-exist');
    await expect(page.locator('body')).toContainText('Order not found');
  });
});
