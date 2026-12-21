# ArtHub API

ArtHub.pdf describes a buyer, artist and admin marketplace. Its MERN and PHP/MySQL sections conflict. This implementation uses strict TypeScript, Express and PostgreSQL (pg). Zod validates inputs, Nodemailer sends mail, Better Auth manages sessions and express-rate-limit limits authentication attempts per IP per process.

## Local demo

Run `npm ci` and `npm run dev` here for the in-memory PGlite gallery on 127.0.0.1:4000. This mode disables mail. Use `npm run lint` and `npm test` to check the API.

## Prisma connection check

From backend/, run `npm ci`, copy .env.example to .env and set DATABASE_URL to a PostgreSQL connection string including the database name. Run `npm run db:check` to generate the client, compile and execute a read-only SELECT 1 through Prisma. This command requires no SMTP settings. Do not commit .env.

The persistent API creates one pg pool shared by Prisma and existing SQL handlers. Prisma checks connectivity before startup and on GET /api/health. The build generates the client under src/generated/prisma. The schema and ordered SQL migrations live in prisma/. The tests use an isolated PGlite instance on a loopback socket and leave persistent data untouched.

## Persistent PostgreSQL and SMTP setup

Use Node 24 and create an empty PostgreSQL database named arthub. The database account needs permission to create tables and indexes. Run migrations before starting the API. Startup does not change the schema. The original schema.sql is retained for upgrade tests.

1. Run `npm ci` and `Copy-Item .env.example .env` in PowerShell.
2. Set DATABASE_URL and configure authenticated SMTP with TLS (465 or STARTTLS on 587) and a valid sender. Set BETTER_AUTH_SECRET to the output of `node -p "require('crypto').randomBytes(32).toString('hex')"`.
3. For an empty database run `npm run db:migrate`, then `npm run build` and `npm start`. Default URL is http://localhost:4000. Use HTTPS in production.
4. Run `npm test` independently for an isolated PGlite integration test with simulated mail.

## Upgrading a prototype database

Follow the [account migration runbook](docs/account-migration.md) before upgrading a persistent installation. Migration 0005 removes the legacy password and code columns. Run `npm run test:cutover` to rehearse a backup, restore and migration in memory without touching DATABASE_URL.

## Account recovery

POST `/api/auth/request-password-reset` with `{"email":"artist@example.org"}`. Use the emailed one-time code within 15 minutes by posting `{"email":"artist@example.org","token":"<six-digit code>","newPassword":"<new password>"}` to `/api/auth/reset-password`. Only the latest code works. Five wrong attempts invalidate it. A successful reset revokes existing sessions. Sign in through Better Auth with the replacement password. Pending accounts must still verify their email. Existing Better Auth users keep their credentials. Google-only accounts continue using Google.

## Development fixtures

After migrations, point DATABASE_URL at a development database and run `npm run db:seed`. This creates four sample profiles without login credentials, six uploads, six prints and one favorite. Stable UUIDs prevent duplicate records on repeated runs. Existing records are left unchanged. The command refuses to run when NODE_ENV is production.

## Better Auth in persistent mode

Set BETTER_AUTH_URL to the public origin, such as http://localhost:3000 through the Next.js proxy. Use the BETTER_AUTH_SECRET generated above. Keep it stable because it protects stored signing keys. Run `npm run db:migrate` before starting the server, including on existing Step 2 installations. Demo mode has no Better Auth or SMTP service.

1. POST /api/auth/sign-up/email with name, email, password and an optional role of `buyer` (default) or `artist`. Public signup rejects `admin`. Follow the verification link or submit the six-digit code with your email to POST /api/auth/verify-code. Both expire after 15 minutes and share one redemption. Five wrong attempts disable the code. Use the link or request another email.
2. POST /api/auth/sign-in/email with email and password. Retain the HTTP-only session cookie. The default session lasts seven days without rolling refresh.
3. GET /api/auth/get-session reads the session. GET /api/me accepts the cookie or a bearer JWT. Send the configured Origin for cookie-authenticated writes.
4. GET /api/auth/token with the cookie returns a 15-minute JWT. GET /api/auth/jwks exposes the public keys. ArtHub checks the issuing session on each request.
5. POST /api/auth/sign-out with the cookie and an empty JSON object. Both the cookie and JWT lose access immediately.

Better Auth routes handle their own request bodies and error responses. Legacy codes and one-hour JWTs are no longer accepted.

Apply migration 0013 before starting the API. With SMTP on localhost port 1025, check Mailpit at http://127.0.0.1:8025. It captures messages locally. For external mail, set a real SMTP sender or set both ARTHUB_GMAIL_ADDRESS and ARTHUB_GMAIL_APP_PASSWORD in the private backend/.env file and restart. The Gmail override applies to registration, verification resends, password recovery, billing notifications, artwork publication alerts and contact messages. A 503 during signup may leave an unverified account. Retry verification at /verify-email with the same address.

## Google OAuth

In persistent mode, set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET together in backend/.env and restart the API. Leave both empty to disable Google sign-in. Keep the secret out of the frontend. No schema migration is needed beyond the existing migrations.

Register the exact public callback URL for the Google web client. For BETTER_AUTH_URL=http://localhost:3000 use `http://localhost:3000/api/auth/callback/google`. For production use your HTTPS public origin with the same path. Keep the callback on the same origin as the initial request so the browser can return its state cookie.

POST `/api/auth/sign-in/social` with `{"provider":"google","callbackURL":"/","errorCallbackURL":"/","disableRedirect":true}`. Keep cookies and navigate to the returned URL. Better Auth handles the callback and sets a session cookie. Read `/api/me` after returning.

Only verified Google email addresses can sign in. New users start as buyers. Returning users keep their account and role. An existing email under a different identity returns `account_not_linked`. Use the original sign-in method. Canceling consent returns `access_denied` without creating a session.

## Verification links

Run `npm run db:migrate` to apply migration 0004 before starting the persistent server. Earlier links have no stored digest and need to be reissued. Use the public origin in BETTER_AUTH_URL and configure SMTP in the backend environment.

The signup email contains a single-use link valid for 15 minutes. Only a SHA-256 digest and expiry are stored for this link. Sign-in stays blocked until the email is verified. If the link is missing, expired or already used, POST `/api/auth/send-verification-email` with `{"email":"buyer@example.org"}`. The resend and password reset request routes share the same IP limit.

Allow 60 seconds between sends. A new send invalidates the previous link. A 200 response can also mean a send was suppressed, including for unknown addresses. The resend endpoint allows five requests per 15 minutes per IP as seen by Express. Clients behind a shared proxy may share that limit. A 503 on resend means delivery failed and the user can retry. A signup response alone does not guarantee delivery.

## First administrator

Register and verify a trusted account. From a private terminal in `backend/`, confirm DATABASE_URL points to the intended database, then run `npm run admin:first -- owner@example.org` with that account's address. The command promotes one existing verified user and refuses to run if an administrator already exists. There is no public bootstrap endpoint or default password.

Admins can PATCH `/api/users/{id}/role` with `{"role":"artist"}` to assign buyer, artist or admin access to another verified account. Protected routes read the current role from PostgreSQL on every request. Existing sessions and JWTs immediately reflect the change.

## Marketplace requests

The [OpenAPI contract](docs/openapi.yaml) lists the current routes and response shapes. Send JSON bodies with Content-Type application/json. Requests over 32 KiB receive HTTP 413. Each response includes an X-Request-Id header. For errors, read `error.code`, `error.message` and `error.requestId` from the JSON response. Unknown routes return HTTP 404 with code NOT_FOUND.

Prefix every route listed below with /api. GET /api/health checks connectivity to PostgreSQL.

- GET /me returns the current authenticated profile, including `image` and `hasPassword`.
- PATCH /me accepts `name` (1–120 characters after trimming) and/or `avatarUploadId`. Supply an owned avatar upload UUID to replace the image or null to remove it. Omit the field to keep the current image. The session selects the account.
- POST /auth/change-password accepts `currentPassword`, `newPassword` (8–128 characters) and `revokeOtherSessions`. The settings page sends true and keeps the refreshed session cookie. Google-only accounts manage passwords with Google.
- GET /artworks?q=sun&category=Oil&page=1 returns items, total, page and pageSize (12). Search matches title or artist. Optional artist UUID, minPrice and maxPrice (inclusive USD cents), and sort (newest, price_asc, price_desc) refine results. Omitting page returns an array with X-Total-Count and supports legacy offset. GET /artworks/:id returns one listing. Both are public.
- Verified artists POST /artworks or PUT /artworks/:id with {"title":"Sunrise","description":"","category":"Oil","priceCents":2500,"stock":1,"uploadId":"<owned artwork upload UUID>"}. On creation stock defaults to one. Supply a positive integer price in USD cents. The server takes the artist from the session and the image URL from the artist's upload. POST rejects extra fields and returns 201 with the saved listing and its Location. Owners and admins can DELETE /artworks/:id to archive the listing. GET /me/artworks lists active works for the signed-in artist. GET /artists/:id exposes public artist data. GET /discovery returns the latest six works, up to three artists with visible work ranked by paid sales and category names. Apply all pending migrations before starting this version.
- Buyers GET /favorites and PUT or DELETE /favorites/:id using the artwork ID.

## Image uploads

Set `IMGBB_API_KEY` in backend/.env and restart the persistent API. Keep this key on the server. Without it, uploads return 503 and other features remain available. Images sent to [imgBB](https://api.imgbb.com/) are publicly accessible by URL.

Send one multipart POST to `/api/uploads` with a binary `image` and a `purpose` of `avatar` or `artwork`. Only verified artists can upload artwork. All verified roles can upload an avatar. Each user can make 15 requests per minute. Static JPEG, PNG and WebP files are limited to 5 MiB before and after re-encoding and 24 megapixels. The server removes metadata and returns `{uploadId, purpose, url}`. Keep the ID for retries. Artwork writes require an owned artwork upload ID in place of the old imageUrl field.

## Artwork publication and archive notifications

Apply migrations through 0019 with `npm run db:migrate` before starting the updated backend. Publishing an artwork queues separate messages for the verified artist and the admin inbox configured in `CONTACT_TO`. Both include the listing details and public artwork link. No emails are queued for previous listings, edits or rejected submissions.

An admin archive records the audit entry and queues one notice for the verified artist in the same database operation. The notice includes the title, category, artwork reference and a link to the contact form. Artist removals and rejected archive requests do not trigger it. Pending publication notices are skipped once the listing is archived.

The worker runs every five seconds independently of Stripe. If the admin inbox is unset, admin messages wait until it is configured. SMTP failures retry per recipient with increasing delays up to one hour. The primary key prevents duplicate queue entries. SMTP acceptance and the database update are separate, so a crash between them can cause a repeat delivery.

## Contact form

Set `CONTACT_TO` to a monitored admin inbox in the private backend environment and restart the API. Both messages use the configured Gmail sender, falling back to general SMTP with `MAIL_FROM` when Gmail is unset. The public `POST /api/contact` endpoint sends the full message to the admin first with the visitor's address as Reply-To. The visitor receives a separate confirmation containing the same reference number without the submitted text or name.

The API returns 204 when SMTP accepts both messages. If only the confirmation fails, 200 with `{"confirmationSent":false}` tells the form to show a warning and avoid resubmission. An unset inbox or failed admin delivery returns 503 and skips the confirmation. Messages are not saved in the application database. Each client IP has five attempts per 15 minutes, independent of the authentication limit. When deploying behind a proxy, verify that Express can identify the actual client IP before relying on this limit.

## Stripe and billing

Run `npm run db:migrate` before starting the API. Migration 0012 adds one-time publishing packs. Artists receive five lifetime publications and can buy 10 for $50, 20 for $80 or 30 for $100. Stripe Checkout uses the USD amounts from the server. No extra Stripe price IDs are needed. Free credits are used first and purchased credits accumulate without expiry. An edit costs nothing and archiving never restores a credit. Artworks already above the free limit at migration time do not consume future packs.

The artist dashboard checks the private order on return. Signed checkout events and the reconciliation worker can settle the same order if the browser closes. Only a paid order contributes credits. The admin transaction filter `kind=pack` reports these purchases separately. The artwork refund workflow does not cover publishing packs.

Apply migrations through 0009_admin with npm run db:migrate before starting the persistent server. Review historical editions before enabling purchases. Multi-stock, print-category and seeded-sales listings migrate as prints. Other existing listings become originals. Set isPrint at publication. Editing reserved works and restocking sold originals are blocked.

Configure all four STRIPE_ settings from .env.example in backend/.env. Use Stripe test mode first. Use separate fixed USD monthly prices for Pro (999 cents) and Premium (1999 cents), quantity one. Enable card payments and configure Stripe Customer Portal for payment method changes, end-of-period cancellation and plan switches at renewal. Invoice checks assume full monthly prices without prorations, taxes, coupons or credits. Without keys billing endpoints return 503.

Forward unmodified signed events to POST /api/webhooks/stripe. Subscribe to checkout.session.completed, checkout.session.expired, checkout.session.async_payment_succeeded, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed, refund.created, refund.updated and refund.failed. Match the webhook version to the installed SDK. A one-minute worker checks pending sessions, refunds and overdue subscriptions. Investigate repeated reconciliation warnings before manually releasing inventory.

### Buyer and artist billing notifications

Apply migrations through 0017 with `npm run db:migrate` before restarting the API. With Stripe configured, the worker checks the PostgreSQL queue every five seconds. Set both Gmail variables above for Gmail delivery or leave both blank to use the configured SMTP server.

- The first paid Pro or Premium invoice and paid Pro-to-Premium upgrades trigger upgrade receipts. A paid monthly cycle triggers a renewal receipt. Payment after a failed renewal sends only the recovery message for that invoice.
- Scheduling cancellation sends the end date. Reversing the cancellation suppresses pending reminders. A separate confirmation is sent when Stripe reports the subscription canceled and Free limits apply. Immediate cancellation sends only the final confirmation. Dates are shown in UTC.
- A successful ArtHub artwork refund queues a receipt for the verified buyer with the USD amount, order reference and purchase history link. Pending and failed refunds do not send receipts. No historical refunds are backfilled.
- A paid artwork checkout queues a receipt for the verified buyer and a separate sale notification for the verified artist. Each contains the checkout title, gross amount, order reference and a link to the recipient’s history. Refunds suppress outstanding sale and purchase messages. Publishing packs and past purchases do not trigger these emails.
- A paid publishing pack queues a single receipt for the purchasing artist’s verified email. It includes the number of additional artworks, USD amount, order reference and a link to the publishing balance. Payment settlement grants the credits even if email delivery needs a retry. Past pack orders are not backfilled.
- The queue deduplicates Stripe events by invoice, payment intent or refund ID and message type. It skips stale subscription alerts and retries each delivery independently with increasing delays up to one hour. A worker crash after SMTP acceptance can still cause a duplicate. A sent timestamp records SMTP acceptance, not inbox placement.

### Artwork refunds

Apply migration 0011 before starting the updated server. In Admin → Transactions, check the buyer, title, payment ID and amount, then choose Refund and confirm. Each artwork checkout covers one unit. A successful full refund restores one unit, releases the purchase from its original quota window and excludes it from sales totals. Archived listings stay archived. The transaction and purchase history remain available.

Use ArtHub to initiate refunds. The webhook handler matches ArtHub's request metadata. Refunds initiated independently in Stripe, partial refunds and subscription refunds are outside this workflow. For a pending request, wait for Stripe confirmation or the reconciliation worker. A failed request can be retried from Transactions.

See docs/openapi.yaml for limits and boundary examples. Send a unique Idempotency-Key per action and reuse it on retry. Plan selection lives at /dashboard/subscription. Buy Now opens an order summary. /checkout/return and /checkout/cancel query the private checkout endpoint. Leaving Stripe allows resuming the hold until it expires.

Run npm test in backend for isolated ledger and signature tests. After both builds, run node tests/e2e/billing.mjs from frontend. Tests simulate Stripe responses. Before rollout exercise both plans, portal, payment and webhook forwarding against a Stripe sandbox.

## Comments and reports

Set MONGODB_URI and MONGODB_DB together in backend/.env for the comments collection. The database user needs index creation and read/write permissions. Without MongoDB, comments return 503 and the rest of the marketplace remains available. PostgreSQL is authoritative for listing visibility, purchase eligibility and identity. A trigger queues cleanup on archive. The worker creates the compound index and retries cleanup every 30 seconds.

GET /api/me/purchases and /api/me/sales read paid artwork transactions for the signed-in buyer or artist. Artist totals are gross USD cents before fees. The checkout label and paid amount are retained across listing edits. Image and artist snapshots for orders predating migration 0008 are backfilled from the current listing. Archived works remain in history.

Run node tests/comments.mongo.mjs from backend after building. It uses a disposable loopback MongoDB and may download the database binary. Run node tests/e2e/marketplace.mjs from frontend after both builds for Chrome checks using simulated checkout, purchase and comment responses.

## Remaining PDF scope

The frontend lives in ../frontend. Deployment, receipts, reviews and dashboard analytics remain pending.

## Administration

Run npm run db:migrate through 0009_admin before starting the API. This migration backfills historical order categories from the current listing. New orders capture category at fulfillment. Sign in as a verified admin at /dashboard/admin. The API checks the current role on every protected request. Self role changes are blocked. Changes to verified accounts and administrative listing removals write to admin_audit in the same statement. Listing removal retains purchase history.

Gross revenue combines paid artwork and subscription transactions in USD cents. Sales charts count paid artwork orders by UTC month and category, including archived sales. Homepage rankings use paid copies for artists with at least one public listing. Sample sales do not affect the ranking. All admin lists accept page and q, with 20 rows per page. See docs/openapi.yaml for transaction filters.
