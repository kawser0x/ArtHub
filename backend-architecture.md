# ArtHub backend architecture

[Overview](architucter.md) · [Frontend guide](frontend-architecture.md) · [Delivery plan](PROJECT_PLAN.md)

This guide describes the planned TypeScript Express service. Paths are relative to `backend/`. The archived TypeScript prototype still uses its original routes and SQL schema. See [current routes](backend/README.md) for the Phase 1 API. The module split and expanded endpoints below are planned.

## Repository map

```text
backend/
├── src/
│   ├── server.ts                Validate configuration, connect, listen and shut down
│   ├── app.ts                   Build Express with injected dependencies
│   ├── routes.ts                Mount application routers under /api
│   ├── config/
│   │   ├── env.ts               Parse environment variables once with Zod
│   │   └── plans.ts             Tier limits and Stripe price ID mapping
│   ├── db/
│   │   ├── prisma.ts            Shared Prisma client for PostgreSQL
│   │   ├── mongo.ts             Shared MongoDB client and comments collection
│   │   └── indexes.ts           Ensure comment indexes during provisioning
│   ├── auth/
│   │   ├── better-auth.ts       Prisma adapter, Google, email, session and JWT settings
│   │   ├── verification.ts      Build verification mail from the issued link
│   │   └── roles.ts             Allowed signup roles and permission rules
│   ├── middleware/
│   │   ├── request-id.ts        Correlate requests with logs
│   │   ├── session.ts           Resolve session and load current user
│   │   ├── authorize.ts         Require a role on protected endpoints
│   │   ├── validate.ts          Validate path, query and body
│   │   ├── rate-limit.ts        Throttle signup, resend and expensive actions
│   │   └── errors.ts            Convert known exceptions to HTTP errors
│   ├── modules/                 Feature-specific routes and business logic
│   ├── integrations/
│   │   ├── smtp.ts              Nodemailer transport
│   │   ├── imgbb.ts             Send validated images and normalize responses
│   │   └── stripe.ts            Stripe API calls and signature verification
│   ├── jobs/
│   │   ├── worker.ts            Run scheduled tasks independently of HTTP requests
│   │   ├── reservations.ts      Reconcile expired checkout holds
│   │   ├── payments.ts          Retry incomplete payment reconciliation
│   │   └── comments.ts          Retry comment cleanup after listing removal
│   └── shared/
│       ├── errors.ts            Named application errors
│       ├── logger.ts            Structured logs with secret redaction
│       └── pagination.ts        Page bounds and response metadata
├── prisma/
│   ├── schema.prisma            Relational models, relations and indexes
│   ├── migrations/              Ordered, reviewed SQL changes
│   └── seed.ts                  Repeatable development fixtures
├── docs/openapi.yaml            HTTP paths, payloads, responses and errors
├── tests/
│   ├── unit/                    Pure business rules
│   ├── integration/             HTTP and database behavior
│   ├── fixtures/                Sample data, signed test events and mail capture
│   └── contract/                Compare HTTP responses with OpenAPI
├── .env.example
├── package.json
├── package-lock.json
└── README.md
```

Keep process startup in `server.ts`. Tests import `app.ts` to supply isolated databases, captured mail and fake providers. Close the listener, finish active requests and disconnect both database clients during shutdown. Apply reviewed migrations once per release, outside request handling.

## Request handling order

1. Assign a request ID and record method, route pattern, status and duration. Redact cookies, authorization headers, email links and provider secrets.
2. Register `/api/webhooks/stripe` with raw body handling before JSON parsing. Verify the signature against the original bytes. Mount the Better Auth handler under `/api/auth/*` before general body parsing so it can handle its own requests.
3. Apply bounded JSON parsing for normal endpoints. Use a separate size-limited multipart handler for uploads. Reject unexpected content types.
4. Resolve the session for protected endpoints, check allowed origins for browser writes, apply rate limits, validate input and authorize the operation. Apply public endpoint rate limits separately.
5. Pass validated values and the authenticated actor to the service. The service checks ownership and business rules. The repository performs database operations.
6. Return a response containing only approved fields. Finish with a missing-route handler and centralized error middleware.

## How one module works

```text
src/modules/artworks/
├── artworks.routes.ts          HTTP methods, paths and middleware
├── artworks.schema.ts          Input fields, allowed sort keys and page limits
├── artworks.controller.ts      Translate requests and responses
├── artworks.service.ts         Publication, ownership, visibility and deletion rules
├── artworks.repository.ts      Prisma reads, writes and transactions
└── artworks.mapper.ts          Public card, detail and owner response shapes
```

For an edit, `artworks.routes.ts` requires an artist session. The schema rejects attempts to change the artist ID. The controller passes the session user ID, artwork ID and permitted fields to the service. The repository scopes the update by both artwork ID and artist ID. The mapper returns the saved listing. A user cannot edit another artist's listing by changing the URL.

Use the same split for larger modules. A small read-only module can begin with a router, service and repository. Keep Express request objects out of services. Import another module's public service when a rule spans features, so a second controller cannot accidentally implement a different rule.

## Module and route ownership

Paths include the public `/api` prefix. IDs in paths such as `:id` are parameters. The frontend uses the Better Auth client for provider-specific requests.

| Folder under src/ | Proposed endpoints | Access and responsibility |
|---|---|---|
| auth/ | `/api/auth/*` | Signup, verification, login, Google callback, session, password change and sign-out |
| modules/users/ | GET and PATCH `/api/me`, GET `/api/artists/:id` | Own profile and public artist information. Strip private fields from public responses. |
| modules/artworks/ | GET `/api/artworks`, GET `/api/artworks/:id`, GET `/api/artists/:id/artworks` | Public visible listings, details and artist catalog |
| modules/artworks/ | POST `/api/artworks`, PATCH and DELETE `/api/artworks/:id`, GET `/api/me/artworks` | Verified artist creates and manages owned listings. Admin moderation uses a separate route. |
| modules/uploads/ | POST `/api/uploads` | Validate image size, actual format and intended use. Return an owner-bound upload ID and display URL. |
| modules/checkout/ | POST `/api/checkout`, GET `/api/checkout/:id` | Start purchase and return status only to its buyer |
| modules/subscriptions/ | GET `/api/me/subscription`, POST `/api/subscriptions/checkout` | Current allowance and paid plan checkout |
| modules/payments/ | POST `/api/webhooks/stripe` | Authenticate Stripe events, process payments and update subscription state |
| modules/comments/ | GET and POST `/api/artworks/:id/comments`, PATCH and DELETE `/api/comments/:id` | Read visible comments, require purchase to post and ownership to edit or delete |
| modules/favorites/ | GET `/api/favorites`, PUT and DELETE `/api/favorites/:id` | Optional buyer wishlist. Repeated saves produce one entry. |
| modules/reports/ | GET `/api/me/purchases`, GET `/api/me/sales` | Scope purchase and sales history to the session user |
| modules/reports/ | GET `/api/discovery` | Six featured works, three top artists and available categories |
| modules/admin/ | GET `/api/admin/users`, PATCH `/api/admin/users/:id/role`, DELETE `/api/admin/artworks/:id` | Admin-only role assignment and moderation with audit records |
| modules/reports/ | GET `/api/admin/transactions`, GET `/api/admin/analytics` | Admin-only platform totals, charts and transaction list |

### Example catalog contract

`GET /api/artworks?q=river&category=Oil&minCents=1000&maxCents=5000&sort=price_asc&page=1`

```json
{
  "items": [
    {
      "id": "0b2d0071-88d8-40ce-9b32-7d4f78c6b810",
      "title": "River at dusk",
      "artist": { "id": "d38c514e-0848-4bde-bca5-bb28a3cc72e8", "name": "Sam" },
      "category": "Oil",
      "priceCents": 2500,
      "currency": "USD",
      "imageUrl": "https://example.org/river.jpg"
    }
  ],
  "page": 1,
  "pageSize": 12,
  "total": 1
}
```

Search title and artist name. Accept newest, price_asc and price_desc with a stable ID tie-breaker. Apply the same filters to the count and rows. Reject negative prices or reversed ranges. Return an empty items array for a valid search with no matches.

Use 201 for creation, 204 for a completed deletion, 400 for invalid inputs, 401 for missing authentication, 403 for denied access, 404 for missing resources, 409 for conflicting state and 429 for throttling. The application error envelope provides a stable code, actionable message, optional fields and request ID.

```json
{
  "error": {
    "code": "INVALID_PRICE",
    "message": "Enter a price greater than zero.",
    "fields": { "priceCents": "Must be positive." },
    "requestId": "req_example"
  }
}
```

## Where data lives

| Store and model | Relationships and integrity |
|---|---|
| PostgreSQL — User, Session, Account, Verification | Match the configured Better Auth schema. Use unique normalized emails and preserve user IDs across features. Add any tables required by configured plugins. |
| PostgreSQL — Upload, Artwork | Each upload has an owner and intended use. Each artwork belongs to one artist. Store integer price, currency, category, image reference, visibility and timestamps. Index artist and publication date. |
| PostgreSQL — Favorite | Unique pair of buyer and artwork. |
| PostgreSQL — Subscription, CheckoutReservation | Record provider references, effective tier and billing period. Track active purchase holds and expiry by buyer. |
| PostgreSQL — Purchase, Transaction | Capture buyer, artist, title, amount and currency at payment time. Keep historic amounts independent of later listing edits. Make provider payment references unique. |
| PostgreSQL — ProcessedEvent, OutboxJob, AuditLog | Deduplicate provider events, persist cross-database work and record privileged actions. |
| MongoDB — comments | Store _id, artworkId, userId, body, createdAt and updatedAt. Use PostgreSQL UUID strings for both references. Index artworkId, createdAt and _id together for stable paging. |

PostgreSQL owns identity and financial records. MongoDB stores comment content. The comments service checks the artwork and completed purchase in PostgreSQL before inserting a comment. For edits and deletes, match both the comment ID and session user ID. Never accept an author ID supplied by the browser.

When removing an artwork, mark it hidden and create an outbox job in one PostgreSQL transaction. Public reads check visibility immediately. The worker removes associated MongoDB comments and retries failures. A repeated cleanup must be safe. Keep paid order history intact.

## Critical workflows

### Registration and verification

1. Better Auth receives credentials. Allow buyer or artist at signup and reject privileged roles. Create the first admin through a private provisioning step.
2. Better Auth issues a verification link. The mail integration sends it through SMTP using a trusted callback origin. Limit repeated sends and keep tokens out of logs.
3. Require verified email before password sign-in. Handle expired links through resend. Check the Google identity and its verified email before granting access.
4. Configure a seven-day session. Use secure HTTP-only cookies in production. Keep any required JWT issuance in Better Auth. Resolve current permissions server-side so role changes and logout take effect.

### Artwork purchase

1. Receive an artwork ID and an idempotency key. Resolve the buyer from the session. Look up availability and price. Reject self-purchases.
2. Serialize competing quota checks for that buyer. Count confirmed purchases and active holds. Reserve capacity in a short PostgreSQL transaction.
3. Create Stripe Checkout using the reservation ID for retries. Store the provider session reference. Reconcile ambiguous provider failures before releasing a hold.
4. Verify the webhook and validate order identity, payment status, amount and currency. Deduplicate events and record the purchase, transaction and consumed hold atomically. Repeated delivery must never create another purchase.
5. The checkout return page reads the saved status. A redirect alone cannot confirm a purchase. The worker reconciles abandoned sessions and delayed events.

Free allows 3 purchases, Pro allows 9 at $9.99/month and Premium allows unlimited purchases at $19.99/month. Use individual billing cycles. Free uses the account anniversary. Originals sell once per listing and prints sell up to stock. See the [contract](backend/docs/openapi.yaml). Keep these decisions in the quota and availability services.

### Subscription changes

Map the requested tier to a server-configured Stripe price. Store the provider customer and subscription IDs. Apply verified billing updates to the correct user, reconcile out-of-order events against provider state and test renewal, cancellation and failed payments separately from artwork purchases.

## Environment and operations

| Configuration group | Planned backend variables |
|---|---|
| Runtime | PORT, NODE_ENV, PUBLIC_ORIGIN |
| Databases | DATABASE_URL, MONGODB_URI, MONGODB_DB |
| Authentication | BETTER_AUTH_SECRET, BETTER_AUTH_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET |
| Verification mail | SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM |
| Media | IMGBB_API_KEY |
| Payments | STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRO_PRICE_ID, STRIPE_PREMIUM_PRICE_ID |

Use separate development, test and production values. Keep secrets out of public Next.js variables. Configure public callback URLs through the same origin as the browser. Record only placeholders in the environment template.

Proposed commands in the backend package include `npm run dev`, `npm run db:migrate`, `npm run db:seed`, `npm test`, `npm start` and `npm run worker`. Implement the scripts before using them. Keep test fixtures out of production.

## Migration and tests

1. Back up the prototype and inspect existing data. Map `schema.sql` users, artworks and favorites to Prisma. Preserve IDs and verified status. Require resets for incompatible password hashes.
2. Port the behavior in `app.test.ts` to link-based verification and independent HTTP tests. Invalidate old JWTs at cutover.
3. Run integration tests against isolated PostgreSQL and MongoDB instances. Check failed SMTP delivery, expired links, permission changes, upload ownership and concurrent checkout.
4. Replay signed Stripe test events. Verify one transaction per payment, one entitlement change per billing event and matching dashboard totals.
5. Simulate an unavailable MongoDB during artwork removal. Verify the listing disappears immediately and cleanup finishes after recovery.
6. Compare migrated counts and sample records, test rollback and run the frontend journeys before retiring the prototype.
