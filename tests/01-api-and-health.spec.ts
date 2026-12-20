import { expect, test } from '@playwright/test';

test.describe('Backend APIs & Health Checks', () => {
  test('GET /api/health returns healthy configuration metadata', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.geminiConfigured).toBe('boolean');
    expect(typeof body.geminiModel).toBe('string');
    expect(typeof body.mongoConfigured).toBe('boolean');
    expect(body.authMode).toBe('JWT');
    expect(body.swiggyMcp).toBeTruthy();
    expect(body.swiggyMcp.authType).toBe('OAUTH_2_1_PKCE');
  });

  test('Public catalog vs JWT-protected workspace & RBAC privilege guards', async ({ request }) => {
    await request.post('/api/ecosystem/reset');

    // Public catalog scrubs private user/order data
    const catRes = await request.get('/api/catalog');
    expect(catRes.status()).toBe(200);
    const cat = await catRes.json();
    expect(Array.isArray(cat.campuses)).toBe(true);
    expect(cat.users).toEqual([]);
    expect(cat.orders).toEqual([]);

    // Unauthenticated workspace & protected endpoints reject cleanly with 401
    const unauthWs = await request.get('/api/workspace');
    expect(unauthWs.status()).toBe(401);

    // Self-registration forces non-privileged role even if role escalation is attempted
    const uniqueEmail = `jwtcheck-${Date.now()}@iitm.ac.in`;
    const regRes = await request.post('/api/auth/register', {
      data: {
        name: 'JWT Guard Student',
        email: uniqueEmail,
        password: 'password123',
        role: 'PLATFORM_ADMIN',
        campusId: 'iit-madras',
      },
    });
    expect(regRes.status()).toBe(201);
    const regBody = await regRes.json();
    expect(typeof regBody.token).toBe('string');
    expect(regBody.user.role).toBe('STUDENT');

    // Student JWT cannot hit Platform Admin endpoints (403)
    const adminForbidden = await request.patch('/api/restaurants/rest-nizam/approve', {
      headers: { Authorization: `Bearer ${regBody.token}` },
    });
    expect(adminForbidden.status()).toBe(403);
  });

  test('GET /api/ecosystem, PUT validation, and POST /api/ecosystem/reset', async ({ request }) => {
    await request.post('/api/ecosystem/reset');
    const getRes = await request.get('/api/ecosystem');
    expect(getRes.status()).toBe(200);
    const eco = await getRes.json();
    expect(Array.isArray(eco.campuses)).toBe(true);
    expect(eco.campuses.length).toBe(3);
    expect(Array.isArray(eco.restaurants)).toBe(true);
    expect(Array.isArray(eco.menuItems)).toBe(true);
    expect(Array.isArray(eco.cravings)).toBe(true);
    expect(Array.isArray(eco.foodDrops)).toBe(true);

    const badPut = await request.put('/api/ecosystem', {
      data: { invalid: true },
    });
    expect(badPut.status()).toBe(400);

    const resetRes = await request.post('/api/ecosystem/reset');
    expect(resetRes.status()).toBe(200);
    const resetData = await resetRes.json();
    expect(resetData.campuses.length).toBe(eco.campuses.length);
  });

  test('POST /api/ai/chat validates input and returns menu-grounded recommendations & 7-day meal plan', async ({
    request,
  }) => {
    const emptyRes = await request.post('/api/ai/chat', {
      data: { message: '   ' },
    });
    expect(emptyRes.status()).toBe(400);

    const ecoRes = await request.get('/api/ecosystem');
    const eco = await ecoRes.json();
    const validIds = new Set(eco.menuItems.map((m: { id: string }) => m.id));

    const vegRes = await request.post('/api/ai/chat', {
      data: {
        message: 'Find vegetarian meals under ₹120',
        campusId: 'iit-madras',
        dietaryPreference: 'VEG',
        weeklyRemainingBudget: 400,
      },
    });
    expect(vegRes.status()).toBe(200);
    const vegBody = await vegRes.json();
    expect(typeof vegBody.reply).toBe('string');
    expect(Array.isArray(vegBody.itemIds)).toBe(true);
    expect(vegBody.itemIds.length).toBeGreaterThan(0);
    for (const id of vegBody.itemIds) {
      expect(validIds.has(id)).toBe(true);
    }

    const planRes = await request.post('/api/ai/chat', {
      data: {
        message: 'Plan my meals for the next seven days',
        campusId: 'iit-madras',
        dietaryPreference: 'ALL',
        weeklyRemainingBudget: 700,
      },
    });
    expect(planRes.status()).toBe(200);
    const planBody = await planRes.json();
    expect(Array.isArray(planBody.mealPlan)).toBe(true);
    expect(planBody.mealPlan.length).toBe(7);

    // Basic greeting responds naturally as Swiggy Student AI
    const greetRes = await request.post('/api/ai/chat', {
      data: {
        message: 'hi',
        campusId: 'iit-madras',
      },
    });
    expect(greetRes.status()).toBe(200);
    const greetBody = await greetRes.json();
    expect(greetBody.reply).toContain('Hi! I am Swiggy Student AI. How can I help you today?');
    expect(greetBody.itemIds).toEqual([]);

    // Exact dish price lookup returns only that dish and its price
    const dosaRes = await request.post('/api/ai/chat', {
      data: {
        message: 'what is the price of masala dosa?',
        campusId: 'iit-madras',
      },
    });
    expect(dosaRes.status()).toBe(200);
    const dosaBody = await dosaRes.json();
    expect(dosaBody.reply).toContain('Masala Dosa');
    expect(dosaBody.reply).toContain('₹60');
    expect(dosaBody.itemIds).toEqual(['item-7']);

    // Restaurant availability query (with common spelling typos) lists available campus restaurants
    const restRes = await request.post('/api/ai/chat', {
      data: {
        message: 'what are the retaurents avaliable?',
        campusId: 'iit-madras',
      },
    });
    expect(restRes.status()).toBe(200);
    const restBody = await restRes.json();
    expect(restBody.reply).toContain('Nizam Campus Biryani House');
    expect(restBody.reply).toContain('Udupi Hostel Tiffin Express');

    // Off-topic question must respond with Swiggy Student domain prompt and empty itemIds
    const offTopicRes = await request.post('/api/ai/chat', {
      data: {
        message: 'What is the capital of France and explain quantum physics',
        campusId: 'iit-madras',
      },
    });
    expect(offTopicRes.status()).toBe(200);
    const offTopicBody = await offTopicRes.json();
    expect(offTopicBody.reply).toBe('Ask questions related to swiggy student');
    expect(offTopicBody.itemIds).toEqual([]);
  });

  test('Swiggy MCP endpoints disclose honest status without faking data', async ({ request }) => {
    const statusRes = await request.get('/api/mcp/status');
    expect(statusRes.status()).toBe(200);
    const statusBody = await statusRes.json();
    expect(statusBody.food.endpoint).toContain('mcp.swiggy.com/food');
    expect(statusBody.dineout.endpoint).toContain('mcp.swiggy.com/dineout');

    const badVertical = await request.post('/api/mcp/call', {
      data: { vertical: 'instamart', action: 'list' },
    });
    expect(badVertical.status()).toBe(400);

    if (!statusBody.food.configured) {
      const unauthCall = await request.post('/api/mcp/call', {
        data: { vertical: 'food', action: 'list' },
      });
      expect(unauthCall.status()).toBe(503);
      const body = await unauthCall.json();
      expect(body.ok).toBe(false);
      expect(body.configured).toBe(false);
    }
  });
});
