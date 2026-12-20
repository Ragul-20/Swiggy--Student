import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:3000';

test.describe('08 - Security, RBAC, Validation & Concurrency Hardening', () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${BASE}/api/ecosystem/reset`);
  });

  test('Browser login stores NO auth tokens in localStorage and survives reload via HttpOnly cookies', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('aarav.sharma@smail.iitm.ac.in').fill('aarav.sharma@smail.iitm.ac.in');
    await page.getByPlaceholder('Min 6 characters').fill('demo123');
    await page.getByRole('dialog', { name: 'Swiggy Student Authentication' }).getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/(home|onboarding)/);

    // Ensure sensitive JWTs are never persisted in localStorage or sessionStorage
    const storageCheck = await page.evaluate(() => ({
      jwtLocal: localStorage.getItem('swiggy_student_jwt_token_v1'),
      allLocalKeys: Object.keys(localStorage),
      allSessionKeys: Object.keys(sessionStorage),
    }));
    expect(storageCheck.jwtLocal).toBeNull();
    expect(storageCheck.allLocalKeys.join(',')).not.toMatch(/token|jwt/i);
    expect(storageCheck.allSessionKeys.join(',')).not.toMatch(/token|jwt/i);

    // Reloading page preserves authenticated session seamlessly via HttpOnly cookies
    await page.reload();
    await expect(page).toHaveURL(/\/(home|onboarding)/);
    await expect(page.getByText(/Aarav/i).first()).toBeVisible();
  });

  test('Refresh token rotation works once and replay triggers full family revocation', async ({ playwright }) => {
    const ctx = await playwright.request.newContext({ baseURL: BASE });
    const loginRes = await ctx.post('/api/auth/login', {
      data: { email: 'aarav.sharma@smail.iitm.ac.in', password: 'demo123' },
    });
    expect(loginRes.status()).toBe(200);

    const setCookies = loginRes.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie');
    const initialRefreshCookie = setCookies.find((c) => c.value.startsWith('swiggy_refresh_token='));
    expect(initialRefreshCookie).toBeTruthy();

    // First refresh succeeds and rotates the refresh cookie
    const refresh1 = await ctx.post('/api/auth/refresh');
    expect(refresh1.status()).toBe(200);

    // Replay the stale first refresh cookie using a separate context -> must fail & revoke family!
    const attackerCtx = await playwright.request.newContext({
      baseURL: BASE,
      extraHTTPHeaders: {
        cookie: initialRefreshCookie!.value.split(';')[0],
      },
    });
    const replayRes = await attackerCtx.post('/api/auth/refresh');
    expect(replayRes.status()).toBe(401);

    // Because reuse was detected, even the rotated cookie in the legitimate context is now revoked!
    const refreshAfterReuse = await ctx.post('/api/auth/refresh');
    expect(refreshAfterReuse.status()).toBe(401);

    await attackerCtx.dispose();
    await ctx.dispose();
  });

  test('Invalid JWT is rejected, NoSQL injection blocked, CSRF origin rejected, and SSRF URLs denied', async ({ request }) => {
    // 1. Tampered Bearer token returns 401
    const badJwt = await request.get(`${BASE}/api/auth/me`, {
      headers: { Authorization: 'Bearer tampered.invalid.jwt' },
    });
    expect(badJwt.status()).toBe(401);

    // 2. NoSQL injection operator payload returns 400
    const nosqlRes = await request.post(`${BASE}/api/auth/login`, {
      data: { email: { $ne: null }, password: { $gt: '' } },
    });
    expect(nosqlRes.status()).toBe(400);

    // 3. Untrusted cross-site Origin rejected with 403 by CSRF guard
    const csrfRes = await request.post(`${BASE}/api/auth/logout`, {
      headers: { Origin: 'https://evil-attacker.example' },
    });
    expect(csrfRes.status()).toBe(403);

    // 4. Login as Partner & verify SSRF loopback / cloud metadata URLs are rejected
    const partnerLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'partner@nizambiryani.demo', password: 'demo123' },
    });
    expect(partnerLogin.status()).toBe(200);
    const { token: partnerToken } = await partnerLogin.json();

    const ssrfRes = await request.post(`${BASE}/api/menu-items`, {
      headers: { Authorization: `Bearer ${partnerToken}` },
      data: {
        restaurantId: 'rest-nizam-biryani',
        name: 'SSRF Test Biryani',
        category: 'Biryani',
        price: 120,
        originalPrice: 150,
        imageUrl: 'http://169.254.169.254/latest/meta-data/iam',
      },
    });
    expect(ssrfRes.status()).toBe(400);
    const ssrfBody = await ssrfRes.json();
    expect(ssrfBody.error).toContain('SSRF');
  });

  test('Cross-campus & IDOR ownership boundaries and Platform Admin user provisioning + Audit Logs work', async ({ request }) => {
    // Login IIT Madras student (Aarav) & peer student (Diya)
    const stuLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'aarav.sharma@smail.iitm.ac.in', password: 'demo123' },
    });
    expect(stuLogin.status()).toBe(200);
    const { token: aaravToken } = await stuLogin.json();

    // Student cannot read audit logs (403)
    const unauthAdminRes = await request.get(`${BASE}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
    });
    expect(unauthAdminRes.status()).toBe(403);

    // Diya places an order; Aarav tries IDOR cancellation on Diya's order (403)
    const diyaLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'diya.nair@smail.iitm.ac.in', password: 'demo123' },
    });
    expect(diyaLogin.status()).toBe(200);
    const { token: diyaToken } = await diyaLogin.json();
    const orderRes = await request.post(`${BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${diyaToken}` },
      data: {
        items: [{ menuItemId: 'item-2', quantity: 1 }],
        fulfilmentType: 'PICKUP',
        deliveryAddress: 'Sarayu Gate',
      },
    });
    expect(orderRes.status()).toBe(201);
    const { orders } = await orderRes.json();

    const idorCancel = await request.post(`${BASE}/api/orders/${orders[0].id}/cancel`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
    });
    expect(idorCancel.status()).toBe(403);

    // Aarav (IIT Madras) tries confirming an Anna University drop (403)
    const partnerLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'partner@nizambiryani.demo', password: 'demo123' },
    });
    const { token: partnerToken } = await partnerLogin.json();
    const dropRes = await request.post(`${BASE}/api/food-drops`, {
      headers: { Authorization: `Bearer ${partnerToken}` },
      data: {
        campusId: 'anna-univ',
        restaurantId: 'rest-nizam-biryani',
        dishName: 'Anna Hostel Biryani Drop',
        offerPrice: 99,
        originalPrice: 160,
        minOrders: 2,
        pickupPoint: 'CEG Main Gate',
        durationMinutes: 60,
      },
    });
    expect(dropRes.status()).toBe(201);
    const { drop } = await dropRes.json();

    const crossCampusConfirm = await request.post(`${BASE}/api/food-drops/${drop.id}/confirm`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: { quantity: 1 },
    });
    expect(crossCampusConfirm.status()).toBe(403);

    // Platform Admin provisions new Campus Admin -> records Audit Log
    const adminLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'ops@swiggystudent.demo', password: 'demo123' },
    });
    expect(adminLogin.status()).toBe(200);
    const { token: adminToken } = await adminLogin.json();

    const provRes = await request.post(`${BASE}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: 'Security Proctor',
        email: 'proctor.sec@nit.edu',
        password: 'StrongPassword123',
        role: 'CAMPUS_ADMIN',
        campusId: 'nit-trichy',
      },
    });
    expect(provRes.status()).toBe(201);

    const logsRes = await request.get(`${BASE}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(logsRes.status()).toBe(200);
    const { auditLogs } = await logsRes.json();
    expect(auditLogs.some((l: { action: string }) => l.action === 'USER_PROVISIONED')).toBeTruthy();
  });

  test('Idempotency-Key prevents duplicate orders, Coupon limits hold under race, and Campus Crave concurrent confirms activate cleanly', async ({ request }) => {
    const aaravLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'aarav.sharma@smail.iitm.ac.in', password: 'demo123' },
    });
    const { token: aaravToken } = await aaravLogin.json();
    const diyaLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'diya.nair@smail.iitm.ac.in', password: 'demo123' },
    });
    const { token: diyaToken } = await diyaLogin.json();
    const adminLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'ops@swiggystudent.demo', password: 'demo123' },
    });
    const { token: adminToken } = await adminLogin.json();

    // 1. Idempotency-Key deduplicates duplicate checkout submissions
    const idemKey = `idem-order-${Date.now()}`;
    const orderPayload = {
      items: [{ menuItemId: 'item-2', quantity: 1 }],
      fulfilmentType: 'PICKUP',
      deliveryAddress: 'Gajendra Circle',
    };
    const [o1, o2] = await Promise.all([
      request.post(`${BASE}/api/orders`, {
        headers: { Authorization: `Bearer ${aaravToken}`, 'Idempotency-Key': idemKey },
        data: orderPayload,
      }),
      request.post(`${BASE}/api/orders`, {
        headers: { Authorization: `Bearer ${aaravToken}`, 'Idempotency-Key': idemKey },
        data: orderPayload,
      }),
    ]);
    expect(o1.status()).toBe(201);
    expect(o2.status()).toBe(201);
    const body1 = await o1.json();
    const body2 = await o2.json();
    expect(body1.orders[0].id).toBe(body2.orders[0].id);

    // 2. Single-use coupon limit holds strictly even under concurrent attempts
    const cpnRes = await request.post(`${BASE}/api/coupons`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        code: 'ONEUSE50',
        title: 'Single Use Test',
        discountType: 'FLAT',
        discountValue: 50,
        minOrderAmount: 100,
        maxDiscount: 50,
        redemptionLimit: 1,
        eligibleRestaurantIds: [],
        expiresAt: '2028-12-31',
        studentPassOnly: false,
      },
    });
    expect(cpnRes.status()).toBe(201);

    const [cTry1, cTry2] = await Promise.all([
      request.post(`${BASE}/api/orders`, {
        headers: { Authorization: `Bearer ${aaravToken}` },
        data: {
          items: [{ menuItemId: 'item-2', quantity: 2 }],
          fulfilmentType: 'PICKUP',
          deliveryAddress: 'IITM Gate',
          couponCode: 'ONEUSE50',
        },
      }),
      request.post(`${BASE}/api/orders`, {
        headers: { Authorization: `Bearer ${diyaToken}` },
        data: {
          items: [{ menuItemId: 'item-2', quantity: 2 }],
          fulfilmentType: 'PICKUP',
          deliveryAddress: 'IITM Gate',
          couponCode: 'ONEUSE50',
        },
      }),
    ]);
    const statuses = [cTry1.status(), cTry2.status()].sort();
    expect(statuses).toEqual([201, 400]);

    // 3. Concurrent Campus Crave Food Drop confirmations serialize and activate cleanly
    const partnerLogin = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'partner@nizambiryani.demo', password: 'demo123' },
    });
    const { token: partnerToken } = await partnerLogin.json();
    const dropRes = await request.post(`${BASE}/api/food-drops`, {
      headers: { Authorization: `Bearer ${partnerToken}` },
      data: {
        campusId: 'iit-madras',
        restaurantId: 'rest-nizam-biryani',
        dishName: 'Midnight Chicken Bowl Drop',
        offerPrice: 89,
        originalPrice: 159,
        minOrders: 2,
        pickupPoint: 'Himalaya Lawn',
        durationMinutes: 60,
      },
    });
    expect(dropRes.status()).toBe(201);
    const { drop } = await dropRes.json();

    const [conf1, conf2] = await Promise.all([
      request.post(`${BASE}/api/food-drops/${drop.id}/confirm`, {
        headers: { Authorization: `Bearer ${aaravToken}` },
        data: { quantity: 1 },
      }),
      request.post(`${BASE}/api/food-drops/${drop.id}/confirm`, {
        headers: { Authorization: `Bearer ${diyaToken}` },
        data: { quantity: 1 },
      }),
    ]);
    expect(conf1.status()).toBe(200);
    expect(conf2.status()).toBe(200);

    // Duplicate confirm from Aarav is blocked cleanly with 409
    const dupConfirm = await request.post(`${BASE}/api/food-drops/${drop.id}/confirm`, {
      headers: { Authorization: `Bearer ${aaravToken}` },
      data: { quantity: 1 },
    });
    expect(dupConfirm.status()).toBe(409);
  });

  test('Rate limiting enforces 429 on rapid forgot-password burst', async ({ request }) => {
    let saw429 = false;
    for (let i = 0; i < 8; i++) {
      const res = await request.post(`${BASE}/api/auth/forgot-password`, {
        data: { email: 'aarav.sharma@smail.iitm.ac.in' },
      });
      if (res.status() === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBeTruthy();

    // Ecosystem reset restores clean state and clears rate limit buckets for future runs
    const resetRes = await request.post(`${BASE}/api/ecosystem/reset`);
    expect(resetRes.status()).toBe(200);
  });
});
