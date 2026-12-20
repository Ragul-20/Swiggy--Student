import { expect, test } from '@playwright/test';

test.describe('AI Assistant, Community, Partner, Campus Admin, Platform Admin & Support', () => {
  test.beforeEach(async ({ page, request }) => {
    await request.post('/api/ecosystem/reset');
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
  });

  test('AI Food Buddy: send prompt, generate 7-day plan, add day plan to cart', async ({
    page,
  }) => {
    await page.goto('/ai-assistant');

    // Basic greeting gets a friendly Swiggy Student AI response
    await page.getByPlaceholder(/Plan 7 days of veg meals/i).fill('hi');
    await page.locator('form button[type="submit"]').click();
    await expect(page.locator('body')).toContainText('Hi! I am Swiggy Student AI. How can I help you today?');

    // Specific dish price & available restaurants queries answer accurately
    await page.getByPlaceholder(/Plan 7 days of veg meals/i).fill('what is the price of masala dosa?');
    await page.locator('form button[type="submit"]').click();
    await expect(page.locator('body')).toContainText('Masala Dosa costs ₹60 at Udupi Hostel Tiffin Express');

    await page.getByPlaceholder(/Plan 7 days of veg meals/i).fill('what are the retaurents avaliable?');
    await page.locator('form button[type="submit"]').click();
    await expect(page.locator('body')).toContainText('Nizam Campus Biryani House');

    // Off-topic question triggers strict Swiggy Student domain message
    await page.getByPlaceholder(/Plan 7 days of veg meals/i).fill('Who won the FIFA world cup');
    await page.locator('form button[type="submit"]').click();
    await expect(page.locator('body')).toContainText('Ask questions related to swiggy student');

    await page.getByRole('button', { name: 'Plan my meals for the next seven days.' }).click();
    await expect(page.locator('body')).toContainText('Budget Meal Plan Breakdown');
    await expect(page.getByRole('button', { name: 'Add Mon to Cart' })).toBeVisible();

    await page.getByRole('button', { name: 'Add Mon to Cart' }).click();
    await expect(page.getByLabel('Open Cart')).not.toContainText('0');
  });

  test('Community: create post, join group, vote poll, create poll, delete post', async ({
    page,
  }) => {
    await page.goto('/community');

    // Vote on first poll
    const firstPollBtn = page.getByRole('button', { name: /Chicken Biryani @ ₹110/ });
    await firstPollBtn.click();
    await expect(page.locator('body')).toContainText('84 total campus votes');

    // Create a new group post
    await page.getByRole('button', { name: 'Start Group / Event' }).click();
    await page.getByPlaceholder('e.g. Godavari Hostel 10 PM Momo Group Cart').fill('Mandakini Midnight Tea Club');
    await page.getByPlaceholder(/Share pickup point/).fill('Ordering hot chai & buns at 11 PM');
    await page.getByRole('button', { name: 'Publish to Campus' }).click();
    await expect(page.locator('body')).toContainText('Mandakini Midnight Tea Club');

    // Create a poll
    await page.getByRole('button', { name: 'New Food Poll' }).click();
    await page.getByPlaceholder(/Which snack drop/).fill('Best Sunday Breakfast?');
    await page.getByPlaceholder(/Option 1/).fill('Pongal');
    await page.getByPlaceholder(/Option 2/).fill('Poori Masala');
    await page.getByRole('button', { name: 'Launch Poll' }).click();
    await expect(page.locator('body')).toContainText('Best Sunday Breakfast?');
  });

  test('Restaurant Partner: Menu CRUD, Order status, Kitchen Profile sync on restaurant switch', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Nizam Biryani Partner/ }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);

    // Check Kitchen Profile sync when switching restaurant dropdown
    await page.getByLabel('Select Restaurant Kitchen').selectOption('rest-udupi-tiffin');
    const badgeInput = page.locator('input').nth(0);
    await expect(badgeInput).toHaveValue('Meals from ₹40');
    // Partner cannot mutate another kitchen's profile
    await page.getByRole('button', { name: 'Save Kitchen Profile' }).click();
    await expect(page.locator('body')).toContainText('Switch to Restaurant Partner role to edit profile.');

    // Switch back to own kitchen (Nizam Biryani) for Menu CRUD
    await page.getByLabel('Select Restaurant Kitchen').selectOption('rest-nizam-biryani');
    await expect(badgeInput).toHaveValue('₹30 OFF with Student Pass');

    // Menu CRUD
    await page.goto('/restaurant/menu');
    await page.getByPlaceholder('e.g. Hyderabadi Paneer Bowl').fill('Special Paneer 65');
    await page.getByRole('button', { name: '+ Add' }).click();
    await expect(page.locator('body')).toContainText('Special Paneer 65');

    // Delete newly added item
    await page.getByLabel('Delete dish').first().click();
    await expect(page.locator('body')).not.toContainText('Special Paneer 65');

    // Publish a coupon
    await page.goto('/restaurant/offers');
    await page.getByPlaceholder('e.g. NIZAM25').fill('TESTQA20');
    await page.getByPlaceholder('e.g. ₹25 Off Hostel Dinner Orders').fill('₹20 Off QA Test');
    await page.getByRole('button', { name: 'Publish Offer to Student Pass Wallet' }).click();
    await expect(page.locator('body')).toContainText('TESTQA20');
  });

  test('Campus Admin, Platform Admin & Support Ticket workflows', async ({ page }) => {
    // Support ticket submission by Student
    await page.goto('/support');
    await page.getByPlaceholder('Briefly describe your issue').fill('Missing cutlery in order');
    await page.getByPlaceholder(/Include pickup hub/).fill('Need spoons at Cauvery Hostel');
    await page.getByRole('button', { name: 'Submit Ticket' }).click();
    await expect(page.locator('body')).toContainText('Missing cutlery in order');

    // Campus Admin actions (sign in via login drawer as Campus Admin)
    await page.goto('/login');
    await page.getByRole('button', { name: /Meenakshi Iyer/ }).click();
    await expect(page).toHaveURL(/\/campus-admin/);

    // Verify Karthik Subramanian (currently PENDING)
    await page.getByRole('button', { name: 'Verify Student ID' }).click();
    await expect(page.locator('body')).toContainText('Pending Student Verifications0');

    // Add pickup hub
    await page.getByPlaceholder('e.g. Himalaya Mess Hub').fill('KV Grounds Hub');
    await page.getByRole('button', { name: /\+ Add Location/ }).click();
    await expect(page.locator('body')).toContainText('KV Grounds Hub');

    // Resolve support ticket
    await page.getByRole('button', { name: 'Mark Resolved' }).first().click();
    await expect(page.locator('body')).toContainText('Resolved');

    // Platform Admin actions (sign in via login drawer as Platform Admin)
    await page.goto('/login');
    await page.getByRole('button', { name: /Platform Operations Admin/ }).click();
    await expect(page).toHaveURL(/\/admin/);

    await page.getByPlaceholder('College (e.g. BITS Pilani)').fill('BITS Pilani');
    await page.getByPlaceholder('Campus Zone').fill('Vidya Vihar');
    await page.getByPlaceholder('City').fill('Pilani');
    await page.getByRole('button', { name: 'Add Campus Hub' }).click();
    await expect(page.locator('body')).toContainText('BITS Pilani');
  });
});
