# GHPL-WEBACE-PORTAL

React implementation of the Good Health TPA portal. The HTML/JS prototype in `prototype/` is the UI specification and must be reproduced faithfully.

## Stack
React 18, Vite 5, TypeScript 5, React Router 6. Styling is the prototype's own `styles.css`, used as global CSS.

## Run
```bash
npm install
npm run dev
```
`npm run build` typechecks and produces `dist/`.

## Configuration
Copy `.env.example` to `.env.local`:
- `VITE_DATA_SOURCE` — `mock` (default, uses `src/data`) or `api`.
- `VITE_API_BASE_URL` — Spring Boot base URL for `api` mode.
- `VITE_MOCK_FAIL_RATE` — 0..1 chance that a mock call fails, to test error and retry states.

## Layout
```
prototype/     original prototype files (reference only, not built)
src/config/    runtime configuration
src/data/      typed mock data, ported 1:1 from prototype/data.js
src/services/  data access: role scoping, claims, mock/API switch
src/auth/      permission checks
src/components shared UI (pending core.js / boot.js)
src/features/  screens (pending)
```
All data is fictional.
