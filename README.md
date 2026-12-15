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
prototype/        original prototype files (reference only, not built)
src/styles.css    prototype styles.css, unchanged
src/config/       runtime configuration
src/data/         typed mock data, ported 1:1 from prototype/data.js
src/services/     data access: role scoping, claims, lists, profile, admin, mock/API switch
src/auth/         session, role, theme, permission checks (allowed / can)
src/lib/          formatting and small hooks (persisted screen state, async, media)
src/components/   shared UI: icons, badges, fields, data table, modals, toasts, charts
src/app/          login, app shell (sidebar, top bar, mobile nav), routing guard
src/features/     one folder per menu; registry.tsx maps menu ids to screens
```

Routes are `/login`, `/<menu id>` (for example `/claims`, `/admin_perms`) and `/claims/<claim id>`. A menu is reachable only if the signed-in role has `access` to it in the permissions matrix; the matrix can be edited live under Administration > Role permissions.

## Rebuilt parts
`core.js` and `boot.js` were not supplied with the prototype. The parts they would have rendered were rebuilt from the class names in `styles.css` and how `screens1.js`, `screens2.js` and `dash.js` call them:
the app shell (sidebar, top bar, role preview switch, notifications, profile menu, mobile bottom nav), the login page, the icon set, the status badge colours, date and currency formats, the table sort and pager, the modal, confirm, CSV export and toast dialogs, and the error box text.
Replace these with the originals if `core.js` and `boot.js` become available.

All data is fictional.
