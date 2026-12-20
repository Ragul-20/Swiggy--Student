import { expect, test } from '@playwright/test';

const PUBLIC_ROUTES = [
  { path: '/', heading: 'Student life. Smarter bites. Better prices.' },
  { path: '/login', heading: 'Login' },
  { path: '/signup', heading: 'Sign up' },
  { path: '/register/student', heading: 'Sign up' },
  { path: '/register/partner', heading: 'Partner Sign up' },
  { path: '/reset-password', heading: 'Reset password' },
];

const STUDENT_ROUTES = [
  { path: '/home', heading: 'ready to eat smart?' },
  { path: '/discover', heading: 'Explore Meals Near' },
  { path: '/restaurants', heading: 'Campus Restaurant Partners' },
  { path: '/restaurants/rest-nizam-biryani', heading: 'Nizam Campus Biryani House' },
  { path: '/food/item-1', heading: 'Chicken Biryani' },
  { path: '/cart', heading: 'Your student cart is empty' },
  { path: '/orders', heading: 'Order History' },
  { path: '/ai-assistant', heading: 'Your personal food buddy' },
  { path: '/campus-crave', heading: 'Your campus wants it.' },
  { path: '/student-pass', heading: 'Aarav Sharma' },
  { path: '/community', heading: 'Hostel Food Groups, Events & Polls' },
  { path: '/budget', heading: 'Eat better. Spend smarter.' },
  { path: '/notifications', heading: 'Notifications' },
  { path: '/profile', heading: 'Aarav Sharma' },
  { path: '/settings', heading: 'Account Settings' },
  { path: '/support', heading: 'Support & Disclosures' },
  { path: '/campuses', heading: 'Select Your College Campus' },
  { path: '/onboarding', heading: 'Personalize your campus food experience' },
  { path: '/restaurant/onboarding', heading: 'Register Your Campus Kitchen' },
];

const PARTNER_ROUTES = [
  { path: '/restaurant/dashboard', heading: 'Nizam Campus Biryani House' },
  { path: '/restaurant/menu', heading: 'Nizam Campus Biryani House' },
  { path: '/restaurant/orders', heading: 'Nizam Campus Biryani House' },
  { path: '/restaurant/campus-demand', heading: 'Nizam Campus Biryani House' },
  { path: '/restaurant/create-drop', heading: 'Launch Group Offer' },
  { path: '/restaurant/offers', heading: 'Create Student Offer Coupon' },
];

test.describe('Full Route Crawl, Console & Asset Integrity', () => {
  test('All routes render cleanly by role without page errors, console errors, or broken images', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    await request.post('/api/ecosystem/reset');
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());

    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(`${page.url()}: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(`${page.url()}: ${msg.text()}`);
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('/api/mcp/')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const verifyRoute = async (route: { path: string; heading: string }) => {
      await page.goto(route.path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(route.heading);
      const brokenImages = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('img'))
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.getAttribute('src'));
      });
      expect(brokenImages, `Broken images on ${route.path}`).toEqual([]);
    };

    for (const route of PUBLIC_ROUTES) {
      await verifyRoute(route);
    }

    // Sign in as Student Aarav
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    for (const route of STUDENT_ROUTES) {
      await verifyRoute(route);
    }

    // Sign in as Restaurant Partner
    await page.goto('/login');
    await page.getByRole('button', { name: /Nizam Biryani Partner/ }).click();
    await expect(page).toHaveURL(/\/restaurant\/dashboard/);
    for (const route of PARTNER_ROUTES) {
      await verifyRoute(route);
    }

    // Sign in as Campus Admin
    await page.goto('/login');
    await page.getByRole('button', { name: /Meenakshi Iyer/ }).click();
    await expect(page).toHaveURL(/\/campus-admin/);
    await verifyRoute({ path: '/campus-admin', heading: 'IIT Madras' });

    // Sign in as Platform Admin
    await page.goto('/login');
    await page.getByRole('button', { name: /Platform Operations Admin/ }).click();
    await expect(page).toHaveURL(/\/admin/);
    await verifyRoute({ path: '/admin', heading: 'Swiggy Student Network Operations' });

    expect(pageErrors, 'Uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Console errors').toEqual([]);
    expect(failedRequests, 'Failed HTTP requests').toEqual([]);
  });

  test('HomePage interactive elements: campus switch, price tabs, and auth-gated search/budget', async ({
    page,
  }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // Logged-out visitor sees landing page without exposing private student dashboard budget
    await expect(page.locator('body')).toContainText('Sign In to Track Your Budget');
    await expect(page.locator('body')).not.toContainText("Aarav Sharma's confirmed orders");

    // Switch price tab on public landing page
    await page.getByRole('button', { name: 'Best meals under ₹149' }).click();
    await expect(page.getByText('Chicken Biryani').first()).toBeVisible();

    await page.getByRole('button', { name: 'Affordable under ₹99' }).click();
    await expect(page.getByText('Masala Dosa').first()).toBeVisible();

    // Switch campus from hero selector on wide desktop viewport and verify full hero & navbar remain visible and high-contrast
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Enter your college or campus').selectOption('anna-univ');
    await expect(page.locator('body')).toContainText('Anna University');
    await expect(page.locator('header')).toContainText('Swiggy Student');
    await expect(page.locator('header nav')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Student life. Smarter bites. Better prices.' })).toBeVisible();
    await expect(
      page.getByText('Discover affordable meals, unlock exclusive campus deals and make every food budget count.')
    ).toBeVisible();
    await expect(page.getByAltText('South Indian student breakfast and meal bowl')).toBeVisible();
    await expect(page.getByAltText('Biryani, crispy dosa, and student wraps')).toBeVisible();

    // Verify Swiggy-style navbar, non-overlapping hero images, and 3-column feature cards across breakpoints
    for (const width of [1440, 1366, 1024, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
        const header = document.querySelector('header');
        const logo = Array.from(document.querySelectorAll('header button')).find((b) =>
          b.textContent?.includes('Swiggy Student')
        );
        const nav = document.querySelector('header nav');
        const signInBtn = Array.from(document.querySelectorAll('header button')).find((b) =>
          b.textContent?.trim() === 'Sign In'
        );
        const createBtn = Array.from(document.querySelectorAll('header button')).find((b) =>
          b.textContent?.trim() === 'Create Account'
        );
        const searchForm = document.querySelector('form');
        const leftImg = document.querySelector('img[alt*="South Indian student breakfast"]');
        const rightImg = document.querySelector('img[alt*="Biryani, crispy dosa"]');

        const hRect = header?.getBoundingClientRect();
        const logoRect = logo?.getBoundingClientRect();
        const navRect = nav?.getBoundingClientRect();
        const signInRect = signInBtn?.getBoundingClientRect();
        const createRect = createBtn?.getBoundingClientRect();
        const formRect = searchForm?.getBoundingClientRect();
        const leftImgRect = leftImg?.getBoundingClientRect();
        const rightImgRect = rightImg?.getBoundingClientRect();

        return {
          overflow,
          hasDesktopNav: Boolean(navRect && navRect.width > 0),
          logoLeftOfNav:
            logoRect && navRect && navRect.width > 0 ? logoRect.right < navRect.left : true,
          navLeftOfSignIn:
            navRect && signInRect && navRect.width > 0 && signInRect.width > 0
              ? navRect.right < signInRect.left
              : true,
          signInLeftOfCreate:
            signInRect && createRect && signInRect.width > 0 && createRect.width > 0
              ? signInRect.right < createRect.left
              : true,
          createInsideViewport:
            hRect && createRect && createRect.width > 0 ? createRect.right <= hRect.right - 16 : true,
          imagesClearOfForm:
            formRect &&
            leftImgRect &&
            leftImgRect.width > 0 &&
            rightImgRect &&
            rightImgRect.width > 0
              ? leftImgRect.right <= formRect.left && rightImgRect.left >= formRect.right
              : true,
        };
      });
      expect(layout.overflow, `No horizontal overflow at ${width}px`).toBe(false);
      expect(layout.logoLeftOfNav, `Logo left of nav at ${width}px`).toBe(true);
      expect(layout.navLeftOfSignIn, `Nav left of Sign In at ${width}px`).toBe(true);
      expect(layout.signInLeftOfCreate, `Sign In left of Create Account at ${width}px`).toBe(true);
      expect(layout.createInsideViewport, `Auth buttons inside viewport at ${width}px`).toBe(true);
      expect(layout.imagesClearOfForm, `Hero images clear search bar at ${width}px`).toBe(true);
    }

    // Restore 1440px and check equal-row Feature Cards geometry
    await page.setViewportSize({ width: 1440, height: 900 });
    const cardsBox = await page.evaluate(() => {
      const titles = ['FOOD DISCOVERY', 'CAMPUS CRAVE', 'STUDENT PASS'];
      const rects = titles.map((t) => {
        const heading = Array.from(document.querySelectorAll('h2')).find((h) => h.textContent === t);
        return heading?.closest('[role="button"]')?.getBoundingClientRect() || null;
      });
      return rects;
    });
    expect(cardsBox.every(Boolean)).toBe(true);
    expect(Math.abs(cardsBox[0]!.top - cardsBox[1]!.top)).toBeLessThan(2);
    expect(Math.abs(cardsBox[1]!.top - cardsBox[2]!.top)).toBeLessThan(2);
    expect(Math.abs(cardsBox[0]!.height - cardsBox[2]!.height)).toBeLessThan(2);

    // Incrementally scroll top-to-bottom and confirm all scroll-triggered sections animate cleanly to full visibility
    await page.evaluate(async () => {
      const total = document.body.scrollHeight;
      for (let y = 0; y <= total; y += 500) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 90));
      }
      window.scrollTo(0, 0);
    });
    for (const headingText of [
      "What's on your campus mind?",
      'Trending Campus Food & Affordable Meals',
      'Live Campus Crave Deals & Demand Pools',
      'Budget-smart meal buddy',
      'Turn campus cravings into guaranteed batch orders',
    ]) {
      const heading = page.getByText(headingText).first();
      await heading.scrollIntoViewIfNeeded();
      await expect(heading).toBeVisible();
    }
    await page.evaluate(() => window.scrollTo(0, 0));

    // Select all text & focus search input: verify ::selection never turns hero/navbar/button text orange-on-orange
    await page.getByPlaceholder('Search restaurants, dishes or campus deals').click();
    await page.keyboard.press('Control+a');
    const selectionColors = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      const header = document.querySelector('header');
      const input = document.querySelector('input[type="text"]');
      const cta = Array.from(document.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Explore Food')
      );
      return {
        h1SelColor: h1 ? getComputedStyle(h1, '::selection').color : '',
        h1SelBg: h1 ? getComputedStyle(h1, '::selection').backgroundColor : '',
        headerSelColor: header ? getComputedStyle(header, '::selection').color : '',
        inputSelColor: input ? getComputedStyle(input, '::selection').color : '',
        ctaSelColor: cta ? getComputedStyle(cta, '::selection').color : '',
      };
    });
    expect(selectionColors.h1SelColor).not.toBe('rgb(252, 76, 2)');
    expect(selectionColors.headerSelColor).not.toBe('rgb(252, 76, 2)');
    expect(selectionColors.inputSelColor).not.toBe('rgb(252, 76, 2)');
    expect(selectionColors.ctaSelColor).not.toBe('rgb(252, 76, 2)');

    await page.getByLabel('Enter your college or campus').selectOption('iit-madras');
    await expect(page.locator('body')).toContainText('IIT Madras');

    // Sign in first, then hero search navigates into /discover
    await page.goto('/login');
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/');
    await page.getByPlaceholder('Search restaurants, dishes or campus deals').fill('Dosa');
    await page.getByRole('button', { name: 'Explore Food' }).first().click();
    await expect(page).toHaveURL(/\/discover/);
    await expect(page.getByText('Masala Dosa').first()).toBeVisible();
  });

  test('Mobile viewport navigation drawer and bottom nav work cleanly without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    });
    expect(hasHorizontalOverflow).toBe(false);

    // Log in on mobile via drawer
    await page.getByLabel('Toggle Menu').click();
    await page.getByRole('banner').getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.getByRole('button', { name: 'Aarav Sharma STUDENT' }).click();
    await expect(page).toHaveURL(/\/home/);

    await page.getByLabel('Toggle Menu').click();
    await expect(page.getByRole('button', { name: 'Smart Budget', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Smart Budget', exact: true }).click();
    await expect(page).toHaveURL(/\/budget/);
  });
});
