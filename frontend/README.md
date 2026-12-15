# ArtHub frontend

Run `npm ci` then `npm run dev` in this directory with the [API](../backend/README.md) running. Visit http://localhost:3000. To change the backend origin, copy .env.example to .env.local and change API_ORIGIN before building. Keep secrets on the backend.

The App Router layout imports local variable fonts and global styles. [Home](src/app/page.tsx) renders the public hero. [Gallery](src/components/Gallery.tsx) fetches /api/artworks through the same-origin rewrite, filters the current collection and handles loading, empty and error states. The demo SVGs live under public/art. [Tokens](src/styles/tokens.css) come from the [theme guide](../theme.md).

Use `npm run lint`, `npm test`, `npm run build` and `npm start` for linting, tests, production compilation and serving a production build.
