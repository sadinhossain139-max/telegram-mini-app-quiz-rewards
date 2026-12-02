# Telegram Mini App Monorepo

A full-stack Telegram Mini App monorepo featuring:

- **`/backend`**: Node.js, Express, TypeScript, Prisma ORM (SQLite for local development, PostgreSQL-ready schema), Telegram WebApp `initData` HMAC-SHA256 verification middleware, and a 20-question quiz seed script.
- **`/frontend`**: React 19, Vite 6, TypeScript, Tailwind CSS v4, and Telegram WebApp SDK integration.

---

## Project Structure

```text
.
├── package.json                  # npm workspaces root scripts
├── backend/
│   ├── .env.example              # Backend environment template
│   ├── prisma/
│   │   ├── schema.prisma         # User, QuizQuestion, QuizAttempt, AdRewardLog, WithdrawRequest
│   │   └── seed.ts               # 20 General Knowledge, Tech, and Sports quiz questions
│   └── src/
│       ├── app.ts                # Express app setup
│       ├── index.ts              # Server entrypoint
│       ├── config/env.ts         # Typed env configuration
│       ├── lib/prisma.ts         # PrismaClient singleton
│       ├── middleware/
│       │   └── telegramAuth.ts   # HMAC-SHA256 initData verification + DEV_MOCK_USER toggle
│       ├── routes/
│       │   ├── auth.ts           # POST /api/auth/telegram
│       │   └── user.ts           # GET  /api/user/profile
│       └── utils/
│           ├── telegramVerify.ts      # Pure HMAC-SHA256 verifier
│           └── telegramVerify.test.ts # Unit tests
└── frontend/
    ├── .env.example              # Frontend environment template
    ├── index.html                # Loads Telegram WebApp SDK
    ├── vite.config.ts            # Vite + Tailwind + /api proxy
    └── src/
        ├── App.tsx               # Mini App dashboard & profile view
        ├── lib/api.ts            # Typed API client
        ├── lib/telegram.ts       # Telegram WebApp SDK helper
        └── types/user.ts         # Shared TypeScript interfaces
```

---

## Quick Start (Local Development)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy the example env files:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

In `backend/.env`:
- Set `BOT_TOKEN` to your bot token from `@BotFather` (required for real Telegram `initData` verification).
- Keep `DEV_MOCK_USER=true` while developing in a regular browser outside Telegram.

### 3. Initialize & seed the SQLite database

```bash
npm run db:setup
```

This runs:
1. `prisma generate` — generates the Prisma Client
2. `prisma db push` — creates the local SQLite database (`backend/prisma/dev.db`)
3. `tsx prisma/seed.ts` — seeds 20 quiz questions (7 General Knowledge, 7 Tech, 6 Sports)

### 4. Start backend & frontend

```bash
npm run dev
```

- **Backend API**: `http://localhost:4000`
- **Frontend (Vite)**: `http://localhost:5173` (proxies `/api/*` to `http://localhost:4000`)

---

## API Reference

### Authentication

Protected routes accept Telegram WebApp `initData` via any of:
- `Authorization: tma <initData>` header
- `X-Telegram-Init-Data: <initData>` header
- JSON body `{ "initData": "<initData>" }`

When `DEV_MOCK_USER=true` (and `NODE_ENV !== "production"`) and no `initData` is sent, the middleware injects the configured mock user. You can also override mock fields per request using `X-Mock-Telegram-Id`, `X-Mock-Username`, `X-Mock-First-Name`, and `X-Mock-Start-Param` headers.

### Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check and mock-mode status |
| `POST` | `/api/auth/telegram` | Auto-registers or logs in the Telegram user and applies optional `referralCode` / `start_param` |
| `GET` | `/api/user/profile` | Returns the authenticated user's profile, stats, and `referralCode` |

#### Example `curl` requests (with `DEV_MOCK_USER=true`)

```bash
# 1. Register / login the default mock user
curl -X POST http://localhost:4000/api/auth/telegram \
  -H "Content-Type: application/json"

# 2. Register a second mock user using the first user's referral code
curl -X POST http://localhost:4000/api/auth/telegram \
  -H "Content-Type: application/json" \
  -H "X-Mock-Telegram-Id: 987654321" \
  -H "X-Mock-Username: referred_friend" \
  -H "X-Mock-First-Name: Alex" \
  -d '{"referralCode":"ref_123456789"}'

# 3. Fetch user profile & stats
curl http://localhost:4000/api/user/profile
```

---

## Running Tests & Production Build

```bash
# Run Telegram HMAC-SHA256 verification unit tests
npm test

# Type-check and build both backend and frontend
npm run build
```

---

## Switching to PostgreSQL for Production

The Prisma schema is PostgreSQL-ready (uses standard scalar types, explicit foreign keys, and indexes):

1. Open `backend/prisma/schema.prisma` and change the datasource provider:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. Set `DATABASE_URL` in your production environment to your PostgreSQL connection string:
   ```env
   DATABASE_URL="postgresql://user:password@host:5432/tma_db?schema=public"
   ```
3. Set `NODE_ENV=production`, `DEV_MOCK_USER=false`, and your real `BOT_TOKEN`.
4. Run migrations and seed:
   ```bash
   npm --workspace=backend run db:generate
   npx --workspace=backend prisma migrate deploy
   npm run db:seed
   ```
