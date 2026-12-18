# ArtHub frontend

Run `npm ci` then `npm run dev` in this directory with the [API](../backend/README.md) running. Visit http://localhost:3000. To change the backend origin, copy .env.example to .env.local and change API_ORIGIN before building. Keep secrets on the backend.

The App Router layout imports local variable fonts and global styles. [Home](src/app/(store)/page.tsx) renders the public hero. [Gallery](src/components/Gallery.tsx) renders cards from server-side catalog queries using API_ORIGIN. Browse filters use URL parameters q, category, min and max (USD), sort and page. Run npm run test:uploads after building both packages to check publishing and discovery in Chrome. The demo SVGs live under public/art. [Tokens](src/styles/tokens.css) come from the [theme guide](../theme.md).

Use `npm run lint`, `npm test`, `npm run build` and `npm start` for linting, tests, production compilation and serving a production build.

## Dashboard checks

After building both packages, run node tests/e2e/accessibility.mjs from frontend with Chrome installed. This uses disposable users, checks 320, 390, 768 and 1440 CSS pixel widths, samples rendered text contrast and exercises keyboard flows with 200% document zoom. It simulates slow and failed analytics requests, retries, dialog focus, moderation and missing pages.
