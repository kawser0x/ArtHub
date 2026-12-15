# ArtHub delivery plan

Scope follows ArtHub.pdf pages 1–9. The latest project direction uses TypeScript and TSX in one GitHub repository, with independent frontend and backend packages. Keep meaningful feature commits throughout development. The brief's 20 client and 12 server commit targets apply across the project.

## 1. Establish the TypeScript baseline

- [x] Preserve the original API in prototype/ and port its tests (86b7d10, f08e2e8). No database dump, local .env or configured database URL was present. No persistent data was migrated. Back up any external database before Phase 2 migration.
- [x] Set up Express on port 4000 and Next.js App Router with TSX, HeroUI and Tailwind on port 3000 (f08e2e8, 469cb4d). Use the same-origin /api rewrite.
- [x] Configure lint, build, tests, sample environment files, local setup and GitHub Actions (d269ae8).

**Acceptance check** — Run both builds, both lint checks, the API integration and price tests, and node scripts/smoke.mjs in a clean clone. The smoke test starts both apps and checks the homepage, proxied database health, catalog and four demo images.

## 2. Set up storage and identity

- [ ] Use Prisma migrations for PostgreSQL. Model Better Auth users, accounts, sessions and verifications alongside roles, artworks, favorites, subscriptions, checkout reservations, purchases, transactions and processed Stripe events. Store money in integer cents. Index artist, buyer and date fields. Preserve purchase history when listings are removed.
- [ ] Use the MongoDB driver for comments. Store artworkId and userId as PostgreSQL UUID strings with body and timestamps. Index artworkId and creation time. Check purchases in PostgreSQL before writes. Hide comments on removed listings and retry cleanup after failures.
- [ ] Configure Better Auth on Express with the Prisma adapter, email/password and Google OAuth. Collect full name, unique email, password confirmation and buyer or artist selection. Provision the first admin privately. Reject public admin selection.
- [ ] Send expiring single-use verification links through SMTP. Require verified email before sign-in, throttle resends and handle expired links. Configure seven-day sessions and the PDF’s JWT requirement through Better Auth. Check active sessions and current roles on protected requests. Implement logout, profile updates and password changes.
- [ ] Reconcile existing accounts before cutover. Preserve IDs where possible, require resets for incompatible hashes and invalidate old tokens. Retire the prototype authentication code after parity tests.

**Pass when** migrations work on empty and test datasets, a test inbox receives a link, and automated tests cover expiry, replay, unverified login, OAuth, logout, role changes and unauthorized access.

## 3. Deliver artwork publishing and discovery

- [ ] Build responsive HeroUI navigation, footer, registration and login. Add the home banner, six featured works, three best-selling artists and category links.
- [ ] Implement artist-owned create, edit and confirmed delete actions. Validate images and upload artwork and avatars through server-side imgBB integration.
- [ ] Build public browse and detail pages. Include artist links, title and artist search, category and price filters, newest and price sorting, 12 results per page and a 2/3/4-column responsive grid.

**Pass when** a guest can find a published artwork and a second artist cannot modify it through either UI or API.

## 4. Implement payments and comments

- [ ] Resolve the purchase-limit reset period before implementing quotas. Pages 5–7 specify monthly billing but leave the counting window unclear. Confirm whether originals can sell more than once. Page 9 lists automatic unpublishing as optional.
- [ ] Configure Stripe Checkout for artwork sales and monthly subscriptions. Enforce Free (3), Pro (9 at $9.99/month) and Premium (unlimited at $19.99/month) on the server. Reject self-purchases, derive prices from PostgreSQL and reserve quota atomically. Release expired reservations.
- [ ] Verify Stripe webhook signatures and deduplicate event IDs. Record paid orders and transactions atomically, update subscription state on renewal or cancellation and reconcile failed or delayed events.
- [ ] Show comments on details. Require a confirmed purchase for posting and ownership for editing or deletion.

**Pass when** Stripe test mode covers success, cancellation, parallel attempts at the limit and duplicate webhooks. Confirm one purchase record per payment and deny nonbuyer comments.

## 5. Complete dashboards and release

- [ ] /dashboard/user shows purchase history, purchased gallery, subscription status and profile controls.
- [ ] /dashboard/artist shows owned works, sales history, buyer details and profile controls.
- [ ] /dashboard/admin supports user roles, artwork moderation, transaction history, totals, sales trends and category charts. Compare totals with seeded transaction records.
- [ ] Add loading skeletons, global spinner, empty states, toasts, error boundaries and custom 404. Test keyboard navigation, contrast, phone, tablet and desktop layouts.
- [ ] Run end-to-end tests for all roles. Deploy the client on Vercel and API on an HTTPS host. Verify production origins, OAuth callbacks, email links, database connectivity, Stripe webhooks, deep links and session persistence after refresh.
- [ ] Document rollback, restore test, live URL, repository links, dependencies and setup. Provide demo access privately. Keep production credentials out of the repository.

**Release gate** requires passing CI, a verified signup-to-purchase walkthrough and matching buyer, artist and admin transaction records.

## Optional after core acceptance

- [ ] Port wishlist and add cart actions, sold badges and automatic unpublishing if applicable, purchase emails and persistent dark mode.
