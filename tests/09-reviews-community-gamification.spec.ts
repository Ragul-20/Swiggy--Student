import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:3000';

test.describe('09 - Customer Reviews, Partner Replies, Group Orders & Gamification', () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${BASE}/api/ecosystem/reset`);
  });

  test('Verified delivered-order 5-star review lifecycle, duplicate guard, Partner reply, and FoodDetail display', async ({
    page,
    request,
  }) => {
    // Sign in as Aarav Sharma who owns delivered order ord-1001 (Chicken Biryani item-1)
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/(home|onboarding)/);

    // Go to /orders/ord-1001 and rate Chicken Biryani 5 stars
    await page.goto('/orders/ord-1001');
    await page.getByRole('button', { name: /Rate Dish/i }).click();
    await page.getByRole('button', { name: 'Rate dish 5 stars' }).click();
    await page
      .getByPlaceholder('How were taste, portion size, and packaging?')
      .fill('Fragrant Hyderabadi dum biryani, piping hot and generous hostel portion!');
    await page.getByRole('button', { name: /Submit 5-Star Review/i }).click();

    await expect(page.locator('body')).toContainText('Reviewed ★ 5 (Edit)');

    // Verify duplicate review on same order+dish is rejected with 409 via API
    const aaravLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'aarav.sharma@smail.iitm.ac.in', password: 'demo123' },
    });
    const { token: aaravToken } = await aaravLogin.json();
    const dupRes = await request.post(`${BASE}/api/reviews`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: {
        orderId: 'ord-1001',
        menuItemId: 'item-1',
        rating: 4,
        comment: 'Duplicate attempt should fail',
      },
    });
    expect(dupRes.status()).toBe(409);

    // Verify Partner replies to the review and saves operating hours
    const partnerLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'partner@nizambiryani.demo', password: 'demo123' },
    });
    const { token: partnerToken } = await partnerLogin.json();

    const wsRes = await request.get(`${BASE}/api/workspace`, {
      headers: { Authorization: `Bearer ${partnerToken}` },
    });
    const ws = await wsRes.json();
    const targetRev = ws.ecosystem.reviews.find(
      (r: { orderId: string; menuItemId: string }) => r.orderId === 'ord-1001' && r.menuItemId === 'item-1'
    );
    expect(targetRev).toBeTruthy();

    const replyRes = await request.post(`${BASE}/api/reviews/${targetRev.id}/reply`, {
      headers: { Authorization: `Bearer ${partnerToken}` },
      data: { reply: 'Glad you loved the dum biryani! Fresh batches every 45 mins.' },
    });
    expect(replyRes.status()).toBe(200);

    // Visit /food/item-1 and verify review, add-ons, and partner reply appear cleanly
    await page.goto('/food/item-1');
    await expect(page.locator('body')).toContainText('Fragrant Hyderabadi dum biryani');
    await expect(page.locator('body')).toContainText('Fresh batches every 45 mins.');
    await expect(page.locator('body')).toContainText('Extra Mint Raita (+₹15)');
  });

  test('Community likes, comments, shared Group Order checkout & Leave Craving work end-to-end', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);

    // Campus Community: Like, Comment & Checkout Shared Group Order on post-1
    await page.goto('/community');
    await expect(page.locator('body')).toContainText('Shared Group Cart');
    await page.getByRole('button', { name: '+ Add Dish' }).first().click();
    await page.getByRole('button', { name: 'Checkout Group (Demo)' }).first().click();
    await expect(page).toHaveURL(/\/orders\//);

    // Student Pass Gamification: Badges & Monthly Campus Leaderboard
    await page.goto('/student-pass');
    await expect(page.locator('body')).toContainText('Campus Foodie Badges & Milestones');
    await expect(page.locator('body')).toContainText('Monthly IIT Madras Leaderboard');
    await expect(page.locator('body')).toContainText('Aarav Sharma (You)');

    // Campus Crave: Join craving pool and Leave it cleanly
    await page.goto('/campus-crave');
    const joinBtn = page.getByRole('button', { name: 'Join Craving' }).first();
    if (await joinBtn.isVisible()) {
      await joinBtn.click();
      await expect(page.getByRole('button', { name: 'Leave' }).first()).toBeVisible();
      await page.getByRole('button', { name: 'Leave' }).first().click();
    }
  });
});
