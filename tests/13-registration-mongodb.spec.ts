import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:3000';

test.describe('13 - Create Account Registration, Validation & MongoDB Persistence Enforcement', () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${BASE}/api/ecosystem/reset`);
  });

  test('Backend validates required registration fields and rejects invalid inputs with 400', async ({
    request,
  }) => {
    // 1. Short name
    const shortName = await request.post(`${BASE}/api/auth/register`, {
      data: {
        name: 'A',
        email: 'valid.student@iitm.ac.in',
        password: 'password123',
        campusId: 'iit-madras',
      },
    });
    expect(shortName.status()).toBe(400);

    // 2. Invalid email format
    const badEmail = await request.post(`${BASE}/api/auth/register`, {
      data: {
        name: 'Rohan Verma',
        email: 'not-an-email',
        password: 'password123',
        campusId: 'iit-madras',
      },
    });
    expect(badEmail.status()).toBe(400);
    expect((await badEmail.json()).error).toContain('valid email');

    // 3. Short password (< 6 chars)
    const shortPw = await request.post(`${BASE}/api/auth/register`, {
      data: {
        name: 'Rohan Verma',
        email: 'rohan.verma@iitm.ac.in',
        password: '123',
        campusId: 'iit-madras',
      },
    });
    expect(shortPw.status()).toBe(400);
    expect((await shortPw.json()).error).toContain('6 characters');
  });

  test('Create Account enforces MongoDB Atlas persistence (no silent in-memory fallback) and shows clear UI feedback', async ({
    page,
    request,
  }) => {
    const healthRes = await request.get(`${BASE}/api/health`);
    expect(healthRes.status()).toBe(200);
    const health = await healthRes.json();

    const uniqueEmail = `atlas.student.${Date.now()}@smail.iitm.ac.in`;

    // Test UI validation on invalid short name first
    await page.goto('/signup');
    await page.getByPlaceholder('e.g. Rohan Verma').fill('A');
    await page.getByPlaceholder('aarav.sharma@smail.iitm.ac.in').fill(uniqueEmail);
    await page.getByPlaceholder('Min 6 characters').fill('StrongPass123');
    await page.getByRole('button', { name: 'Create Campus Account' }).click();
    await expect(page.getByRole('alert')).toContainText('at least 2 characters');

    // Submit valid Create Account details
    await page.getByPlaceholder('e.g. Rohan Verma').fill('Rohan Verma');
    await page.getByRole('button', { name: 'Create Campus Account' }).click();

    if (health.mongoConnected) {
      // Live MongoDB Atlas connected: succeeds, creates JWT session, redirects, rejects duplicate email (409)
      await expect(page).toHaveURL(/\/onboarding/);
      const dupRes = await request.post(`${BASE}/api/auth/register`, {
        data: {
          name: 'Duplicate User',
          email: uniqueEmail,
          password: 'StrongPass123',
          campusId: 'iit-madras',
          role: 'STUDENT',
        },
      });
      expect(dupRes.status()).toBe(409);
      expect((await dupRes.json()).error).toContain('already exists');
    } else {
      // MongoDB Atlas unreachable (e.g. IP not whitelisted): MUST NOT fall back to in-memory 201!
      await expect(page).toHaveURL(/\/signup/);
      await expect(page.getByRole('alert')).toContainText('Database connection unavailable');

      const apiRes = await request.post(`${BASE}/api/auth/register`, {
        data: {
          name: 'Rohan Verma',
          email: uniqueEmail,
          password: 'StrongPass123',
          campusId: 'iit-madras',
          role: 'STUDENT',
        },
      });
      expect(apiRes.status()).toBe(503);
    }
  });

  test('Selecting Restaurant Partner in Account Type opens the Restaurant Details dropdown panel', async ({
    page,
  }) => {
    await page.goto('/signup');
    // Initially Student is selected, so Restaurant Details dropdown is not visible
    await expect(page.getByRole('button', { name: /Restaurant Details/ })).not.toBeVisible();

    // Select Restaurant Partner in Account Type dropdown -> hides single Campus dropdown & opens Restaurant Details
    await page.getByRole('dialog').locator('select').first().selectOption('RESTAURANT_PARTNER');
    await expect(page.getByText('Campus', { exact: true })).toHaveCount(0);

    const detailsToggle = page.getByRole('button', { name: /Restaurant Details/ });
    await expect(detailsToggle).toBeVisible();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'true');

    await expect(page.getByPlaceholder('e.g. Chettinad Hostel Express')).toBeVisible();
    await expect(page.getByPlaceholder('e.g. Biryani, South Indian, Snacks')).toBeVisible();
    await expect(page.getByPlaceholder('Near Gajendra Gate')).toBeVisible();

    // Multi-campus delivery checkbox dropdown inside Restaurant Details
    const annaCheckbox = page.getByRole('checkbox', { name: /Anna University/i });
    await expect(annaCheckbox).toBeVisible();
    await annaCheckbox.check();
    await expect(annaCheckbox).toBeChecked();
    await expect(page.getByRole('button', { name: /2 campuses selected/i })).toBeVisible();

    // Collapsing and expanding works cleanly
    await detailsToggle.click();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByPlaceholder('e.g. Chettinad Hostel Express')).not.toBeVisible();

    await detailsToggle.click();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByPlaceholder('e.g. Chettinad Hostel Express')).toBeVisible();
  });
});
