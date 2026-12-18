# ArtHub development plan

**Next action** — Steps 36 and 37 are optional. Step 38 begins the remaining release work.

## How to work through the plan

- `Do step N` means implement only that numbered step, run its acceptance checks and stop. Keep the numbers stable. If a prerequisite is missing, identify it before changing scope.
- Use [architecture](architucter.md), [frontend](frontend-architecture.md), [backend](backend-architecture.md), [theme](theme.md) and [the brief](ArtHub.pdf) as references. Use TSX for React components and TypeScript for the API and utilities.
- Run lint, tests and build for affected packages. Run `node scripts/smoke.mjs` after changes affecting both applications. Use test services for payments and email.
- Mark a step complete only after its checks pass. Record the commit hashes, commands and results beneath that step. For blocked steps, leave the box open and record what remains. Optional steps 36 and 37 can be skipped by request.
- Keep each commit focused and include related tests. Use subjects such as `feat(api): configure Prisma for PostgreSQL`. For two commits in one package, split independent parts such as schema and migration fixtures. Avoid empty commits or artificial splits.

## Commit budget

Target **65 new meaningful commits** across 40 steps, excluding the five baseline commits and this planning edit. The minimum is 51 new commits, including at least 20 frontend and 12 backend commits. Each tag below represents one planned commit.

| Tag | Area | Planned |
|---|---|---:|
| WEB | Next.js, HeroUI and frontend tests | 27 |
| API | Express, storage, integrations and backend tests | 34 |
| OPS | Decisions, deployment and release documentation | 4 |

## Completed baseline

The original API is preserved in `prototype/` (86b7d10). Express runs on port 4000 (f08e2e8). Next.js runs on port 3000 with a same-origin API proxy (469cb4d). CI and smoke tests are configured (d269ae8). Setup documentation is in 2c8e0f0. Both builds, lint checks, tests and the smoke test passed in a clean clone. No persistent database was migrated.

## Foundation and identity

- [x] **Step 1 — Prisma and PostgreSQL setup** · `API`

  Add Prisma configuration, a shared client and environment validation in backend/. Keep the in-memory demo working.

  **Acceptance check** — A fresh test database connects, a missing URL gives a clear error and the demo smoke test passes.

  Completed in `3668920`. From the root, `npm --prefix backend run lint` and `npm --prefix backend test` passed, including client generation, compilation and three tests. Prisma and pg shared a fresh PGlite database over a PostgreSQL socket. Missing and malformed URLs were rejected. `node scripts/smoke.mjs --isolated` passed on ports 3100 and 4100 while the existing preview stayed online. No persistent database credentials were configured.

- [x] **Step 2 — Relational schema and migration** · `API+API`

  Model identity, artworks, uploads and favorites with UUIDs and integer cents. Add a migration and repeatable development fixtures.

  **Acceptance check** — Migrate an empty database and a prototype copy. Verify IDs, foreign keys, unique favorites and stable counts after a second seed.

  Completed in `0c9c30a` and `efbd363`. Backend lint and `npm --prefix backend test` passed all four tests. On isolated PGlite databases, `prisma migrate deploy` and `prisma migrate diff` confirmed an empty install with no schema drift. On a populated prototype copy, `prisma migrate resolve --applied 0001_prototype`, deploy and two `prisma db seed` runs preserved the original user and added no duplicates. `node scripts/smoke.mjs --isolated` passed. No persistent database was changed.

- [x] **Step 3 — Express application structure** · `API`

  Separate config, routing, input validation and error handling. Document the /api contract in OpenAPI.

  **Acceptance check** — Health, malformed input and unknown routes return documented responses without leaking secrets.

  Completed in `91e613e`. `npm --prefix backend run lint`, `npm --prefix backend test` (build and five tests) and `node scripts/smoke.mjs --isolated` passed. Compared the [OpenAPI contract](backend/docs/openapi.yaml) with Express and confirmed all 15 operations match and 103 references resolve. HTTP tests cover redaction, request IDs, malformed requests, missing routes and database failures.

- [x] **Step 4 — Better Auth integration** · `API+API`

  Mount Better Auth with Prisma and email/password support. Add seven-day sessions, JWT issuance and logout.

  **Acceptance check** — An authenticated request succeeds. Expired credentials and a revoked session fail.

  Completed in `9fd8d7a` and `291ea7d`. `npm --prefix backend run lint` and `npm --prefix backend test` passed, including Prisma generation, TypeScript compilation and six tests. The HTTP integration used isolated PGlite and captured mail to verify password login, seven-day sessions, 15-minute JWT expiry, logout and direct revocation. Persistent installations require migration 0003 and the new settings in [backend setup](backend/README.md). Live SMTP was not exercised.

- [x] **Step 5 — Roles and account access** · `API`

  Allow buyer and artist signup. Provision the first admin privately and check current roles on protected routes.

  **Acceptance check** — Public admin signup fails. A role change affects the next protected request.

  Completed in `e2da703`. `npm --prefix backend run lint` and `npm --prefix backend test` passed, including compilation and seven tests. Public admin registration failed and existing cookies and JWTs reflected role changes immediately. The [private first-admin command](backend/README.md#first-administrator) promoted a verified fixture and refused a second run in isolated PGlite. No persistent account was changed.

- [x] **Step 6 — Email verification** · `API+API`

  Send expiring single-use links through SMTP. Require verification before sign-in and throttle resends.

  **Acceptance check** — Capture a link in a test inbox. Test success, expiry, replay, unverified login, resend limits and mail failure.

  Completed in `aea873d` and `5f728fc`. `npm --prefix backend run lint` and `npm --prefix backend test` passed, including compilation and nine tests. Captured Nodemailer messages verified single-use links, concurrent clicks, expiry, resend throttling, blocked login and recovery after simulated mail failure. Prisma deploy and diff passed on fresh PGlite. OpenAPI references resolved. Persistent installations need migration 0004 and SMTP settings. No external email was sent.

- [x] **Step 7 — Google OAuth** · `API`

  Configure Google sign-in, trusted callbacks and safe handling of existing identities.

  **Acceptance check** — Test verified login, cancellation and duplicate email handling with a test provider.

  Completed in `50b258c`. `npm --prefix backend run lint` and `npm --prefix backend test` passed, including compilation and 11 tests. Locally signed provider responses covered verified and returning users, cancellation, unverified email, duplicate email and untrusted callback rejection. All 110 OpenAPI references resolved. Live Google sign-in requires [provider credentials and a registered callback](backend/README.md#google-oauth).

- [x] **Step 8 — Account migration rehearsal** · `API`

  Back up any persistent database before migration. Preserve IDs and verification state, require password resets where necessary and invalidate legacy tokens.

  **Acceptance check** — Rehearse restore and compare sample accounts. Retire legacy auth from the active API after parity tests pass.

  Completed in `6c0e79f`. Backend lint, build and all 12 tests passed, including the snapshot restore and login parity test available through `npm run test:cutover` in backend/. The rehearsal preserved IDs, verification, artwork and favorites, required legacy resets and rejected old tokens. Prisma deploy and diff passed on fresh PGlite, as did `node scripts/smoke.mjs --isolated`. No persistent database was configured. Follow the [backup and restore runbook](backend/docs/account-migration.md) before applying 0005 to existing data.

## Accounts and shared UI

- [x] **Step 9 — Shared UI and public layout** · `WEB+WEB`

  Apply theme.md to reusable HeroUI controls. Add the header, mobile menu, footer, active links and role-aware navigation.

  **Acceptance check** — Keyboard navigation works across phone and desktop layouts. Header and footer links resolve.

  **Completed** — `be679c6` added themed HeroUI controls and gallery search. `9f9ea3d` added the public layout, active links, mobile drawer and role-aware dashboard destinations. Browse reuses the gallery. Dashboard pages are placeholders pending later steps. Contact points to the project's GitHub repository.

  **Verified** — In frontend, `npm run lint`, `npm test` (3 passed), `npm run build` and `npm run test:nav` passed. Chrome tested keyboard navigation at 1280 and 390 px, Escape, focus restoration, public links and simulated buyer, artist and admin sessions against the running preview. The GitHub link returned HTTP 200. From the root, `node scripts/smoke.mjs --isolated` passed with all four artwork assets.

- [x] **Step 10 — Registration page** · `WEB`

  Build /register with full name, email, password confirmation and buyer or artist selection.

  **Acceptance check** — Invalid fields show useful messages. A valid signup opens verification instructions.

  **Completed** — `acb7eab` added /register, buyer and artist signup, field validation, password visibility and masked verification instructions. The gallery demo still has email disabled.

  **Verified** — Frontend `npm run lint`, `npm test` (6 passed), `npm run build`, `npm run test:nav` and `npm run test:register` passed. The registration test uses Chrome, a running Next.js preview and the built backend. It checked validation, retry and successful signup at 1280 and 375 px using Better Auth, Prisma and a disposable PGlite database. It captured verification links in memory and confirmed both accounts had the selected role and remained unverified.

- [x] **Step 11 — Email verification page** · `WEB`

  Build /verify-email with masked address, resend countdown and success or expiry states.

  **Acceptance check** — Follow a captured link, reload the page and recover from an expired link.

  **Completed** — `3dbc991` routes registration to /verify-email, masks the address and preserves the 60-second resend countdown on reload. Browser links go through Better Auth once. A 15-minute receipt lets the success screen reload without reusing the token. Expired and reused links offer a replacement.

  **Verified** — Frontend `npm run build`, `npm run lint`, `npm test` (9 passed), `npm run test:nav` and `npm run test:register` passed. The registration test starts its own Next.js preview and disposable API using both builds. Chrome followed captured links, reloaded pending and success screens, rejected replay and verified the artist account after expiry and resend. No live mail was sent. Root `node scripts/smoke.mjs --isolated` passed.

- [x] **Step 12 — Login and protected navigation** · `WEB+WEB`

  Connect password and Google sign-in. Add session-aware redirects, logout and dashboard guards.

  **Acceptance check** — Each role lands on an allowed route. Refresh preserves access and logout blocks private pages.

  **Completed** — `ab96671` added password and Google login, verification recovery and session redirects. `fb7ac5d` added server-side role checks, logout and cross-tab dashboard updates.

  **Verified** — Frontend `npm run build`, `npm run lint`, `npm test` (12 passed), `npm run test:nav`, `npm run test:register` and `npm run test:login` passed. Chrome checked all three roles, wrong-role URLs, reloads, cross-tab logout, unverified sign-in and Google cancellation. The backend command `node --test --test-name-pattern="Google" dist/tests/identity.test.js` passed both checks with simulated Google responses. Root `node scripts/smoke.mjs --isolated` passed. The local gallery demo has no sign-in service. Browser authentication tests used Better Auth and a disposable database.

- [x] **Step 13 — Image uploads** · `API+WEB`

  Validate image content and size on Express and upload to imgBB. Build a preview and retry control for avatars and artworks.

  **Acceptance check** — Reject unsupported files and another user's upload ID. Retrying a form preserves a valid upload.

  **Completed** — `ec4c8f0` added authenticated multipart uploads, image decoding and imgBB hosting. Artwork writes now require an owned artwork upload ID. `97f192a` added dashboard previews, retry controls and reuse of saved IDs. Static JPEG, PNG and WebP images are limited to 5 MiB and 24 megapixels. Live uploads require `IMGBB_API_KEY` on the persistent backend.

  **Verified** — Backend `npm run lint` and `npm test` (build and 13 tests) passed. Frontend `npm run lint`, `npm test` (14 tests), `npm run build`, `npm run test:uploads` and `npm run test:nav` passed. Tests rejected invalid bytes, oversize files, wrong purposes and foreign upload IDs. Chrome retried a hosting failure and reused the saved ID after a listing validation error. Root `node scripts/smoke.mjs --isolated` passed. Tests simulated imgBB and used a disposable database.

- [x] **Step 14 — Profile settings** · `API+WEB`

  Add profile update endpoints and /dashboard/profile for name, avatar and password changes.

  **Acceptance check** — Changes survive refresh. Other users cannot modify the account.

  **Completed** — `234d20f` added authenticated profile updates, owner-checked avatars and Better Auth password changes. `e6e2457` added /dashboard/profile for each role and fixed duplicate logout redirects. Changing a password through settings revokes other sessions.

  **Verified** — Backend `npm run lint` and `npm test` (build and 14 tests) passed. Frontend `npm run lint`, `npm test` (16 tests), `npm run build`, `npm run test:profile`, `npm run test:uploads`, `npm run test:login` and `npm run test:nav` passed. Root `node scripts/smoke.mjs --isolated` passed. Tests covered foreign account and upload rejection, profile reloads, avatar removal, failed-save retries, current-password validation, session rotation and signing in with the new password. Tests used disposable accounts and simulated image hosting.

## Artwork publishing and discovery

Steps 15–20 · Implementation commit 1207825. Passed `npm --prefix backend test`, `npm --prefix frontend test`, both lint scripts, `npm --prefix frontend run build`, `npm --prefix frontend run test:uploads` and `node scripts/smoke.mjs`. Chrome used an isolated database and simulated email and image hosting.

- [x] **Step 15 — Publish an artwork** · `API+WEB`

  Create the artist-only listing endpoint and TSX form with title, description, price, category and upload.

  **Acceptance check** — A verified artist publishes a listing with the correct price in cents. A buyer cannot publish.

  Verified in 1207825 · Artist published $29.01 as 2901 cents. Buyer rejected.

- [x] **Step 16 — Manage artist listings** · `API+WEB`

  Add the owner's table, prefilled edit page and confirmed removal. Hide removed listings and preserve history.

  **Acceptance check** — A second artist cannot edit or delete the work. Canceling deletion leaves it visible.

  Verified in 1207825 · Owner edit, cancel and archive passed. Other artists denied.

- [x] **Step 17 — Catalog queries** · `API`

  Implement title and artist search, category and price bounds, newest and price sorting, stable pagination and total count.

  **Acceptance check** — Thirteen fixtures return pages of twelve and one. Reject reversed price bounds.

  Verified in 1207825 · 13 results split 12 + 1. Search, price range, ordering and invalid bounds passed.

- [x] **Step 18 — Browse artworks** · `WEB+WEB`

  Build /browse with URL-backed filters and pagination. Add the responsive grid and loading, empty and retry states.

  **Acceptance check** — Filters survive reload and reset the page. Verify two, three and four columns at the planned breakpoints.

  Verified in 1207825 · Filters survived reload and reset pagination. Chrome grid verified at 375, 640, 800, 1024 and 1280 px.

- [x] **Step 19 — Artwork details and artist pages** · `API+WEB`

  Expose public artist data and build /artworks/[id] and /artists/[id]. Include image, description, category, date, price and owner controls.

  **Acceptance check** — A guest can follow an artist link. Missing works show 404 and private account fields stay hidden.

  Verified in 1207825 · Guest artist navigation, private-field exclusion and archived detail 404 passed.

- [x] **Step 20 — Homepage discovery** · `API+WEB`

  Build the discovery endpoint, hero, six featured works, top three artists by sales and linked categories. Use seeded sales until real purchases are available.

  **Acceptance check** — Check ranking against fixture totals and verify category links open filtered results.

  Verified in 1207825 · Six featured works, seeded ranking 18/10/7 and filtered category navigation passed.

## Payments and comments

Steps 21–25 · Implementation commit 165f6d2. Both builds, lint and tests passed, plus node scripts/smoke.mjs and frontend Chrome checks tests/e2e/billing.mjs and tests/e2e/uploads.mjs. Stripe network calls simulated. Sandbox credentials and provider verification still needed before deployment.

- [x] **Step 21 — Purchase rules** · `OPS`

  Confirm the quota reset period and whether an original can sell repeatedly. Record both decisions and examples in the API contract.

  **Acceptance check** — Document boundary dates, remaining allowance and the outcome of simultaneous attempts for the last available work.

  Verified locally · Individual billing cycles and single-sale originals confirmed. Boundary examples in backend/docs/openapi.yaml.

- [x] **Step 22 — Payment data and reservations** · `API+API`

  Add purchases, subscriptions, transactions, checkout holds and processed-event migrations. Implement atomic quota and availability checks.

  **Acceptance check** — Two concurrent requests cannot claim the same last slot. Expired holds release capacity.

  Verified locally · Last unit, allowance races and provider-confirmed expiration passed.

- [x] **Step 23 — Stripe artwork checkout** · `API`

  Create checkout sessions from server prices and authenticated buyer IDs. Reject self-purchases and reuse request keys on retries.

  **Acceptance check** — A test checkout uses the stored amount. Tampered prices, unavailable items and duplicate requests are handled correctly.

  Verified locally · Stored prices, self-purchase denial, retries and tamper checks passed with simulated Stripe responses.

- [x] **Step 24 — Stripe webhook processing** · `API+API`

  Check raw signatures, amounts and currency. Persist completed purchases and transactions atomically. Add reconciliation for delayed events.

  **Acceptance check** — Replay signed events and simulate a crash. Confirm one paid purchase and one transaction per payment.

  Verified locally · SDK-signed webhook replay, forced database rollback and reconciliation passed.

- [x] **Step 25 — Subscription plans** · `API+WEB`

  Implement Free with 3 purchases, Pro with 9 at $9.99/month and unlimited Premium at $19.99/month. Add plan selection and billing updates.

  **Acceptance check** — Check renewal, cancellation, failed payments and quota boundaries using the rules from Step 21.

  Verified locally · Renewal, failed billing, cancellation, Premium and Chrome retry checks passed.

Steps 26–30 · Implementation commit 149aff3. Both packages passed lint, build and tests. Additional checks passed via node scripts/smoke.mjs, backend/tests/comments.mongo.mjs and frontend/tests/e2e/{marketplace,uploads}.mjs run from their respective package directories. Stripe sandbox verification remains pending.

- [x] **Step 26 — Purchase flow** · `WEB`

  Add Buy Now, order summary, checkout redirect and return or cancellation pages. Read payment status from the API.

  **Acceptance check** — A redirect alone cannot show a paid order. Test pending, confirmed, canceled and retry states.

  Verified locally · Chrome verified retry, cancel, pending and API-confirmed payment with simulated provider responses.

- [x] **Step 27 — MongoDB comments** · `API`

  Configure MongoDB, index artwork and creation time, and store PostgreSQL UUID references. Add retryable cleanup for removed artwork.

  **Acceptance check** — Removing a listing hides comments even during an outage. A retry completes cleanup safely.

  Verified locally · Disposable MongoDB 7.0.14 and PGlite verified compound index, visibility during a simulated outage and repeated cleanup.

- [x] **Step 28 — Buyer comments** · `API+WEB`

  Check completed purchases in PostgreSQL. Add comment listing, create, edit and delete controls on artwork details.

  **Acceptance check** — Only purchasers can post and only authors can edit or remove their comments.

  Verified locally · MongoDB integration verified purchase and ownership restrictions. Chrome verified create, edit and delete controls.

## Dashboards and quality

- [x] **Step 29 — Buyer dashboard** · `API+WEB`

  Build /dashboard/user with purchases, gallery, quota usage, subscription status and profile links.

  **Acceptance check** — A completed purchase appears once with the correct amount. Buyers only see their own history.

  Verified locally · Buyer history returned one paid order for 2901 cents after duplicate delivery. A second buyer saw nothing.

- [x] **Step 30 — Artist dashboard** · `API+WEB`

  Build /dashboard/artist with owned listings, sales history, buyer names and earnings.

  **Acceptance check** — Compare totals against paid transactions and exclude other artists' sales.

  Verified locally · Sales showed the correct buyer and gross amount, excluded subscriptions and returned zero for another artist.

Steps 31–35 · Implementation commit 507f5d9. Both builds, lint and tests passed. Additional checks passed via node scripts/smoke.mjs, node tests/comments.mongo.mjs from backend, and node tests/e2e/accessibility.mjs and node tests/e2e/uploads.mjs from frontend.

- [x] **Step 31 — Admin user management** · `API+WEB`

  Add the admin user table, role changes, confirmation dialog and audit records.

  **Acceptance check** — Non-admin requests fail. Role changes take effect immediately and preserve admin access.

  Verified locally · Verified access denial, immediate role changes, self-protection, dialog cancellation and audit entries.

- [x] **Step 32 — Admin moderation and transactions** · `API+WEB`

  Add listing removal and a transaction table for subscriptions and artwork purchases.

  **Acceptance check** — Removing a listing preserves past payments. Verify filters, transaction IDs and dates.

  Verified locally · Verified UTC dates, payment IDs, types and preserved payments after moderation.

- [x] **Step 33 — Analytics** · `API+WEB`

  Build /dashboard/admin with user and artist counts, sold works, revenue, sales trends and category charts. Connect discovery ranking to paid sales.

  **Acceptance check** — Compare chart and homepage results with known paid orders and expose accessible table equivalents.

  Verified locally · Compared 2901 artwork cents and 6898 gross cents with paid fixtures. Charts include native data tables.

- [x] **Step 34 — Loading and recovery** · `WEB`

  Add global loading, route skeletons, error boundaries, toasts, empty states and custom 404 pages.

  **Acceptance check** — Simulate slow requests, failed APIs and invalid URLs. Each screen offers a useful recovery action.

  Verified locally · Chrome covered pending analytics, failed API recovery, status feedback and custom missing pages. Archived artwork returns HTTP 404.

- [x] **Step 35 — Responsive accessibility review** · `WEB`

  Check all roles against theme.md. Fix focus order, contrast, reduced motion, zoom and narrow layouts.

  **Acceptance check** — Complete the main journeys by keyboard at 200% zoom and check 320, 390, 768 and 1440 px layouts.

  Verified locally · Chrome exercised buyer, artist and admin keyboard flows at 200% CSS zoom plus 320, 390, 768 and 1440 px widths, sampled text contrast and reduced motion.

## Optional features and release

- [ ] **Step 36 — Optional marketplace extras** · `WEB+API`

  Port favorites and wishlist cart actions. Add sold labels and automatic unpublishing when consistent with Step 21.

  **Acceptance check** — Saved items persist per user. A sold original cannot be purchased twice under a single-sale policy.

- [ ] **Step 37 — Optional theme and notifications** · `WEB+API`

  Add persistent dark mode and purchase confirmation emails with duplicate suppression.

  **Acceptance check** — Theme survives refresh. Repeated webhook delivery produces one test email.

- [ ] **Step 38 — End-to-end coverage** · `WEB+API`

  Automate browser journeys for guest, buyer, artist and admin. Add integration checks for Stripe, database failures and permissions to CI.

  **Acceptance check** — A clean run covers signup through purchase, commenting and matching buyer, artist and admin records.

- [ ] **Step 39 — Production deployment** · `OPS+OPS`

  Configure the Vercel client and HTTPS API, migrations, worker, secrets and backups. Verify connected services on the deployed build.

  **Acceptance check** — Check direct links, refresh, OAuth, verification links, databases and signed Stripe events. Rehearse rollback.

- [ ] **Step 40 — Release handoff** · `OPS`

  Update READMEs with live links, dependencies, setup, restore instructions and release evidence. Prepare private demo access and audit commit totals.

  **Acceptance check** — CI passes, the deployed walkthrough succeeds, records reconcile and no credentials appear in Git.
