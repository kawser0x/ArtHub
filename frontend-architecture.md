# ArtHub frontend architecture

[Overview](architucter.md) · [Backend guide](backend-architecture.md) · [Theme](theme.md)

The [current frontend](frontend/README.md) implements the first Next.js App Router page. This guide includes future routes and components. Paths are relative to `frontend/`. Use TSX for React components and TypeScript for data access, validation and utilities.

## Repository map

```text
frontend/
├── public/
│   ├── brand/                    Wordmark, logo and social preview
│   └── illustrations/            Empty gallery and error artwork
├── src/
│   ├── app/                      Routes, layouts and route-level states
│   ├── components/               Shared visual components
│   ├── features/                 Business features grouped by user task
│   ├── lib/                      HTTP, authentication and formatting
│   ├── providers/                Client-side context
│   └── styles/                   Global design tokens
├── tests/
│   ├── components/               Interaction tests for reusable UI
│   ├── fixtures/                 Example API responses without personal data
│   └── e2e/                      Browser journeys across pages
├── .env.example                  Variable names and safe examples
├── next.config.mjs               API rewrites and allowed image hosts
├── postcss.config.mjs            Tailwind processing
├── eslint.config.mjs             Code checks
├── package.json                  Development, build and test commands
├── package-lock.json             Reproducible npm installs
└── README.md                     Setup, local URLs and deployment
```

Keep user uploads out of `public/`. The backend returns hosted image URLs. Restrict remote image sources to approved hosts and provide an image failure fallback.

## Routes and layouts

```text
src/app/
├── layout.tsx                    Document, language, fonts, theme and providers
├── globals.css                   Tailwind entry, token imports and base styles
├── loading.tsx                   Global pending state
├── error.tsx                     Recoverable route failure and retry
├── global-error.tsx              Root layout failure
├── not-found.tsx                 Unknown URL or missing artwork
├── (store)/
│   ├── layout.tsx                Public header, content area and footer
│   ├── page.tsx                  Home
│   ├── browse/page.tsx           Search, sort, filters and pagination
│   ├── browse/loading.tsx        Gallery skeleton
│   ├── artworks/[id]/page.tsx    Single artwork and comments
│   ├── artists/[id]/page.tsx     Artist profile and published works
│   ├── about/page.tsx
│   ├── contact/page.tsx
│   └── privacy/page.tsx
├── (auth)/
│   ├── layout.tsx                Centered authentication panel
│   ├── login/page.tsx
│   ├── register/page.tsx
│   └── verify-email/page.tsx     Instructions, resend and callback result
├── checkout/
│   ├── return/page.tsx           Read payment status from the API
│   └── cancel/page.tsx           Restore the artwork or plan selection
└── dashboard/
    ├── layout.tsx                Session check and shared navigation
    ├── page.tsx                  Redirect by account role
    ├── loading.tsx               Table and metrics skeletons
    ├── profile/page.tsx          Shared profile and password settings
    ├── user/
    │   ├── page.tsx              Buyer summary and purchased gallery
    │   ├── purchases/page.tsx
    │   ├── subscription/page.tsx
    │   └── favorites/page.tsx    Optional wishlist
    ├── artist/
    │   ├── page.tsx              Artist summary
    │   ├── artworks/page.tsx     Own listings
    │   ├── artworks/new/page.tsx
    │   ├── artworks/[id]/edit/page.tsx
    │   └── sales/page.tsx
    └── admin/
        ├── page.tsx              Analytics overview
        ├── users/page.tsx
        ├── artworks/page.tsx
        └── transactions/page.tsx
```

Parentheses group routes without adding a URL segment. `app/(store)/artworks/[id]/page.tsx` renders `/artworks/123` when the ID is 123. A folder only becomes a page when it contains a page file. The buyer role maps to `/dashboard/user`. Keep that mapping in one helper.

## Shared component boundaries

| File under src/ | Responsibility |
|---|---|
| providers/AppProviders.tsx | Client boundary for HeroUI, theme selection and toast notifications. Keep page data outside this provider. |
| styles/tokens.css | Copy the approved light and dark variables from theme.md. Use the same names everywhere. |
| components/ui/AppButton.tsx | Map primary, secondary, quiet and destructive actions to HeroUI. Provide loading and disabled behavior. |
| components/ui/FormField.tsx | Connect labels, hints, errors and accessible descriptions to inputs. |
| components/ui/ConfirmDialog.tsx | Reusable confirmation, keyboard focus and cancellation. The caller supplies the action. |
| components/ui/StatusBadge.tsx | Map a status to a readable label, icon and color. |
| components/layout/SiteHeader.tsx | Public links, session menu, mobile drawer and active route. |
| components/layout/SiteFooter.tsx | Footer links, copyright and newsletter placeholder. |
| components/layout/DashboardShell.tsx | Sidebar, mobile navigation and content slot. |
| components/feedback/ | EmptyState.tsx, ErrorNotice.tsx and Skeleton.tsx handle distinct data states. |

If a component knows about price, a purchase or an artist, keep it in its feature. If two unrelated screens share the same visual behavior, extract a shared component. Shared UI receives data through props and never initiates a purchase.

## Feature folders

```text
src/features/
├── home/            HeroBanner.tsx, FeaturedGrid.tsx, TopArtists.tsx, CategoryGrid.tsx
├── auth/            LoginForm.tsx, RegisterForm.tsx, VerifyEmailPanel.tsx, roles.ts
├── artworks/        ArtworkCard.tsx, ArtworkGrid.tsx, ArtworkDetails.tsx
│                    ArtworkForm.tsx, FilterBar.tsx, queries.ts, actions.ts, filters.ts
├── uploads/         ImagePicker.tsx, uploadImage.ts
├── comments/        CommentList.tsx, CommentEditor.tsx, api.ts
├── checkout/        BuyButton.tsx, OrderSummary.tsx, PaymentStatus.tsx, api.ts
├── subscriptions/   PlanCard.tsx, UsageMeter.tsx, api.ts
├── dashboard/       PurchaseTable.tsx, SalesTable.tsx, RevenueChart.tsx, queries.ts
├── admin/           RolePicker.tsx, ModerationTable.tsx, TransactionTable.tsx, api.ts
├── profile/         ProfileForm.tsx, PasswordForm.tsx, api.ts
└── favorites/       SaveButton.tsx, SavedGrid.tsx, api.ts
```

Use `queries.ts` for reads, `actions.ts` for mutations in larger features and `api.ts` for smaller sets of requests. Keep JSX focused on rendering. Reuse ArtworkForm for create and edit, with initial values supplied by the parent. Reuse ArtworkCard across browse, featured and purchased galleries. Pass the correct actions for each context.

## Data flow and state

| File or location | What belongs there |
|---|---|
| lib/http/server.ts | Server-only requests to the private API origin. Forward the current session cookie only to that trusted origin. Disable shared caching for personal data. |
| lib/http/browser.ts | Same-origin requests to `/api`. Handle JSON, multipart uploads, cancellation, validation errors and expired sessions. |
| lib/auth/client.ts | Better Auth browser client for signup, login, Google, verification resend and logout. |
| lib/auth/session.ts | Server-only session lookup and role-aware redirects. Distinguish a missing session from a failed API call. |
| lib/format.ts | Currency from integer cents, dates, accessible display labels. |
| URL query string | Search, category, min/max price, order and page. Reset page to 1 after a filter change. |
| Local React state | Open dialogs, unsaved text, selected image and pending buttons. Discard on cancel. |
| Backend | Identity, ownership, payment status, quota and eligibility to comment. Refresh affected data after a successful write. |

Start with server-rendered pages for initial reads. Add `'use client'` to the smallest component that needs events, browser APIs or state. Keep database libraries, SMTP credentials, Stripe secrets and the imgBB key outside the client repository.

### Example A — browsing

1. `FilterBar.tsx` changes `/browse?q=river&sort=price_asc&page=1`.
2. `browse/page.tsx` passes the query through `filters.ts`. `queries.ts` requests `/api/artworks` with the normalized parameters.
3. `ArtworkGrid.tsx` maps the response items to cards and uses the returned total for navigation. A successful empty result shows Clear filters. A failed request shows Retry.

### Example B — creating an artwork

1. The artist opens `/dashboard/artist/artworks/new`. ArtworkForm validates the title, category, description and price. Convert a decimal price string to integer cents without floating-point rounding.
2. ImagePicker previews the file. `uploadImage.ts` posts multipart data to `/api/uploads`. Keep the returned upload ID while the form is open.
3. `actions.ts` posts the fields and upload ID to `/api/artworks`. The server identifies the artist from the session.
4. On success, refresh the artist list and link to the new detail page. On failure, preserve entered values and show field errors. Reuse the upload ID when retrying a failed form submission.

### Example C — authentication and payment

- After signup, show the email address in masked form. The email link goes through Better Auth before redirecting to the verification result page. Read the session again before showing protected controls.
- BuyButton sends an artwork ID. Redirect to the returned Stripe Checkout URL. On return, request the authenticated order status. Show pending until the backend confirms payment. Stop polling on a final status or timeout and offer refresh.
- Display CommentEditor only when the API reports eligibility. The backend repeats the check for each write.

## Configuration and release checks

Use `.env.local` for the server-only `API_ORIGIN`, for example `http://localhost:4000`. Configure the rewrite so `/api/artworks` reaches the same path on Express. Preserve cookies and redirects. Keep any public configuration free of secrets.

Proposed scripts are `npm run dev`, `npm run lint`, `npm test`, `npm run test:e2e` and `npm run build`. Define them in the frontend package before using them.

- `tests/components/ArtworkCard.test.tsx` checks keyboard navigation and separate save and detail actions.
- `tests/e2e/auth.spec.ts` checks unverified sign-in, resend, successful verification, refresh and logout.
- `tests/e2e/marketplace.spec.ts` covers publishing, browsing, checkout, buyer comments and artist sales.
- `tests/e2e/roles.spec.ts` opens protected URLs directly with the wrong role. Confirm private data never renders.
- Check mobile, tablet and desktop layouts against the [theme guide](theme.md), including empty, loading and error states.
