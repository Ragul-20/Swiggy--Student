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

test.describe('11 - Campus Crave Smart Delivery Slots, Batch Aggregation & Shared Fee Calculation', () => {
  test.beforeEach(async ({ request }) => {
    const resetRes = await request.post(`${BASE}/api/ecosystem/reset`);
    expect(resetRes.status()).toBe(200);
  });

  test('Scenarios 1-7 & 9: Single/multi orders, 10->11 split, partial batch, slot/campus isolation, tamper-proof backend fees, expiry & cancellation', async ({
    request,
  }) => {
    // 1. Verify default 4 Campus Crave slots exist for iit-madras & anna-univ
    const slotsRes = await request.get(`${BASE}/api/campus-crave/slots?campusId=iit-madras`);
    expect(slotsRes.status()).toBe(200);
    const slotsJson = await slotsRes.json();
    expect(slotsJson.slots.map((s: { label: string }) => s.label)).toEqual([
      '11 AM – 12 PM',
      '12 PM – 1 PM',
      '1 PM – 2 PM',
      '2 PM – 3 PM',
    ]);
    expect(slotsJson.pricing).toMatchObject({
      regularDeliveryFee: 40,
      campusCraveDeliveryFee: 10,
      potentialSavings: 30,
      maxBatchSize: 10,
    });

    // Authenticate Student A & Student B (IIT Madras), plus Campus Admin
    const aaravToken = await loginSeededUser(request, 'aarav.sharma@smail.iitm.ac.in', 'stu-a');
    const diyaToken = await loginSeededUser(request, 'diya.nair@smail.iitm.ac.in', 'stu-b');
    const adminToken = await loginSeededUser(request, 'ops@swiggystudent.demo', 'platform-admin-1');

    // Register a student at Anna University (or create via admin when Atlas is offline)
    const annaEmail = `meera.anna.${Date.now()}@annauniv.edu`;
    const annaReg = await request.post(`${BASE}/api/auth/register`, {
      data: {
        name: 'Meera Anna Univ',
        email: annaEmail,
        password: 'Password123',
        role: 'STUDENT',
        campusId: 'anna-univ',
      },
    });
    let annaToken: string;
    if (annaReg.status() === 201) {
      annaToken = (await annaReg.json()).token;
    } else {
      const adminCreate = await request.post(`${BASE}/api/admin/users`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: {
          name: 'Meera Anna Univ',
          email: annaEmail,
          password: 'Password123',
          role: 'STUDENT',
          campusId: 'anna-univ',
        },
      });
      expect(adminCreate.status()).toBe(201);
      const annaLogin = await request.post(`${BASE}/api/auth/login`, {
        data: { email: annaEmail, password: 'Password123' },
      });
      expect(annaLogin.status()).toBe(200);
      annaToken = (await annaLogin.json()).token;
    }

    // Scenario 1: One student places an order & backend ignores spoofed frontend fee fields
    const singleOrderRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: {
        items: [{ menuItemId: 'item-1', quantity: 1 }], // ₹120 Chicken Biryani
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Cauvery Hostel',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-iit-madras-12-13',
        // Attempted client tampering (must be ignored by validation/backend):
        deliveryFee: 0,
        deliverySavings: 999,
        totalAmount: 1,
      },
    });
    expect(singleOrderRes.status()).toBe(201);
    const singleJson = await singleOrderRes.json();
    const firstOrder = singleJson.orders[0];
    // Scenario 1: Single student places an order -> full ₹40 base delivery fee (ignores spoofed client values)
    expect(firstOrder).toMatchObject({
      campusId: 'iit-madras',
      campusName: 'IIT Madras',
      deliverySlotId: 'slot-iit-madras-12-13',
      deliverySlotLabel: '12 PM – 1 PM',
      estimatedDeliveryWindow: '12 PM – 1 PM',
      subtotal: 120,
      regularDeliveryFee: 40,
      deliveryFee: 40,
      deliverySavings: 0,
      deliverySplitCount: 1,
      totalAmount: 160,
      batchNumber: 1,
      batchOrderCount: 1,
      batchMaxCapacity: 10,
      campusCraveCoordinated: true,
    });

    // Scenario 2: 2nd student selects same campus & slot -> share Batch #1 & split ₹40 equally (₹20 each)
    const secondOrderRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${diyaToken}` },
      data: {
        items: [{ menuItemId: 'item-7', quantity: 1 }], // ₹60 Masala Dosa
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Sarayu Hostel',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-iit-madras-12-13',
      },
    });
    expect(secondOrderRes.status()).toBe(201);
    const secondOrder = (await secondOrderRes.json()).orders[0];
    expect(secondOrder.batchId).toBe(firstOrder.batchId);
    expect(secondOrder.batchOrderCount).toBe(2);
    expect(secondOrder).toMatchObject({
      regularDeliveryFee: 40,
      deliveryFee: 20,
      deliverySavings: 20,
      deliverySplitCount: 2,
      totalAmount: 80,
    });

    // First student's existing order in the same slot/batch automatically updated to split equally too (₹20)
    const firstOrderRebalancedRes = await request.get(`${BASE}/api/orders/${firstOrder.id}`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
    });
    expect(firstOrderRebalancedRes.status()).toBe(200);
    const firstOrderRebalanced = (await firstOrderRebalancedRes.json()).order;
    expect(firstOrderRebalanced).toMatchObject({
      deliveryFee: 20,
      deliverySavings: 20,
      deliverySplitCount: 2,
      totalAmount: 140,
    });

    // Scenario 3: Fill remaining 8 spots in Batch #1 (total 10/10)
    for (let i = 3; i <= 10; i++) {
      const token = i % 2 === 0 ? diyaToken : aaravToken;
      const res = await request.post(`${BASE}/api/orders`, {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          items: [{ menuItemId: 'item-1', quantity: 1 }],
          fulfilmentType: 'DELIVERY',
          deliveryAddress: 'Hostel Zone',
          campusCraveCoordinated: true,
          deliverySlotId: 'slot-iit-madras-12-13',
        },
      });
      expect(res.status()).toBe(201);
      const ord = (await res.json()).orders[0];
      expect(ord.batchId).toBe(firstOrder.batchId);
      expect(ord.batchOrderCount).toBe(i);
    }

    // Scenario 4: 11th order automatically enters new Batch #2
    const eleventhRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: {
        items: [{ menuItemId: 'item-1', quantity: 1 }],
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Cauvery Hostel',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-iit-madras-12-13',
      },
    });
    expect(eleventhRes.status()).toBe(201);
    const eleventhOrder = (await eleventhRes.json()).orders[0];
    expect(eleventhOrder.batchId).not.toBe(firstOrder.batchId);
    expect(eleventhOrder.batchNumber).toBe(2);
    expect(eleventhOrder.batchOrderCount).toBe(1);

    // Scenario 5 & 7: Different delivery slot (1 PM - 2 PM) with partial batch (< 10, e.g. 3 orders)
    for (let i = 1; i <= 3; i++) {
      const res = await request.post(`${BASE}/api/orders`, {
        headers: { Authorization: `Bearer ${aaravToken}` },
        data: {
          items: [{ menuItemId: 'item-1', quantity: 1 }],
          fulfilmentType: 'DELIVERY',
          deliveryAddress: 'Cauvery Hostel',
          campusCraveCoordinated: true,
          deliverySlotId: 'slot-iit-madras-13-14',
        },
      });
      expect(res.status()).toBe(201);
      const ord = (await res.json()).orders[0];
      expect(ord.deliverySlotId).toBe('slot-iit-madras-13-14');
      expect(ord.batchNumber).toBe(1);
      expect(ord.batchOrderCount).toBe(i);
      expect(ord.batchId).not.toBe(firstOrder.batchId);
    }

    // Scenario 6: Different campus (Anna Univ) never shares batches with IIT Madras
    const annaOrderRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${annaToken}` },
      data: {
        items: [{ menuItemId: 'item-1', quantity: 1 }],
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Kurinji Hostel',
        campusId: 'anna-univ',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-anna-univ-12-13',
      },
    });
    expect(annaOrderRes.status()).toBe(201);
    const annaOrder = (await annaOrderRes.json()).orders[0];
    expect(annaOrder.campusId).toBe('anna-univ');
    expect(annaOrder.batchId).not.toBe(firstOrder.batchId);

    // IIT Madras student cannot book Anna Univ slot (rejected cleanly)
    const crossCampusSlotTry = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: {
        items: [{ menuItemId: 'item-1', quantity: 1 }],
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Hostel',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-anna-univ-12-13',
      },
    });
    expect(crossCampusSlotTry.status()).toBe(400);

    // Verify batch states before cancellation
    const batchCheckBefore = await request.get(
      `${BASE}/api/campus-crave/batches?campusId=iit-madras&deliverySlotId=slot-iit-madras-12-13`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    expect(batchCheckBefore.status()).toBe(200);
    const beforeJson = await batchCheckBefore.json();
    expect(beforeJson.batches).toHaveLength(2);
    expect(beforeJson.batches[0]).toMatchObject({ batchNumber: 1, orderCount: 10, status: 'FULL' });
    expect(beforeJson.batches[1]).toMatchObject({ batchNumber: 2, orderCount: 1, status: 'OPEN' });

    // Scenario 9a: Cancel an order from Batch #1 -> decrements orderCount 10->9, reopens FULL->OPEN, decrements slot count 11->10
    const cancelRes = await request.post(`${BASE}/api/orders/${firstOrder.id}/cancel`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
    });
    expect(cancelRes.status()).toBe(200);
    const cancelledOrder = (await cancelRes.json()).order;
    expect(cancelledOrder.status).toBe('CANCELLED');

    const batchCheckAfter = await request.get(
      `${BASE}/api/campus-crave/batches?campusId=iit-madras&deliverySlotId=slot-iit-madras-12-13`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const afterJson = await batchCheckAfter.json();
    expect(afterJson.batches[0]).toMatchObject({ batchNumber: 1, orderCount: 9, status: 'OPEN' });
    const slotAfterCancel = afterJson.slots.find(
      (s: { id: string }) => s.id === 'slot-iit-madras-12-13'
    );
    expect(slotAfterCancel.confirmedOrdersCount).toBe(10);

    // Next order automatically refills the reopened spot in Batch #1 (10/10, FULL again)
    const refillRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${diyaToken}` },
      data: {
        items: [{ menuItemId: 'item-7', quantity: 1 }],
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Sarayu Hostel',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-iit-madras-12-13',
      },
    });
    expect(refillRes.status()).toBe(201);
    const refillOrder = (await refillRes.json()).orders[0];
    expect(refillOrder.batchId).toBe(firstOrder.batchId);
    expect(refillOrder.batchOrderCount).toBe(10);

    // Scenario 9b: Prevent selection of expired & unavailable slots
    const disableRes = await request.patch(`${BASE}/api/campus-crave/slots/slot-iit-madras-11-12`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { isAvailable: false },
    });
    expect(disableRes.status()).toBe(200);

    const unavailableTry = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: {
        items: [{ menuItemId: 'item-1', quantity: 1 }],
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Hostel',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-iit-madras-11-12',
      },
    });
    expect(unavailableTry.status()).toBe(400);

    const expireRes = await request.patch(`${BASE}/api/campus-crave/slots/slot-iit-madras-14-15`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { expiresAt: new Date(Date.now() - 60_000).toISOString() },
    });
    expect(expireRes.status()).toBe(200);

    const expiredTry = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: {
        items: [{ menuItemId: 'item-1', quantity: 1 }],
        fulfilmentType: 'DELIVERY',
        deliveryAddress: 'Hostel',
        campusCraveCoordinated: true,
        deliverySlotId: 'slot-iit-madras-14-15',
      },
    });
    expect(expiredTry.status()).toBe(400);
  });

  test('Scenario 8: 50 simultaneous orders from same campus and slot create 5 batches of 10 orders each with zero overflow', async ({
    request,
  }) => {
    const tokens: string[] = [
      await loginSeededUser(request, 'aarav.sharma@smail.iitm.ac.in', 'stu-a'),
      await loginSeededUser(request, 'diya.nair@smail.iitm.ac.in', 'stu-b'),
      await loginSeededUser(request, 'karthik.s@smail.iitm.ac.in', 'stu-c'),
    ];
    const adminToken = await loginSeededUser(request, 'ops@swiggystudent.demo', 'platform-admin-1');

    // Fire 50 simultaneous order requests into slot-iit-madras-11-12
    const slotId = 'slot-iit-madras-11-12';
    const responses = await Promise.all(
      Array.from({ length: 50 }, (_, idx) => {
        const token = tokens[idx % tokens.length];
        return request.post(`${BASE}/api/orders`, {
          headers: { Authorization: `Bearer ${token}` },
          data: {
            items: [{ menuItemId: 'item-1', quantity: 1 }],
            fulfilmentType: 'DELIVERY',
            deliveryAddress: `Hostel Room ${100 + idx}`,
            campusCraveCoordinated: true,
            deliverySlotId: slotId,
          },
        });
      })
    );

    const createdOrders = [];
    for (const res of responses) {
      expect(res.status()).toBe(201);
      const body = await res.json();
      createdOrders.push(body.orders[0]);
    }
    expect(createdOrders).toHaveLength(50);

    // Fetch authoritative batches & slot from DB
    const batchRes = await request.get(
      `${BASE}/api/campus-crave/batches?campusId=iit-madras&deliverySlotId=${slotId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    expect(batchRes.status()).toBe(200);
    const { batches, slots } = await batchRes.json();

    expect(batches).toHaveLength(5);
    const allOrderIds = new Set<string>();
    for (let i = 0; i < 5; i++) {
      expect(batches[i].batchNumber).toBe(i + 1);
      expect(batches[i].orderCount).toBe(10);
      expect(batches[i].maxCapacity).toBe(10);
      expect(batches[i].status).toBe('FULL');
      expect(batches[i].orderIds).toHaveLength(10);
      for (const oid of batches[i].orderIds) {
        allOrderIds.add(oid);
      }
    }
    expect(allOrderIds.size).toBe(50);

    const targetSlot = slots.find((s: { id: string }) => s.id === slotId);
    expect(targetSlot.confirmedOrdersCount).toBe(50);
  });

  test('UI E2E: Delivery fee on every food & equal slot split when second student joins same slot', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);

    // Verify Campus Crave page shows all 4 smart slots
    await page.goto('/campus-crave');
    await expect(page.locator('body')).toContainText('11 AM – 12 PM');
    await expect(page.locator('body')).toContainText('12 PM – 1 PM');
    await expect(page.locator('body')).toContainText('1 PM – 2 PM');
    await expect(page.locator('body')).toContainText('2 PM – 3 PM');

    // Add item from Food Discovery (shows delivery charge note) & open Cart
    await page.goto('/discover');
    await expect(page.locator('body')).toContainText('₹40 delivery · splits equally per slot');
    await page.getByRole('button', { name: /Add/i }).first().click();
    await page.goto('/cart');

    // Pick 1 PM - 2 PM slot (first student in slot -> ₹40 delivery)
    await page.getByRole('button', { name: /1 PM – 2 PM/ }).click();
    await expect(page.locator('body')).toContainText('Base Delivery Charge');
    await expect(page.locator('body')).toContainText('Delivery Charge (1 student in slot)');

    await page.getByRole('button', { name: /Place Demo Order · ₹/ }).click();
    await expect(page).toHaveURL(/\/orders\/ord-/);

    // Order Confirmation shows slot, batch, and ₹40 solo delivery charge
    await expect(page.locator('body')).toContainText('Selected Delivery Slot');
    await expect(page.locator('body')).toContainText('1 PM – 2 PM');
    await expect(page.locator('body')).toContainText('Batch ID');
    await expect(page.locator('body')).toContainText('1 / 10 orders');
    await expect(page.locator('body')).toContainText('Estimated Delivery Window');
    await expect(page.locator('body')).toContainText('Base Delivery Charge');
    await expect(page.locator('body')).toContainText('Final Payable (Demo)');

    // Second student (Diya) logs in, adds food, and chooses the same 1 PM - 2 PM slot -> splits ₹40 equally to ₹20!
    await page.goto('/login');
    await page.getByRole('button', { name: 'Diya Nair STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);

    await page.goto('/discover');
    await page.getByRole('button', { name: /Add/i }).first().click();
    await page.goto('/cart');
    await page.getByRole('button', { name: /1 PM – 2 PM/ }).click();

    await expect(page.locator('body')).toContainText('Split Delivery Charge (÷ 2 students)');
    await expect(page.locator('body')).toContainText('Slot Split Savings');
    await expect(page.locator('body')).toContainText('₹20');

    await page.getByRole('button', { name: /Place Demo Order · ₹/ }).click();
    await expect(page).toHaveURL(/\/orders\/ord-/);
    await expect(page.locator('body')).toContainText('2 / 10 orders');
    await expect(page.locator('body')).toContainText('Split Delivery Charge (÷ 2 students)');
    await expect(page.locator('body')).toContainText('Slot Split Savings');
  });
});
