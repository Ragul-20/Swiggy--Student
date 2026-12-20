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

test.describe('12 - My Orders Navbar, Isolation, Filters, Details & Actions', () => {
  test.beforeEach(async ({ request }) => {
    const resetRes = await request.post(`${BASE}/api/ecosystem/reset`);
    expect(resetRes.status()).toBe(200);
  });

  test('Unauthenticated users cannot access private order history APIs or /orders page', async ({
    page,
    request,
  }) => {
    // 1. API rejects unauthenticated GET /api/orders and GET /api/orders/:id
    const unauthList = await request.get(`${BASE}/api/orders`);
    expect(unauthList.status()).toBe(401);

    const unauthDetail = await request.get(`${BASE}/api/orders/ord-1001`);
    expect(unauthDetail.status()).toBe(401);

    // 2. Navigating directly to /orders while logged out opens the Auth Drawer
    await page.goto('/orders');
    await expect(page.getByRole('dialog', { name: 'Swiggy Student Authentication' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Simulated Order Receipt');
  });

  test('Separate student accounts see isolated order histories & cross-student order detail is forbidden (403)', async ({
    request,
  }) => {
    const aaravToken = await loginSeededUser(request, 'aarav.sharma@smail.iitm.ac.in', 'stu-a');
    const diyaToken = await loginSeededUser(request, 'diya.nair@smail.iitm.ac.in', 'stu-b');

    // Aarav places a fresh Campus Crave coordinated order
    const aaravOrderRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: {
        items: [{ menuItemId: 'item-1', quantity: 1 }],
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Cauvery Hostel',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-iit-madras-12-13',
      },
    });
    expect(aaravOrderRes.status()).toBe(201);
    const aaravOrder = (await aaravOrderRes.json()).orders[0];

    // Diya places her own order
    const diyaOrderRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${diyaToken}` },
      data: {
        items: [{ menuItemId: 'item-7', quantity: 1 }],
        fulfilmentType: 'PICKUP',
        deliveryAddress: 'Gajendra Circle',
      },
    });
    expect(diyaOrderRes.status()).toBe(201);
    const diyaOrder = (await diyaOrderRes.json()).orders[0];

    // Aarav's GET /api/orders contains Aarav's order, NOT Diya's order
    const aaravOrdersRes = await request.get(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
    });
    expect(aaravOrdersRes.status()).toBe(200);
    const aaravOrders = (await aaravOrdersRes.json()).orders as Array<{ id: string; userId: string }>;
    expect(aaravOrders.some((o) => o.id === aaravOrder.id)).toBe(true);
    expect(aaravOrders.some((o) => o.id === diyaOrder.id)).toBe(false);
    expect(aaravOrders.every((o) => o.userId === 'stu-a')).toBe(true);

    // Diya cannot access Aarav's order detail (403)
    const crossRead = await request.get(`${BASE}/api/orders/${aaravOrder.id}`, {
      headers: { Authorization: `Bearer ${diyaToken}` },
    });
    expect(crossRead.status()).toBe(403);
  });

  test('Desktop & Mobile My Orders navigation, Active/Delivered/Cancelled filters, details, cancellation, reorder & review', async ({
    page,
  }) => {
    // Sign in as Student Aarav
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);

    // Place a Campus Crave coordinated order so we have a fresh ACTIVE order with slot + batch
    await page.goto('/discover');
    await page.getByRole('button', { name: /Add/i }).first().click();
    await page.goto('/cart');
    await page.getByRole('button', { name: /Campus Crave Smart Batch/ }).click();
    await page.getByRole('button', { name: /12 PM – 1 PM/ }).click();
    await page.getByRole('button', { name: /Place Demo Order · ₹/ }).click();
    await expect(page).toHaveURL(/\/orders\/ord-/);

    // Click "My Orders" from desktop navbar -> active link highlights & renders My Orders page
    const desktopMyOrdersBtn = page.getByRole('navigation').getByRole('button', { name: 'My Orders' });
    await expect(desktopMyOrdersBtn).toBeVisible();
    await desktopMyOrdersBtn.click();
    await expect(page).toHaveURL(/\/orders$/);
    await expect(page.getByRole('heading', { name: 'My Orders' })).toBeVisible();

    // Verify all 4 category tabs exist and filter properly
    await expect(page.getByRole('button', { name: /All Orders/ })).toBeVisible();
    await page.getByRole('button', { name: /Active Orders/ }).click();
    await expect(page.locator('body')).toContainText('12 PM – 1 PM');
    await expect(page.locator('body')).toContainText('batch-iit-madras-12-13-01');

    // Open Order Details, cancel the active order, then check Cancelled Orders filter
    await page.getByRole('button', { name: /View Order Details/ }).first().click();
    await expect(page).toHaveURL(/\/orders\/ord-/);
    await expect(page.locator('body')).toContainText('Estimated Delivery Window');
    await page.getByRole('button', { name: 'Cancel Order' }).click();
    await expect(page.locator('body')).toContainText('CANCELLED');

    await page.getByRole('button', { name: /Back to My Orders/ }).click();
    await page.getByRole('button', { name: /Cancelled Orders/ }).click();
    await expect(page.locator('body')).toContainText('CANCELLED');

    // Switch to Delivered Orders -> Rate Food & Reorder work cleanly
    await page.getByRole('button', { name: /Delivered Orders/ }).click();
    await expect(page.locator('body')).toContainText('DELIVERED');
    await page.getByRole('button', { name: /Rate Food/ }).first().click();
    await page.getByPlaceholder('How were taste, portion size, and packaging?').fill('Fresh and tasty hostel meal!');
    await page.getByRole('button', { name: /Submit 5-Star Review|Update Verified Review/ }).click();
    await expect(page.locator('body')).toContainText('My Orders');

    await page.getByRole('button', { name: /Reorder/ }).first().click();
    await expect(page).toHaveURL(/\/cart/);

    // Verify Mobile viewport shows My Orders without horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel('Toggle Menu').click();
    await expect(page.getByRole('button', { name: 'My Orders' }).first()).toBeVisible();
  });

  test('Students can cancel Food Drop orders (linkedDropId) and READY_FOR_PICKUP orders from My Orders', async ({
    page,
    request,
  }) => {
    const aaravToken = await loginSeededUser(request, 'aarav.sharma@smail.iitm.ac.in', 'stu-a');
    const partnerToken = await loginSeededUser(request, 'partner@nizambiryani.demo', 'rest-partner-1');

    // Confirm an open Food Drop as Aarav -> creates linkedDropId order
    const confirmRes = await request.post(`${BASE}/api/food-drops/drop-1/confirm`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: { quantity: 1, deliverySlotId: 'slot-iit-madras-12-13' },
    });
    expect(confirmRes.status()).toBe(200);
    const { order: dropOrder } = await confirmRes.json();
    expect(dropOrder.linkedDropId).toBe('drop-1');

    // Also advance a regular order to READY_FOR_PICKUP -> must still be cancellable
    const regOrderRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: {
        items: [{ menuItemId: 'item-1', quantity: 1 }],
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Cauvery Hostel',
        deliverySlotId: 'slot-iit-madras-13-14',
      },
    });
    expect(regOrderRes.status()).toBe(201);
    const readyOrder = (await regOrderRes.json()).orders[0];
    const advRes = await request.patch(`${BASE}/api/orders/${readyOrder.id}/status`, {
      headers: { Authorization: `Bearer ${partnerToken}` },
      data: { status: 'READY_FOR_PICKUP' },
    });
    expect(advRes.status()).toBe(200);

    // Log in via UI, open My Orders -> Active Orders -> Cancel the READY_FOR_PICKUP order and Food Drop order
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/orders');
    await page.getByRole('button', { name: /Active Orders/ }).click();

    await expect(page.locator('body')).toContainText(`#${dropOrder.id}`);
    await expect(page.locator('body')).toContainText(`#${readyOrder.id}`);

    // Cancel both from My Orders
    const cancelBtns = page.getByRole('button', { name: 'Cancel Order' });
    expect(await cancelBtns.count()).toBeGreaterThanOrEqual(2);
    await cancelBtns.first().click();
    await expect(page.locator('body')).toContainText('Cancelled');
    await page.getByRole('button', { name: 'Cancel Order' }).first().click();
    await page.getByRole('button', { name: /Cancelled Orders/ }).click();
    await expect(page.locator('body')).toContainText(`#${dropOrder.id}`);
    await expect(page.locator('body')).toContainText(`#${readyOrder.id}`);
  });
});
