# Swiggy Student — Monorepo (Frontend + Backend)

**Student Life. Smarter Bites. Better Prices.**

Swiggy Student is organized into independent `frontend/` and `backend/` applications so you can run both locally or deploy `frontend/` to Vercel and `backend/` to Render or Railway.

## Project Structure

```text
swiggy-student/
├── frontend/                 # React + TypeScript + Vite UI (Port 3000)
│   ├── src/
│   │   ├── assets/images/    # Bundled hero, dish, and feature card artwork
│   │   ├── components/       # LayoutShell, DishVisual, ScrollReveal, ErrorBoundary
│   │   ├── context/          # AppContext global state & realtime SSE sync
│   │   ├── data/seedData.ts  # Grounded Indian campus catalog & fallback demo data
│   │   ├── lib/api.ts        # API client using VITE_API_URL + HttpOnly cookies
│   │   ├── pages/            # All 7 modules + 4 role-based dashboards + Auth
│   │   └── types/swiggy.ts
│   ├── vercel.json           # Vercel SPA routing config
│   ├── vite.config.ts
│   └── .env.example
├── backend/                  # Node.js + Express + MongoDB + JWT API (Port 5000)
│   ├── src/
│   │   ├── data/seedData.ts
│   │   ├── types/swiggy.ts
│   │   └── server/           # Auth, DB models, AI (Gemini), Redis rate limit, Resend email, SSE, MCP
│   ├── server.ts             # Express API entrypoint
│   └── .env.example
├── scripts/dev.mjs           # Starts backend (:5000) and frontend (:3000) together
├── tests/                    # Playwright E2E test suite
└── package.json              # Root orchestrator scripts
```

## Local Development Setup

### 1. Environment Variables
Copy the example env files if you do not already have `.env` files configured:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

- **`backend/.env`**: Contains `PORT=5000`, `FRONTEND_URL=http://localhost:3000`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GEMINI_API_KEY`, `REDIS_URL`, and `RESEND_API_KEY` (server-side only).
- **`frontend/.env`**: Contains `VITE_API_URL=http://localhost:5000` (never place backend secrets in `frontend/.env`).

### 2. Install Dependencies

```bash
npm run install:all
```

### 3. Run Locally
Run both servers together from the root folder:

```bash
npm run dev
```

Or run them in two separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — Frontend Vite App (http://localhost:3000)
cd frontend
npm run dev
```

- Frontend URL: http://localhost:3000
- Backend API Health: http://localhost:5000/api/health

### 4. Type Check, Build & Tests

```bash
npm run lint
npm run build
npm run test:e2e
```

---

## MongoDB Atlas Configuration

1. Create or open your **MongoDB Atlas** cluster (`Cluster0`).
2. Under **Security → Database Access**, verify your database user has `readWrite` permissions on the `swiggy_student` database.
3. Under **Security → Network Access**, add your local development IP address (for local MongoDB persistence) and your Render/Railway outbound IPs (or `0.0.0.0/0` restricted with strong credentials if your PaaS uses dynamic IPs).
4. Copy the SRV connection string into `MONGODB_URI` in `backend/.env` (or your hosting environment variables). On first startup, `seedMongoIfEmpty()` seeds the initial campuses, restaurants, menus, coupons, and demo accounts if collections are empty.

---

## GitHub Setup

Before pushing, confirm `.env` files remain excluded by `.gitignore`:

```bash
git status
git check-ignore -v backend/.env frontend/.env
```

Initialize and push to GitHub:

```bash
git init
git add .
git commit -m "Organize Swiggy Student frontend and backend for deployment"
git branch -M main
git remote add origin https://github.com/<your-username>/swiggy-student.git
git push -u origin main
```

---

## Deployment Instructions

### 1. Deploy Backend to Render or Railway
1. Create a new Web Service from your GitHub repository.
2. Set **Root Directory** to `backend`.
3. Set **Build Command**: `npm install && npm run build`
4. Set **Start Command**: `npm start` (runs `node dist/server.js`)
5. Configure environment variables on Render/Railway:
   - `NODE_ENV=production`
   - `PORT=5000` (or leave platform-injected `PORT`)
   - `FRONTEND_URL=https://your-frontend.vercel.app`
   - `ALLOWED_ORIGINS=https://your-frontend.vercel.app`
   - `MONGODB_URI=<your-mongodb-atlas-uri>`
   - `MONGODB_DB_NAME=swiggy_student`
   - `JWT_ACCESS_SECRET=<strong-32+-char-random-secret>`
   - `JWT_REFRESH_SECRET=<strong-32+-char-random-secret>`
   - `GEMINI_API_KEY=<your-gemini-key>`
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
   - `REDIS_URL=<your-upstash-redis-url>` (or `REDIS_REST_URL` + `REDIS_REST_TOKEN`)
   - `RESEND_API_KEY=<your-resend-key>`
   - `RESEND_FROM=Swiggy Student <noreply@yourdomain.com>` (requires verified domain in Resend)
   - `ENABLE_DEMO_SWITCHER=false` (set `true` with `ALLOW_DEMO_ECOSYSTEM_API=true` only for controlled public hackathon demos)
   - `ALLOW_DEMO_ECOSYSTEM_API=false`

### 2. Deploy Frontend to Vercel
1. Create a new Vercel project importing your GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Vercel detects Vite via `frontend/vercel.json` (`buildCommand`: `npm run build`, `outputDirectory`: `dist`, SPA rewrite to `/index.html`).
4. Add environment variables in Vercel:
   - `VITE_API_URL=https://your-backend-service.onrender.com` (no trailing slash)
   - `VITE_ENABLE_DEMO_SWITCHER=false` (match backend setting if enabling controlled hackathon demo)

---

## Post-Deployment Testing Checklist

1. Open `https://your-backend-service.onrender.com/api/health` and verify `ok: true`, `mongoConnected: true`, `geminiConfigured: true`, `redisConfigured: true`, `jwtAccessConfigured` active.
2. Open `https://your-frontend.vercel.app` and verify the landing page, bundled hero/card images, and campus selector render cleanly without console or CORS errors.
3. Register a new student account, sign in, verify cookies persist across page reload, and confirm `/api/admin` rejects student access (`403`).
4. Test AI Buddy chat recommendations, Food Discovery cart/checkout, Campus Crave threshold activation & expiry refund, Student Pass coupon validation, Smart Budget totals, and a delivered-order rating & review.
