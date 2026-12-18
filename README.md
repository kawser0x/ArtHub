# ArtHub

An online art marketplace built with Next.js, HeroUI, Tailwind and Express. This repository contains both applications. Use Node.js 24 and npm.

## Local demo

Run these commands from the repository root in two terminals.

**Terminal 1 — API**

```sh
npm --prefix backend ci
npm --prefix backend run dev
```

**Terminal 2 — web**

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open [ArtHub](http://localhost:3000) and [API health](http://localhost:3000/api/health). The gallery loads six demo listings using four sample images through Next.js on port 3000 and Express on port 4000. Demo data lives in memory and resets on restart. Email is disabled in demo mode. See [backend setup](backend/README.md) for PostgreSQL and SMTP.

## Checks

Stop both development servers before the smoke test. With dependencies installed, run the following from the root.

```sh
npm --prefix backend run lint
npm --prefix backend test
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
node scripts/smoke.mjs
```

The backend test command also builds the API. GitHub Actions runs these checks on pushes and pull requests.

## Project map

- [Frontend](frontend/README.md) contains the Next.js App Router UI.
- [Backend](backend/README.md) contains the Express API and test harness.
- [Prototype](prototype/) preserves the original standalone server for migration comparisons.
- [Architecture](architucter.md), [theme](theme.md) and [plan](PROJECT_PLAN.md) describe current and future work.

Demo mode is read-only. For publishing, apply migrations through 0008 and configure persistent mode with SMTP and IMGBB_API_KEY. Sign in as a verified artist at /dashboard/artist, upload an image, enter the listing details in USD and select Publish artwork. The persistent backend uses Better Auth and Prisma. Read the [migration runbook](backend/docs/account-migration.md) before upgrading. See [Stripe configuration](backend/README.md#stripe-and-billing) for subscriptions and checkout. See [comments and reports](backend/README.md#comments-and-reports) for MongoDB setup, purchase history and artist earnings. No production deployment is configured.
