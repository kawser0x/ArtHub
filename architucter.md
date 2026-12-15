# ArtHub architecture

Start here to find the file responsible for a feature. Phase 1 uses one repository with frontend/ (Next.js TSX) and backend/ (Express TypeScript). The detailed guides also describe later milestones. The table below documents the preserved prototype in prototype/.

| Guide | What it covers |
|---|---|
| [Frontend architecture](frontend-architecture.md) | Next.js routes, layouts, HeroUI components, state, forms, API calls and browser tests |
| [Backend architecture](backend-architecture.md) | Express request handling, Better Auth, Prisma, MongoDB, payments, jobs and integration tests |
| [Delivery plan](PROJECT_PLAN.md) | Build order, acceptance tests and unresolved product decisions |
| [Theme](theme.md) | Colors, typography, responsive layout and interaction states |
| [Project brief](ArtHub.pdf) | Product requirements and submission checklist |

## Current packages

See [frontend setup](frontend/README.md) for the themed gallery and [backend setup](backend/README.md) for demo mode and persistent storage. The [smoke test](scripts/smoke.mjs) checks both production builds together.

## Archived prototype

| File | How it works |
|---|---|
| [server.ts](prototype/server.ts) | Reads environment variables, opens the PostgreSQL pool, runs the schema, prepares SMTP and starts the HTTP listener. |
| [app.ts](prototype/app.ts) | Builds Express from an injected query function, mail sender and JWT secret. Contains validation, verification codes, login, role checks, artworks, favorites and error handling. |
| [schema.sql](prototype/schema.sql) | Defines users, artworks and favorites. Read it before designing the Prisma migration. |
| [app.test.ts](prototype/app.test.ts) | Starts an isolated API with PGlite and captured mail. Exercises activation, code expiration, reuse and artwork permissions. |
| [package.json](prototype/package.json), [package-lock.json](prototype/package-lock.json), [tsconfig.json](prototype/tsconfig.json) | Define scripts, dependency versions and TypeScript compilation. Edit source files and rebuild. The dist directory is generated. |
| [.env.example](prototype/.env.example), [README.md](prototype/README.md) | Describe prototype configuration and local commands. Keep real credentials out of Git. |

For example, the prototype handles `GET /artworks` directly in `app.ts`. In the planned application, the browser requests `/api/artworks` and the backend artworks module handles the query. The prototype uses emailed codes and one-hour JWTs. The planned system uses Better Auth verification links and seven-day sessions. Do not mix these authentication flows.

## Workspace and planned extensions

```text
ArtHub/
├── ArtHub.pdf
├── PROJECT_PLAN.md
├── theme.md
├── architucter.md
├── frontend-architecture.md
├── backend-architecture.md
├── frontend/                 Next.js client
│   ├── src/
│   ├── public/
│   ├── tests/
│   └── package.json
└── backend/                  Express API
    ├── src/
    ├── prisma/
    ├── docs/
    ├── tests/
    └── package.json
```

Each application owns its dependencies, lockfile, environment template, README and release checks. Both packages share the root Git history and CI workflow. Neither application imports source files from the other. The backend publishes the HTTP contract in `backend/docs/openapi.yaml`. The frontend uses that contract to build requests and fixtures.

## How a request travels

```mermaid
flowchart LR
  B[Browser] -->|Pages| N[Next.js]
  B -->|/api requests| P[Same-origin proxy]
  P --> E[Express]
  N -->|Server rendering| E
  E --> A[Better Auth]
  A -->|Prisma| DB[(PostgreSQL)]
  A --> M[SMTP]
  E -->|Prisma| DB
  E -->|Comments| C[(MongoDB)]
  E --> I[imgBB]
  E -->|Checkout| S[Stripe]
  S -->|Signed webhook| E
```

Use a single public origin for pages and browser API requests. For example, run Next.js on port 3000 and Express on 4000 locally. Forward `/api/*` to Express with the prefix intact. The current standalone prototype defaults to 3000. Set separate ports when introducing the client.

## Feature ownership

Paths in the middle columns are relative to each application's `src/` directory.

| Task | Frontend entry | Backend entry | Source of truth |
|---|---|---|---|
| Sign up or verify email | features/auth/ | auth/ | Better Auth records in PostgreSQL |
| Browse or publish | features/artworks/ | modules/artworks/ | PostgreSQL metadata, imgBB images |
| Edit profile | features/profile/ | modules/users/ | PostgreSQL |
| Purchase an artwork | features/checkout/ | modules/checkout/ and modules/payments/ | Stripe payment status and PostgreSQL purchase records |
| Change plan | features/subscriptions/ | modules/subscriptions/ | Stripe billing events and PostgreSQL entitlements |
| Add a comment | features/comments/ | modules/comments/ | MongoDB content and PostgreSQL purchase eligibility |
| Review sales | features/dashboard/ | modules/reports/ | PostgreSQL transactions |
| Save a favorite | features/favorites/ | modules/favorites/ | PostgreSQL, optional in the new client |

## Next catalog milestone

1. Implement the public artwork list in Express and describe the response in OpenAPI.
2. Seed 13 artworks across several artists. Verify that the first page returns 12 items and the second returns one.
3. Connect the Next.js browse page. Change the category, reload and confirm the URL restores the same results.
4. Test an empty category and a failed API request separately. An empty gallery and a service error need different messages.
5. Run both projects' checks and record the result in the delivery plan before migrating another feature.

Keep the prototype available until its tests have equivalents, existing data has been reconciled and the new applications pass the release checks. Decide the purchase quota window and whether originals can sell repeatedly before finalizing payment constraints.
