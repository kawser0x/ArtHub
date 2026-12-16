# ArtHub API

ArtHub.pdf describes a buyer, artist and admin marketplace. Its MERN and PHP/MySQL sections conflict. This implementation uses strict TypeScript, Express and PostgreSQL (pg). Zod validates inputs, Nodemailer sends codes, jsonwebtoken signs sessions and express-rate-limit limits authentication attempts per IP per process.

## Local demo

Run `npm ci` and `npm run dev` here for the in-memory PGlite gallery on 127.0.0.1:4000. This mode disables mail. Use `npm run lint` and `npm test` to check the API.

## Prisma connection check

From backend/, run `npm ci`, copy .env.example to .env and set DATABASE_URL to a PostgreSQL connection string including the database name. Run `npm run db:check` to generate the client, compile and execute a read-only SELECT 1 through Prisma. This command requires no SMTP settings. Do not commit .env.

The persistent API creates one pg pool shared by Prisma and existing SQL handlers. Prisma checks connectivity before startup and on GET /api/health. The build generates the client under src/generated/prisma. The schema and ordered SQL migrations live in prisma/. The tests use an isolated PGlite instance on a loopback socket and leave persistent data untouched.

## Persistent PostgreSQL and SMTP setup

Use Node 24 and create an empty PostgreSQL database named arthub. The database account needs permission to create tables and indexes. Run migrations before starting the API. Startup does not change the schema. The original schema.sql is retained for upgrade tests.

1. Run `npm ci` and `Copy-Item .env.example .env` in PowerShell.
2. Set DATABASE_URL and configure authenticated SMTP with TLS (465 or STARTTLS on 587) and a valid sender. Set JWT_SECRET to the output of `node -p "require('crypto').randomBytes(32).toString('hex')"`.
3. For an empty database run `npm run db:migrate`, then `npm run build` and `npm start`. Default URL is http://localhost:4000. Use HTTPS in production.
4. Run `npm test` independently for an isolated PGlite integration test with simulated mail.

## Upgrading a prototype database

Back up the database and test restoration first. Only for a pre-Prisma database matching schema.sql, run `npx prisma migrate resolve --applied 0001_prototype` to record the existing tables. Then run `npm run db:migrate`. New databases need both migrations. The upgrade retains the legacy password hashes, IDs and verification timestamps. Existing image URLs remain valid without an upload record.

## Development fixtures

After migrations, point DATABASE_URL at a development database and run `npm run db:seed`. This creates two sample profiles without login credentials, four uploads, four prints and one favorite. Stable UUIDs prevent duplicate records on repeated runs. Existing records are left unchanged. The command refuses to run when NODE_ENV is production.

## Better Auth in persistent mode

Set BETTER_AUTH_URL to the public origin, such as http://localhost:3000 through the Next.js proxy. Generate BETTER_AUTH_SECRET separately from JWT_SECRET using the random command above. Keep it stable because it protects stored signing keys. Run `npm run db:migrate` before starting the server, including on existing Step 2 installations. Demo mode has no Better Auth or SMTP service.

1. POST /api/auth/sign-up/email with name, email, password and an optional role of `buyer` (default) or `artist`. Public signup rejects `admin`. Follow the verification link sent to the registered address.
2. POST /api/auth/sign-in/email with email and password. Retain the HTTP-only session cookie. The default session lasts seven days without rolling refresh.
3. GET /api/auth/get-session reads the session. GET /api/me accepts the cookie or a bearer JWT. Send the configured Origin for cookie-authenticated writes.
4. GET /api/auth/token with the cookie returns a 15-minute JWT. GET /api/auth/jwks exposes the public keys. ArtHub checks the issuing session on each request.
5. POST /api/auth/sign-out with the cookie and an empty JSON object. Both the cookie and JWT lose access immediately.

Better Auth routes handle their own request bodies and error responses. The older registration codes and one-hour tokens below remain separate until account migration. Better Auth logout applies only to its own sessions.

## Google OAuth

In persistent mode, set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET together in backend/.env and restart the API. Leave both empty to disable Google sign-in. Keep the secret out of the frontend. No schema migration is needed beyond the existing migrations.

Register the exact public callback URL for the Google web client. For BETTER_AUTH_URL=http://localhost:3000 use `http://localhost:3000/api/auth/callback/google`. For production use your HTTPS public origin with the same path. Keep the callback on the same origin as the initial request so the browser can return its state cookie.

POST `/api/auth/sign-in/social` with `{"provider":"google","callbackURL":"/","errorCallbackURL":"/","disableRedirect":true}`. Keep cookies and navigate to the returned URL. Better Auth handles the callback and sets a session cookie. Read `/api/me` after returning.

Only verified Google email addresses can sign in. New users start as buyers. Returning users keep their account and role. An existing email under a different identity returns `account_not_linked`. Use the original sign-in method. Canceling consent returns `access_denied` without creating a session.

## Verification links

Run `npm run db:migrate` to apply migration 0004 before starting the persistent server. Earlier links have no stored digest and need to be reissued. Use the public origin in BETTER_AUTH_URL and configure SMTP in the backend environment.

The signup email contains a single-use link valid for 15 minutes. Only a SHA-256 digest and expiry are stored for this link. Sign-in stays blocked until the email is verified. If the link is missing, expired or already used, POST `/api/auth/send-verification-email` with `{"email":"buyer@example.org"}`. The legacy `/auth/resend` endpoint handles codes separately.

Allow 60 seconds between sends. A new send invalidates the previous link. A 200 response can also mean a send was suppressed, including for unknown addresses. The resend endpoint allows five requests per 15 minutes per IP as seen by Express. Clients behind a shared proxy may share that limit. A 503 on resend means delivery failed and the user can retry. A signup response alone does not guarantee delivery.

## First administrator

Register and verify a trusted account. From a private terminal in `backend/`, confirm DATABASE_URL points to the intended database, then run `npm run admin:first -- owner@example.org` with that account's address. The command promotes one existing verified user and refuses to run if an administrator already exists. There is no public bootstrap endpoint or default password.

Admins can PATCH `/api/users/{id}/role` with `{"role":"artist"}` to assign buyer, artist or admin access to another verified account. Protected routes read the current role from PostgreSQL on every request. Existing sessions and JWTs immediately reflect the change.

## Legacy authentication and marketplace requests

The [OpenAPI contract](docs/openapi.yaml) lists the current routes and response shapes. Send JSON bodies with Content-Type application/json. Requests over 32 KiB receive HTTP 413. Each response includes an X-Request-Id header. For errors, read `error.code`, `error.message` and `error.requestId` from the JSON response. Unknown routes return HTTP 404 with code NOT_FOUND.

Prefix every route listed below with /api. GET /api/health checks connectivity to PostgreSQL.

- POST /auth/register or /auth/resend with {"email":"artist@example.org"}. Codes expire after 15 minutes. Wait 60 seconds before resending. A new code replaces the previous one.
- POST /auth/verify with {"code":"paste emailed code","name":"Sam","role":"artist","password":"Example!123"}. Choose buyer or artist. Use at least eight characters including uppercase, lowercase and a symbol. The account password is set during verification.
- POST /auth/login with email and password. Use the returned token as `Authorization: Bearer <token>` for one hour. GET /me returns the current account.
- GET /artworks?q=sun&category=Oil&offset=0 returns up to 40 results. GET /artworks/:id returns one listing. Both are public.
- Artists POST /artworks or PUT /artworks/:id with {"title":"Sunrise","description":"","category":"Oil","priceCents":2500,"stock":1,"imageUrl":"https://example.org/image.jpg"}. Owners and admins can DELETE /artworks/:id.
- Buyers GET /favorites and PUT or DELETE /favorites/:id using the artwork ID.

## Remaining PDF scope

The frontend lives in ../frontend. Deployment is pending. Google OAuth, image hosting, Stripe checkout, orders, receipts, reviews and dashboard analytics remain unimplemented. Listings accept hosted HTTPS image URLs.
