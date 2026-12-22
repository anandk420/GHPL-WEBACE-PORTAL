# Backend API integration log

APIs are integrated one at a time. Each entry records the contract followed, the code touched, the tests run and the open questions.

## Configuration
| Variable | Purpose |
|---|---|
| `VITE_DATA_SOURCE=api` | Sign-in uses the login API. Services with a backend implementation call it. Screens not yet integrated keep their prototype data. |
| `VITE_API_BASE_URL` | Backend base URL, e.g. `http://insurerservices.ghpltpa.com:8080/webaceAPI`. Endpoint paths are appended to it. Use HTTPS in production. |

With `VITE_DATA_SOURCE=mock` (the default), the prototype demo sign-in and data work exactly as before.

## Central client (`src/services/http.ts`)
`apiRequest(method, path, { body, auth })` is the single API client. The project used `fetch`, not Axios, so no second client was added.

- It prefixes the base URL and sends JSON.
- For authenticated calls (`auth` defaults to true) it adds `Authorization: <tokenType> <accessToken>` from the session.
- An HTTP 401 on an authenticated call goes to one session-expiry handler. That handler clears the session and policy data, then returns to `/login` with "Your session has expired. Please sign in again."
  - A guard flag stops repeated 401s from triggering repeated logouts or redirect loops.
  - The login call itself is unauthenticated, so a failed login never triggers the expiry path.
- Errors become an `ApiError` with a user-safe message. The token is never put in a message or logged.
- `query` adds query parameters through `URLSearchParams`; `baseUrl` overrides the base URL for one call (used for `/MISService`).
- `accept` overrides the Accept header per call (the Agent Policies API documents `accept: */*`).
- `responseType: 'bytes'` returns `{ bytes, text, contentType }` instead of parsed JSON, reading the body unchanged so binary files are not corrupted (used by the e-card download). Error and 401 handling are the same.
- A body of `{ "status": 401, ... }` on an authenticated call is treated like HTTP 401 even when the HTTP status is 200, so a token rejection reported in the body also ends the session once.

## 1. Login (Agent): `POST {base}/ghpl/login`
**Purpose:** authenticate on the existing sign-in form, create the Agent session, keep the JWT for later APIs, and keep the policy master data.

### Files
| File | Change |
|---|---|
| `src/services/auth.ts` (new) | Contract types (`LoginRequest`, `LoginResponse`, `AgentPolicy`, `AuthSession`), `loginApi`, `prepareLoginPassword` (SHA-1 kept commented out), `resolveLoginRole` (always AGENT, with a TODO for the backend login-type flag), session storage and JWT `exp` helpers. |
| `src/lib/sha1.ts` (new) | `sha1Hash` (Web Crypto). Prepared but **not called**. |
| `src/services/http.ts` | Central `apiRequest`, `ApiError`, `setAuthHooks`, 401 handling. `apiGet` now goes through it. `simulate` and `call` are unchanged. |
| `src/auth/session.tsx` | API-mode session: `signIn`, `account`, `policies`, `usePolicyMaster()`. Auth hooks are registered for the client. Expiry is handled on a 401 or when the token's `exp` passes. Logout clears the token, account, policies and screen state. Mock mode is unchanged. |
| `src/app/Login.tsx` | In API mode, the form calls `loginApi` and shows the backend message on failure. The demo role grid is hidden. The session-expired notice is shown. Duplicate submits are already blocked. |
| `src/app/Shell.tsx` | The "Viewing as" role switcher is hidden in API mode, because the role comes from the backend. |
| `src/features/mis/Mis.tsx` | The agent-code chip is hidden when there is no code: the login response has none. Saved filters use the username as the key. |
| `src/data/types.ts` | `User.id` is optional and holds the username. |
| `.env.example` | Documents the base URL and API mode. |

### Request mapping
- **Body:** `{ "mobileNumber": <form mobile>, "password": <form password as typed> }`, sent with `Content-Type: application/json` and `Accept: application/json`.
- **No credentials:** no Authorization header and no cookies are sent.
- **Password preparation:** done only in `prepareLoginPassword`. To enable SHA-1, uncomment the two marked lines there.

### Response mapping (on `status === "SUCCESS"` with an `accessToken`)
| Response | Stored as |
|---|---|
| username, name, mobileNumber, uwName, permittedPolicy | `session.user` / `account` |
| status, message, tokenType, accessToken, expiresIn | `session.auth` (the token is never shown or logged) |
| `policies[]` | `session.policies`, **unchanged**: every field kept, including undocumented ones and nulls |
| (no flag yet) | role `agent` (AGENT), from `resolveLoginRole` |

- **Header display:** the shell shows `name` (falling back to `username`). The profile menu header shows `uwName`.
- **Storage:** the session is kept in sessionStorage under `gh-auth`, the app's existing session mechanism, so it survives a page refresh and is cleared when the tab closes.
  - It is restored only while the JWT `exp` is in the future.
  - The password and any hash are never stored.
  - The token is readable by page scripts. **Recommendation:** an HttpOnly, Secure cookie set by the backend.
- **Failure:** anything other than SUCCESS with a token, or any HTTP error:
  - The backend `message` is shown when one is present.
  - A 4xx without a message shows "The mobile number or password is incorrect."
  - A 5xx shows a generic server message, and stack traces are never shown.
  - A network or CORS failure shows "We could not reach the server".
  - Any earlier session is cleared at the start of each attempt, and no session is created.

### Policy master data
`usePolicyMaster()` / `useSession().policies` returns the login `policies` array as received. It is **not yet wired into any policy dropdown**. Every current dropdown filters prototype records keyed by prototype policy IDs, so swapping only the dropdown would break those screens. Each screen will switch to it when its own API is integrated (no extra policy call needed).

### Tests run
The backend host could not be reached from the build environment (DNS fails and the host is outside the network allowlist). **The real endpoint has not been called.** All tests below ran in a browser against a local stub that serves the documented responses.

| Scenario | Result |
|---|---|
| Request | POST `/webaceAPI/ghpl/login`, `application/json`, body `{mobileNumber, password}` with the password as typed, no auth header |
| Success | role AGENT, the user and auth fields stored, the policy kept with all 28 fields (undocumented field and nulls included), dashboard opens, name shown, no password stored |
| Page refresh | still signed in |
| Invalid credentials (HTTP 401 + message) | backend message shown, stays on login, no session |
| HTTP 200 with `status: FAILURE` | backend message shown |
| HTTP 500 with a stack trace | generic message, no trace |
| Network failure | "could not reach the server" |
| Double submit | one request sent |
| Authenticated call returning 401 | Bearer header sent, session cleared, redirected to login with the expired notice |
| Authenticated call with no session | not sent to the server; nothing to clear, no redirect loop |
| Token `exp` passes | signed out automatically with the expired notice |
| Logout | token, account and policies cleared |
| Console | no token logged. The only console errors are the browser's own notices for the intentionally failed requests |
| Mock mode | all 8 roles and every menu smoke-tested with no console errors; login checks unchanged |

### Open questions for the backend team
1. **HTTP method and headers:** the curl example uses POST with JSON, as implemented. Please confirm, along with any other required headers.
2. **Failure response:** which status code and body are returned for wrong credentials, a locked account or a disabled account? The code handles both a 200 with `status != SUCCESS` and 4xx with `message`.
3. **`expiresIn` unit:** 3600000 is presumably milliseconds (1 hour). It is stored but not used: expiry uses the JWT `exp` claim and server 401s.
4. **CORS:** the browser calls the API directly, so the backend must allow the portal's origin, the `Content-Type` and `Authorization` headers and preflight `OPTIONS`. Otherwise a same-origin reverse proxy is needed.
5. **HTTPS:** the given URL is HTTP on port 8080. A portal served over HTTPS cannot call it (mixed content), and the password must not travel over HTTP.
6. **Session cookie:** can the backend set the token as an HttpOnly, Secure cookie instead of returning it in the body?
7. **Login-type flag:** the property name and values for AGENT and HR, for `resolveLoginRole`.

### Still on prototype data in API mode
- All screens other than sign-in, the agent's Policy details (sections 2 and 3), E-cards (sections 4 and 5) and Claims (section 6), including the dashboard figures.
- The My profile details. They show the prototype agent until a profile API is provided.

### Two-step login with OTP (supersedes the single-step flow above)
The login API no longer returns a token. Sign-in now has two steps; the session, user, token and policy storage described above are unchanged, and they now come from the **verify OTP** response.

| Step | Request | Responses handled |
|---|---|---|
| 1 | `POST {base}/ghpl/login`, body `{ "password", "mobileNumber" }`, no Authorization header | `OTP_REQUIRED` → OTP step (no session). `FAILURE` → backend message on the login form. Anything else (including a token in this response) → "unexpected response", no session. HTTP/network errors as before. |
| 2 | `POST {base}/ghpl/verifyOtp`, body `{ "mobileNumber", "otp" }` (OTP is a 6-character string, leading zeros kept), no Authorization header | `SUCCESS` with `accessToken` → session created exactly as before (`signIn`) and the dashboard opens. `FAILURE` → backend message; a message containing "expired" disables the OTP step and asks the user to sign in again. `SUCCESS` without a token or any other shape → "unexpected response", no session. HTTP/network errors → safe messages. |

- **Files:** `src/services/auth.ts` (`loginApi` now resolves only for `OTP_REQUIRED`; new `verifyOtpApi`, `VERIFY_OTP_PATH`, `LoginError.otpExpired`), `src/app/OtpVerify.tsx` (new OTP step), `src/app/Login.tsx` (shows the OTP step in the sign-in card), `src/styles.css` (`.otp-*`).
- **Temporary state:** the mobile number, the API message and the countdown deadline live in `Login` component state; the OTP lives in `OtpVerify` state. Nothing is written to browser storage before verification succeeds; a refresh during the OTP step returns to the login form. The password is cleared from state once the OTP is sent. "Back to Login" and logout drop the OTP state; a verify reply that arrives after "Back to Login" is ignored.
- **Countdown:** 120 s from receipt of `OTP_REQUIRED`, shown as MM:SS and recomputed from a fixed deadline each second (no drift). At 00:00 the inputs and Verify are disabled and the user is asked to sign in again. This is a UI indicator only; the backend decides expiry. No resend button (no endpoint supplied).
- **Inputs:** six numeric boxes (`inputmode=numeric`, `autocomplete=one-time-code` on the first), auto-advance, Backspace to the previous box, arrow/Home/End keys, paste or SMS autofill of the whole code, non-digits ignored. Verify is enabled only with all six digits; a second submit is blocked while a request runs.
- **Assumptions (to confirm with the backend):** expiry is detected only from the message text ("OTP expired. Please login again."), because no separate status/code was supplied. The masked number shows the last 4 digits of the number entered on the form. The backend must enforce OTP verification before issuing a token; the frontend check is not a security control.
- **Tests (local stub only; the real endpoints have not been called):** invalid credentials, 500, token-in-login-response, malformed body, dropped connection; OTP screen, mask and message; countdown and UI expiry (fake clock); 5-digit/letters/paste/backspace/arrow handling; invalid OTP, backend-expired OTP, 500, 401, SUCCESS without token, network error; refresh during OTP (no session, `/dashboard` → `/login`); success with leading-zero OTP (session, profile, all policy fields, `Bearer` header on the next API call); Back during a slow verify; double verify submit (1 request); logout; no password/OTP/token in storage or console.

#### Fix: "OTP session expired" while the countdown is still running
- **Cause:** the backend links `/ghpl/verifyOtp` to the earlier `/ghpl/login` with a session cookie. Postman keeps and resends cookies, so the API works there. The browser's default `fetch` (`credentials: 'same-origin'`) neither stores nor sends a cookie for another origin, so verify arrived without the session and the backend answered "OTP session expired. Please login again." Reproduced on a local stand-in that keeps a cookie session.
- **First change (reverted as the default):** sending both requests with `credentials: 'include'` made sign-in fail with "We could not reach the server": the backend's CORS answers `Access-Control-Allow-Origin: *`, and browsers block a credentialed response with `*`.
- **Current fix:**
  - Requests use the browser default again (as before the first change), so `/ghpl/login` works with the current backend.
  - `npm run dev`: an absolute `VITE_API_BASE_URL` is called through the dev server's proxy under its path (`/webaceAPI` → backend). The browser stays on one origin, so the OTP session cookie is kept and CORS does not apply. No backend change and no env change needed. `VITE_DEV_PROXY=off` restores direct calls.
  - Production build: the URL is used exactly as configured. The OTP step needs **one** of:
    - the portal and `/webaceAPI` served from the same origin (reverse proxy; no code or backend change), or
    - backend CORS with `Access-Control-Allow-Credentials: true` and the portal's exact origin (and `SameSite=None; Secure` cookie across sites, HTTPS), then build with `VITE_API_WITH_CREDENTIALS=true`.
- **Tested (stand-in with CORS `*` and a cookie session):** dev default → sign-in completes; dev with proxy off, or production build calling the API directly → login works, verify gets "OTP session expired" (needs one of the options above); credentials flag with CORS `*` → "could not reach the server" (why it is off by default); credentials flag with credentialed CORS → sign-in completes; backend without cookies → works in every mode. OTP checklist and login regression pass.

#### "The OTP could not be verified. Please try again." after a SUCCESS response
- That message is shown only when `/ghpl/verifyOtp` answers with an HTTP **4xx** status and no `message` in the body (for example Spring's default error body `{timestamp, status, error, path}`). A 200 SUCCESS body (re-tested with the supplied response, including the new `module`, `failedAttempts`, `isLocked`, `lockedUntil` fields) signs in correctly.
- Change: when the backend gives no message, the error now names the status, e.g. "The OTP could not be verified (HTTP 403). Please try again." Nothing else changed.

#### Sign-in failing after a SUCCESS verify response (large `policies` list)
- **Cause:** the verify response carries the agent's full `policies` array (about 1.2 KB per policy). The session was saved to `sessionStorage`, whose limit is about 5 MB per site; with a few thousand policies the save threw a quota error. That error was caught by the OTP step and shown as "The OTP could not be verified. Please try again." although the OTP had been accepted. Reproduced locally with about 3,800 policies.
- **Fix:** `saveAuth` no longer throws. If the browser refuses the session, it is kept in memory only, so sign-in completes and every screen and API call works as usual; only a browser refresh asks for sign-in again (instead of restoring the session). Smaller sessions are saved exactly as before. A failure after verification is no longer reported as an OTP error.
- **Suggestion for the backend:** a large agent's `policies` list could be served by a separate endpoint (or paged) instead of inside the login response.

### Login CAPTCHA (temporary, frontend-only)
Not an API integration and **not bot protection**: the code is generated and checked in the browser, so any script in the page can read it. It is a placeholder until the backend provides a CAPTCHA.
- Files: `src/services/captcha.ts` (generation, case-insensitive check, `CaptchaProvider` interface), `src/lib/captchaCanvas.ts` (drawing), `src/components/Captcha.tsx` (`useCaptcha` hook and `CaptchaField`), used by `src/app/Login.tsx`.
- Code: 5 or 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no O/0, I/1), using `crypto.getRandomValues`. Kept only in React memory, never in storage or the DOM.
- Flow: the mobile, password and CAPTCHA fields are checked first. A wrong code shows "Invalid CAPTCHA. Please try again.", clears the field and shows a new image; the login API is not called. A correct code continues with the unchanged login request (`mobileNumber`, `password` only). Each code is used for one attempt: a new one is shown after every attempt.
- Moving it to the backend: implement `CaptchaProvider` with `create()` returning `{ id, kind: 'image', src }` from a server endpoint and `verify()` done by the server, then pass it to `useCaptcha(provider)`. The UI does not change. The login request would then need the challenge id and answer, which needs a backend contract.
- No audio alternative is provided; users who cannot read the image can only request a new one.

## 2. Agent Policies (Policy details): `POST {base}/agentServices/agentPolicies`
Screen: **Policy details** in the agent's sidebar (route `/policies`), when signed in through the login API. In mock mode, and for every other role, the existing Policy details screen is unchanged.

### Files
- `src/services/agentPolicies.ts` (new): `AgentPolicyRecord` type, `getAgentPolicies(agentCode, { force })`, the per-agent cache and `clearAgentPolicyCache()`, `policyFlagStatus`, `recordKeys`, `matchesSearch`.
- `src/features/policies/agentPolicy/AgentPolicyDetails.tsx` (new): page, record selector with local search, loading, empty and error states.
- `src/features/policies/agentPolicy/sections.tsx` (new): the expanded-row details (Policy information, Coverage information, Insured members, Insurer and TPA office) and the status badges. Earlier versions showed one record at a time as cards; see "Layout" below.
- `src/features/policies/Policies.tsx`: renders the new screen for `role === 'agent'` in API mode.
- `src/services/http.ts`: per-call `accept`; body-level 401 handling (see Central client).
- `src/auth/session.tsx`: clears the policy cache on sign-in and sign-out.
- `src/lib/format.ts`: `apiDate` for "YYYY-MM-DD HH:mm:ss" (date only when the time is midnight).
- `src/styles.css`: `pd-*` classes appended for this screen.

### Request mapping
| Request | Source |
|---|---|
| `agentCode` | login response `permittedPolicy` (`useSession().account.permittedPolicy`) |
| `Authorization: Bearer <token>` | login response `tokenType` and `accessToken`, added by the central client |
| `accept: */*`, `Content-Type: application/json` | central client |

If the session has no `permittedPolicy`, no request is sent and the screen says the agent code is not available.

### Response handling
- The response must be an array; anything else is an error ("unexpected format"), never shown as "no policies".
- Records are kept exactly as returned (not mutated); fields not in the sample stay on the object.
- Layout: see "Layout (compact table)" below. Member keys are `insuredPersonId` plus an occurrence number, so duplicate or missing IDs stay distinct.
- Local search (no API call) over `insuredName`, `customerId`, `ghplCardId`, `insuredPolicyNo`, `policyNumber`, `insuredPersonId`.
- `policyNumber` is shown as "Policy name" and `insuredPolicyNo` as "Policy number", per the spec.
- Status: `policyActiveFlag = 1` and `policyExpiredFlag = 0` gives Active; `0` and `1` gives Expired. Any other combination shows "Status not confirmed", with the raw flags in a tooltip.
- In the expanded details, fields with no value are left out (no "-", null or undefined shown); in the members table a column is left out when no member has a value. No name is built from other fields.
- Amounts use Indian grouping (₹15,00,000). Dates use DD-Mon-YYYY.
- Codes are shown as returned, with no mapping: `gender`, `relationCode`, `tpaState` ("34"), `planOpted`, `policyType`, `policyYear`, `policyRenewType`.

### Layout (compact table)
Requested by the project owner ("Policy Page – Simplify UI with Compact Data Table and Expandable Details").
- One table row per policy: records with the same `insuredPolicyNo` are that policy's insured members (confirmed by the project owner). A record with no `insuredPolicyNo` gets its own row ("Not available"). Rows keep the API order (first appearance).
- Columns: Policy number (`insuredPolicyNo`), Policy holder (`policyHolderName`), Insurance company (`insurerName`), Start date (`policyFromDate`), End date (`policyToDate`), Status, Action. There is no Members column (owner's choice).
- When the members of one policy disagree on a policy-level value (holder, dates, status, sum insured, ...), it shows "Varies by member" instead of picking one; differing member values (sum insured, status) then appear as columns in the members table.
- One row is expanded at a time, directly below itself across the table width (row click or the View details / Hide details button, with `aria-expanded`). Sections: Policy information; Coverage information, with Room Rent Eligibility (one button per distinct `policyId`, labelled with the ID when there is more than one); Insured members; Insurer and TPA office.
- PED waiting period is not shown: no such field is in the API response.
- Search is the existing local search (now matching a policy when any of its members match). No filters were added. 50 rows at a time with "Show more". Fade-in uses CSS (no animation library in the project) and is off with reduced motion.
- Mobile (820 px and below): rows become cards; the details panel sits under its card and the members table scrolls sideways.

### Caching
- In memory, keyed by agent code, for the signed-in session. Returning to the screen does not call the API again; Refresh and Retry do.
- Cleared on sign-in and sign-out (including session expiry). A request still in flight when the cache is cleared cannot repopulate it.
- If a refresh fails after a successful load, the earlier records stay on screen with a warning.

### Tests run (local stub; the backend host is not reachable from the build environment)
The stub served the supplied sample record exactly, plus variants of it.

| Scenario | Result |
|---|---|
| Request | POST to `/agentServices/agentPolicies`, `accept: */*`, JSON body `{"agentCode":"ABC0010941"}` from `permittedPolicy`, Bearer token |
| Loading | skeleton shown |
| One record (supplied sample) | all sections rendered, no selector, no raw null/undefined, insured name "Not available", state "34" |
| 74 records, including a duplicate ID, a null ID and a null name | selector with 50, then 74; duplicates labelled; each record selectable |
| Search by card ID, customer ID, policy name; no match | correct results, no API calls |
| Flags 0/1 and 1/1 | "Expired" and "Status not confirmed" |
| Empty array | "No policy details found for this Agent." |
| HTTP 500 with a stack trace | generic message and Retry; Retry loads |
| Non-array response on refresh | earlier data kept, warning shown |
| HTTP 401, and `{status:401}` with HTTP 200 | signed out, back to sign-in with the expired notice |
| Revisit / Refresh | cached / new request |
| Sign out, then sign in | new request (cache cleared) |
| Tablet (900 px) and mobile (390 px) | no horizontal overflow |

Compact table (re-tested after the redesign, local stub, 71 records under 65 policy numbers):

| Scenario | Result |
|---|---|
| Grouping | 65 rows; the sample policy number with 6 members shows one row; a null `insuredPolicyNo` gets its own "Not available" row |
| Differing holder, sum insured and status within one policy | "Varies by member" in the row; sum insured and status shown per member |
| Expand / collapse | details row directly below, spanning all 7 columns; only one open; no empty, null or undefined values |
| Room rent from the expanded row | same requests and results as before (full Room rent regression re-run) |
| Search, no match, Show more (50 → 65) | correct; no API calls |
| Loading, empty, HTTP 500 + Retry, 401 on Refresh | skeleton; empty message; error with Retry; signed out to sign-in |
| Desktop 1366 px, mobile 390 px | no horizontal overflow of the page; members table scrolls inside its panel |

### "All records" view
The Policies view shows one row per policy number, so 50 member records can appear as 10 rows (members are listed inside "View details"). A switch next to the search, **Policies (n) | All records (n)**, lists every fetched record individually (S.No., member name, policy number, policy holder, GH card ID, customer ID, start and end dates, status, and "View policy", which opens that record's policy in the Policies view). Same local search and "Show more" (50 at a time); no extra API call. The Policies view is unchanged and remains the default.

### Open questions for the backend team
1. Is the response always an array, also for errors? What does an invalid agent code return?
2. What do the `policyActiveFlag` and `policyExpiredFlag` combinations mean, other than 1/0 and 0/1?
3. Code lists for `gender`, `relationCode`, `tpaState`, `planOpted`, `policyType`, `policyYear`, `policyRenewType`, `renewalStatus`, `insuredDeadStatus`, so they can be shown as labels.
4. In the sample, `policyNumber` and `policyHolderName` hold the product name. Confirm that `policyNumber` is meant to be the policy name.
5. `agentCode` in the response ("AAAA123123") differs from the request ("ABC0010941"). Which is the agent's code?
6. How many records can one agent have? If thousands, server-side paging and search would be needed.
7. Is a record one insured member? (The portal now groups records by `insuredPolicyNo`, as confirmed by the project owner.) Can one `insuredPolicyNo` hold several `policyId` values?

## 3. Room rent eligibility: `GET {mis base}/MISService/policyLimits?policyId=<id>`
Screen: the agent's Policy details (API mode). The **View Room Rent Eligibility** button is in the Coverage information header of an expanded policy row (one per distinct `policyId` among its members). The API is called only when the button is clicked, never on page load.

### Policy ID mapping
`policyId` is the selected record's own **`policyId`** field from the Agent Policies API (`roomRentPolicyId()` in `RoomRentEligibility.tsx`, the only place to change it). It is not `currentPolicyId`, and not the login policies' `ID` or `BASE_POLICY_ID`. This is pending backend confirmation (see the questions below). When a record's `policyId` is null, its button is disabled with "Policy ID not available for this record".

### Files
- `src/services/policyLimits.ts` (new): `PolicyLimit` and `PolicyLimitsResponse` types as supplied; `getPolicyLimits(policyId)`; per-policy state (`loadPolicyLimits`, `usePolicyLimits`, `clearPolicyLimits`).
- `src/features/policies/agentPolicy/RoomRentEligibility.tsx` (new): `roomRentPolicyId`, `RoomRentButton`, and the modal body.
- `src/features/policies/agentPolicy/sections.tsx`: button added to the Policy overview header.
- `src/services/http.ts`: `query` and `baseUrl` options.
- `src/config/env.ts` and `.env.example`: optional `VITE_MIS_API_BASE_URL` (defaults to `VITE_API_BASE_URL`).
- `src/auth/session.tsx`: clears room rent results on sign-in and sign-out.

### Response handling
- Success needs `status === "SUCCESS"` and `data` to be an array. Any other status shows the API's `message` (or a generic one) with Retry. A `data` that is not an array is an error.
- Every record in `data` is shown, in a table: ID, Type, SI Percentage, SI Value. Values appear as returned and nulls show "-". No meaning, unit, % sign or currency is added.
- An empty `data` shows "No room rent eligibility records" with the API's message.

### Per-policy state
- State is keyed by policy ID. The loading state appears only on that policy's button, which is disabled while its request runs, so no duplicate requests are sent. Other records' buttons stay usable.
- Each modal reads only its own policy ID's state. A response always lands on the ID it was requested for.
- If the record is no longer on screen when its response arrives, the result is kept for that policy but no modal opens. The modal also closes if the record leaves the screen (sign-out, session expiry).
- A result is reused when the same policy's button is clicked again. Refresh in the modal fetches again, and Retry follows an error.
- HTTP 401 goes through the central sign-out. Results are cleared on sign-in and sign-out.

### Tests run (local stub)
| Scenario | Result |
|---|---|
| Page load | 0 requests |
| Click | `GET /MISService/policyLimits?policyId=4321` with Bearer token; 3 records shown, null as "-" |
| Click again / Refresh | cached / new request |
| Slow policy (2.5 s) | only its button shows "Loading eligibility" and is disabled; another record's button works meanwhile; one request; no modal pops up after switching records; result cached for its own policy |
| Empty `data` | empty state with the API message |
| `status: FAILURE` | API message with Retry |
| HTTP 500 | generic message; Retry sends one request |
| Null `policyId` | button disabled |
| HTTP 401 | signed out, modal closed, expired notice |
| Sign in again | results cleared, new request |
| Mobile 390 px | no horizontal overflow |

### Open questions for the backend team
1. Which identifier does `policyId` expect: the Agent Policies `policyId` (used now), `currentPolicyId`, or the login policies' `ID` or `BASE_POLICY_ID`? The example 531 matches none of the sample records.
2. Is `/MISService` under the same base as `/webaceAPI` (`…:8080/webaceAPI/MISService/policyLimits`, used now), or a different root? If different, set `VITE_MIS_API_BASE_URL`.
3. What do `type` (e.g. "PD"), `siPer` and `siValue` mean, including units? They are shown raw until confirmed.
4. What do failures return (unknown policy, no access): which HTTP status, `status` and `message`?

## 4. Agent E-Card Search: `POST {base}/card/searchAgentCard`
Screen: **E-cards** in the agent's sidebar (route `/ecards`), titled "E-Card Search", when signed in through the login API. In mock mode, and for every other role, the existing E-cards screen is unchanged.

### Files
- `src/services/ecardSearch.ts` (new): request, response and record types; `policyOptions`, `policyStrFor`, `buildEcardRequest`, `searchAgentCards`.
- `src/features/policies/agentEcard/AgentEcardApiSearch.tsx` (new): search form, results table, and the loading, empty and error states.
- `src/features/policies/Ecards.tsx`: renders the new screen for `role === 'agent'` in API mode.
- `src/lib/format.ts`: `monDate` for "10-NOV-2026" style dates.
- `src/styles.css`: `ec-*` classes appended.

### Request mapping (always all six fields)
| Field | Source |
|---|---|
| `policyStr` | "All policies": every distinct login-policy `ID`, joined with `\|`, in the order returned. Single policy: that policy's `ID`. |
| `empName`, `policyNo`, `ghCardId` | Exactly one carries the entered value (leading and trailing spaces trimmed); the other two are `""` |
| `agentCode` | login response `permittedPolicy` |
| `moduleId` | the number `4` |

- Policy options come from the login response's `policies` (`usePolicyMaster()`); there is no extra call.
- The option value is the policy `ID`, never `BASE_POLICY_ID` or `POLICYNO`. The label is `POLICYHOLDERNAME`, else `POLICYNO`, else `POLICYCARDNAME`, followed by "(ID n)".
- Duplicate IDs appear once. Policies with no `ID` are left out.
- If no policy has an ID, or the session has no agent code, no request is sent and the form explains why.

### One criterion at a time
- Once one field has text, the other two are disabled, with a hint saying to clear the active field first.
- A "Searching by …" chip shows the active field, with a button to clear it.
- A search with all three fields empty is blocked with a message. The input keeps exactly what was typed; only the request value is trimmed.
- Clear resets the three fields, the policy (back to All policies) and the results, as the existing e-card form does. It never calls the API.

### Response handling
- Success needs `status === "SUCCESS"` and `data` to be an array. Otherwise the API's `message` (or a generic one) is shown with Retry and Modify search.
- Results use the shared table, 10 rows per page, sortable, with the total count and a summary of the search criteria. Columns (simplified at the project owner's request): S.No. (continues across pages), Insured Name (`insuredName`), GH Card ID (`cardId`), IPID (`ipid`), Relationship (`relationship`), Policy Holder (`policyHolderName`), Policy Number (`policyNo`), Policy Start Date (`policyFrom`), Policy End Date (`policyTo`), Actions. The other response fields are still received and kept, just not shown.
- Nulls show "-", dates show as 10-Nov-2026, and the GH card ID is emphasised. Names and policy holders wrap to at most two lines and the policy number to one, with the full value as a tooltip. The table keeps its layout on all screens and scrolls sideways inside its card when narrower than about 1060 px; the Actions column stays pinned on the right.
- Empty `data` shows "No E-Card records found for the selected search criteria." with Modify search.
- Each row's Actions are icon buttons **Preview E-Card** and **Download E-Card** (tooltips; section 12, `card/downloadEcard`). They are disabled when the row has no GH card ID. The View E-Card (Family Members drawer) action was removed from the table at the project owner's request; its code (section 5) is kept but no longer reachable from this screen.
- Results and the form are kept while moving between screens, and cleared on sign-in and sign-out. Retry resends the last search, not edits made since.
- A response that arrives after leaving the screen is dropped. HTTP 401 goes through the central sign-out.

### Tests run (local stub, login returning 5 policies: IDs 123, 397, 398, a duplicate 397, and one without ID)
| Scenario | Result |
|---|---|
| Open screen | 0 requests; 3 options plus "All policies (3)" |
| Submit with no criterion | blocked, 0 requests |
| All policies + employee name `"  G DHANUNJAYA  "` | `{"policyStr":"123\|397\|398","empName":"G DHANUNJAYA","policyNo":"","ghCardId":"","agentCode":"ABC0010941","moduleId":4}`, Bearer, `accept: application/json` |
| Policy 397 + policy number | `policyStr: "397"`, only `policyNo` set |
| All policies + GH card ID | only `ghCardId` set |
| Clear | fields and policy reset, results removed, 0 requests |
| Record with nulls | all "-", no raw null |
| Empty `data`, `FAILURE`, HTTP 500 | empty state / API message / generic message, each with Retry and Modify search |
| Slow response | skeleton, form visible, button disabled, double submit sends 1 request |
| 23 records | 10 per page, "Showing 1 to 10 of 23" |
| HTTP 401 | signed out with the expired notice; results cleared after signing in again |
| Tablet, mobile | no page overflow |

### Open questions for the backend team
1. Is an empty `data` returned with `SUCCESS` when nothing matches, or does no match come back as a `FAILURE` status? (A `FAILURE` currently shows as an error with the API message.)
2. Should `policyStr` for "All policies" be the login `ID`s (used now)? Your sample response shows `currentPolicyId: "586"`. Confirm that is the same identifier space.
3. Is a search with all three criteria empty allowed (for example, to list every member of a policy)? It is blocked until confirmed.
4. Is name search partial or exact, and is it case-sensitive?
5. Is there an e-card view or download endpoint? If so, the request and response contract is needed.
6. Is there a maximum length for `policyStr`, or a result limit for large agents?

## 5. Family E-Card (View E-Card): `POST {base}/card/familyEcard` (partial: response contract pending)
Screen: E-Card Search results. The **View E-Card** action on each row opened the "Family Members" drawer. *No longer shown*: the results table now offers only Preview and Download (see section 4); the code is kept.

### Implemented (fully specified by the supplied contract)
- **Request:** `{ "cardId": <row cardId>, "mobileNo": "", "moduleId": 4, "searchType": 0 }`. Headers are `accept: */*`, JSON, and the Bearer token from the central client.
  - `cardId` is exactly the search result's `cardId`, never `ipid`, `familyId` or a policy number.
  - A row without a `cardId` has its View button disabled.
- **When it is called:** only on click, never when results render.
- **Drawer:** the header shows the primary member's name and GH card ID. Loading is shown inside the drawer.
- **Errors:** an error shows the message with Retry and the drawer stays open. HTTP 401 goes through the central sign-out, and the drawer closes.
- **Caching:** results are cached per card ID. Reopening the same record makes no new call; Refresh fetches again. The cache is cleared on sign-in and sign-out.
- **Files:** `src/services/familyEcard.ts` (new: request type, call, per-card state); `src/features/policies/agentEcard/FamilyMembers.tsx` (new: `ViewEcardButton` and the drawer); `AgentEcardApiSearch.tsx` (actions column); `src/auth/session.tsx` (cache clear).

### Not implemented: blocked on the backend contract
The spec states that the familyEcard response structure has not been provided, and the request that returns `ecardDownloadUrl` is not documented. The backend host and any Swagger are not reachable from the build environment. So:
- The response is kept as received and **not read**. After a successful call the drawer says member details cannot be shown yet. No member field names were assumed.
- **Member list still not displayed.** The family response's member, primary-insured, relationship and per-member ecardId fields are unknown, so the drawer shows only the searched member's own e-card (section 12). In development builds the drawer has a "Development: response structure" panel listing the response's field names and types (never values), to capture the real shape.
- `ecardDownloadUrl` is **not** used: section 12 downloads through `card/downloadEcard` instead.

### Needed from the backend team to finish
1. A real familyEcard response for a card with several family members, one with no members, and one error. That means the exact field names for member name, GH card ID, relationship, age, gender, date of birth, policy number and dates, and which field marks the primary insured.
2. (Superseded by section 12.) How `ecardDownloadUrl` is obtained:
   - Is it in the familyEcard response (per member, or once at the top level)?
   - Or from a separate request? If so, which endpoint and method, and what payload?
3. Does the download URL require the Bearer token, or is it signed or public? If it requires the token, the portal must fetch it with the header and save the file; a plain link cannot send the header.
4. The sample download URL uses **https**, but the API base is **http**: which is correct for the download host? Is CORS enabled on it for the portal's address?
5. Does the URL return `application/pdf` with a `Content-Disposition` filename? (No filename will be hard-coded.)
6. What does a failed download return? The sample shows `response.statusCode` and `response.errorMessage`.

## 6. Claims search and claim details
- `GET {base}/claims/claimList` and `POST {base}/claims/getClaimDetails`.
- Screens: **Claims** in the agent's sidebar (`/claims`), and the existing claim-details page `/claims/:ccn`, which View Details opens. Both apply when signed in through the login API. Mock mode and other roles are unchanged.

### Files
- `src/services/claimsApi.ts` (new): `ClaimSearchParams`, `ClaimSearchResponse`, `ClaimSearchItem`, `ClaimDetailsRequest`, `ClaimDetailsResponse`, `ClaimDetailsData`, `ClaimSubHeadDetail`; `claimSearchQuery`, `searchClaims`, `claimIdFromCcn`, `getClaimDetails`, `loadClaimDetails` (cache), `clearClaimDetails`.
- `src/services/policyMaster.ts` (new): `policyOptions` and `policyStrFor`, moved unchanged from `ecardSearch.ts` (which re-exports them) so E-Card Search and Claims share one implementation.
- `src/features/claims/agentClaims/AgentClaimsApiSearch.tsx` (new): search form, results table, and the loading, empty and error states.
- `src/features/claims/agentClaims/AgentClaimDetailsApi.tsx` (new): details page with sections and the expense breakdown table. Reuses `Section` from the Policy details screen.
- `src/features/claims/Claims.tsx`, `src/features/claims/ClaimDetail.tsx`: render the API screens for `role === 'agent'` in API mode. The prototype details screen is now `PrototypeClaimDetail`, otherwise unchanged.
- `src/auth/session.tsx`: clears the details cache on sign-in and sign-out. `src/styles.css`: `cl-*` classes.

### Search request (GET, query parameters encoded by `URLSearchParams`, so `|` is sent as `%7C`)
| Parameter | Source | Sent when |
|---|---|---|
| `policyStr` | All policies: distinct login-policy `ID`s joined with `\|`. One policy: its `ID` | always |
| `agentCode` | login `permittedPolicy` | always |
| `empName`, `policyNo`, `claimStatus`, `claimType`, `ghTsid` | form fields, trimmed | only when not empty |
| `claimId` | Claim ID field; whole numbers only, otherwise a field error and no request | only when not empty |

- Any combination of filters can be used, and a search with only the policy selection is allowed.
- Claim status and claim type are free text, because no allowed values were supplied.
- Reset clears every filter, the policy (back to All) and the results. It does not call the API.

### Search response
- Success needs `status === "SUCCESS"` and `data` to be an array; otherwise the API message (or a generic one) is shown with Retry.
- Results use the shared table (10 per page, sortable) with the 16 specified columns plus View Details, the record count and a summary of the filters.
- Listing layout (project owner's change): Claim ID (`ccn`), Claim Date (`createdDate`), Claim Amount (`claimReqAmt`), Policy Number (`policyNo`) and Policy Holder (`policyHolderName`) are no longer shown. The request, the response and the records are unchanged, and View Details still opens the claim by `ccn`. The 11 remaining columns fit the container without a horizontal scrollbar:
  - IDs stay on one line; names and places wrap between words, at most two lines, with the full value in a tooltip; dates may wrap after a hyphen.
  - View Details is an icon button (tooltip and accessible name "View Details").
  - When the listing is narrower than about 1000px (a container query, so it follows the sidebar too), rows become the portal's stacked cards. Files: `AgentClaimsApiSearch.tsx`, `styles.css` (`.clm-*` rules only).
- Dates show as 14-Nov-2026. `claimReqAmt` is shown in ₹ when numeric. `stateDesc` uses the portal's existing status badge (colour only; unknown statuses are neutral).
- Nulls show "-". The full records are kept unchanged, and the table only displays them.

### Details (POST `{ "claimId": <row ccn as a number> }`)
- Expense breakdown (claim details, project owner's change): Claim ID (`claimId`) and Sub-head ID (`subSubHeadId`) are not shown; the records keep them. Expense Head takes 32% of the width and the four amount columns share the rest, right-aligned, so there is no horizontal scrollbar. Under about 560px of width each row becomes a card with labelled amounts. Files: `AgentClaimDetailsApi.tsx` (`SubHeads` only), `styles.css` (`.exp-*` rules only).
- View Details opens `/claims/<ccn>`, and the details API is called there. `ccn` (not `ccno`) must be digits; a row whose `ccn` is not a whole number has View Details disabled. An invalid URL shows "Invalid claim ID" with no request.
- A response needs a `data` object. Otherwise the API `message` (for example "Claim not found") is shown with Retry.
- Sections: summary band, Claim overview, Policy information, Patient information, Insured person information, Claim financial summary, Expense breakdown.
- **Expense breakdown:** every `claimSubHeadDetails` entry is its own row, so repeated heads stay separate. Negative amounts keep their sign and are highlighted. No totals are calculated.
- **Caching:** details are cached per claim for the session. Back to claims keeps the search results. Refresh fetches again, and a failed refresh keeps the earlier details with a warning.
- **Unchanged rules:** loading skeleton and one request at a time. HTTP 401 goes through the central sign-out on both screens.

### Tests run (local stub)
| Scenario | Result |
|---|---|
| Open Claims | 0 requests; 7 fields |
| All policies, no filters | `GET ?policyStr=123%7C397%7C398&agentCode=ABC0010941`, `accept: */*`, Bearer |
| Policy 397 + all six filters (with spaces) | only those parameters, trimmed; `claimId=2867436` |
| Claim ID "12a" | field error, 0 requests |
| Reset | fields, policy and results cleared, 0 requests |
| Sample row | values and formats as above; nulls "-" |
| Row with `ccn` "ABC" and nulls | View Details disabled; no raw null |
| Empty / `FAILURE` / HTTP 500 | empty state / API message / generic message; Retry sends one request |
| Slow search | skeleton, button disabled, one request |
| 24 claims | 10 per page, "Showing 1 to 10 of 24" |
| View Details | `POST {"claimId":2867436}` (number), `accept: */*`, Bearer; all sections and values shown |
| Duplicate head with negative deduction | both rows shown, -₹12,856 kept |
| Back / reopen / Refresh | results kept / cached / new request |
| `data: null` with message | "Claim not found" with Retry |
| HTTP 401 on search and on details | signed out, expired notice |
| Sign in again | results and details cache cleared |
| Tablet, mobile | no page overflow; expense table scrolls sideways |

### Open questions for the backend team
1. Are `claimStatus` and `claimType` free-text matches, or do they need exact values? A list of allowed values would allow dropdowns.
2. What is GH TSID, and what format does it take?
3. Is a search with no filters (policies only) supported for large agents? Is there a result limit or paging?
4. Do the text filters match partially or exactly, and are they case-sensitive?
5. `claimStatusId` in the details response holds status text ("PAYMENT INITIATED"). Is that intended?
6. In the sample, `patientGhCardId` equals `insuredGhCardId` (GHNAHYD06676679), while the search row's `patientCardId` is GHNAHYD06676680. Which is the patient's card?
7. What do details failures return (unknown claim, claim not in the agent's scope): which HTTP status, and what body?
8. Are repeated sub-heads (same head and ID) separate entries by design?

## 7. Claim documents, letters and communication (claim details page)
- `POST {mis base}/MISService/claimDocslist`, `POST {mis base}/MISService/getletterlistOracle` and `POST {mis base}/MISService/getComDetailsForCCN`.
- Screen: the agent's claim details page (`/claims/:ccn`, API mode), below the expense breakdown: **Claim documents**, **Letters**, and **Communication** with SMS and Email tabs.
- `{mis base}` is `VITE_MIS_API_BASE_URL`, falling back to `VITE_API_BASE_URL`. The `:8080:8080` in the supplied letters and communication URLs is treated as a typo.

### Files
- `src/services/claimSectionsApi.ts` (new):
  - Types: `ClaimDocumentsRequest/Response`, `ClaimDocument`, `ClaimLettersRequest/Response`, `ClaimLetter`, `ClaimCommunicationRequest/Response`, `ClaimCommunicationData`, `SmsLog`, `EmailLog`, `LogStatus`.
  - Requests and calls: `documentsRequest`, `lettersRequest`, `communicationRequest`; `getClaimDocuments`, `getClaimLetters`, `getClaimCommunication`.
  - Mappers: `toDocumentView`, `toCommunicationView`.
  - Per-claim loaders and `clearClaimSections`.
- `src/lib/keyedLoader.ts` (new): a per-key cached loader and the `useKeyedLoad` hook.
- `src/features/claims/agentClaims/ClaimSections.tsx` (new): the three sections.
- `AgentClaimDetailsApi.tsx`: renders the sections. `src/auth/session.tsx`: clears them on sign-in and sign-out. `src/styles.css`: two classes.

### Requests (sent exactly as the samples, using the claim details `data.claimId`)
| API | Body |
|---|---|
| claimDocslist | `{"claimId":"<claimId>","moduleId":4,"suppCounter":0}` (corrected by the project owner; earlier `{"CLAIMID":"","MODULEID":4,"SUPPCOUNTER":0,"suppcounter":0,"claimid":"<claimId>","moduleid":4}`) |
| getletterlistOracle | `{"CCNO":"<claimId>","ModuleID":1,"ModuleLetterId":0,"suppCouner":0,"ccno":"<claimId>","moduleID":1,"moduleLetterId":0}`; `types` not sent |
| getComDetailsForCCN | `{"CLAIMID":"<claimId>","moduleId":4,"claimid":"<claimId>"}` |

#### Letters table (claim details)
- Only Letter Type (`type`) and Action are shown (project owner's change). Category, Letter Type ID (`letterType`), Claim Number (`ccno`), GH Card ID (`ghplID`), Policy Number (`policyNO`) and Module Letter ID (`moduleLetterId`) are not shown; the records and the request are unchanged. Letter Type takes the width, Action only what its button needs. The Download button and the "not available yet" note are unchanged (no letter download service supplied). Files: `ClaimSections.tsx` (`LettersSection` only), `styles.css` (`.let-*` rules only).

#### Claim document download: `POST {mis base}/MISService/downloadDocsFromFtp`
- **UI:** the Claim documents table shows Document (type and file name) and Action. Document ID (`DOCID`), Source Document (`SRCDOC`) and FTP Flag (`FTPFLAG`) are no longer shown; each record still holds them (`toDocumentView`).
- **Request (per row):** `{"claimId":"<selected claim>","fileName":"<row FILENAME, as returned>","moduleId":"4","docId":"<row DOCID>"}`, Bearer token via the central client, `Accept: */*`. `fileName` is the row's `FILENAME` (the sample value "1404012867436_discharge summary.pdf"), not the numeric `SRCDOC`.
- **Response (supplied):** `{ "ClaimID", "imageStream": "<Base64>", "FileExtension": "pdf", "FileSize", "ModuleId" }`. `imageStream` is decoded and saved as a file of type `FileExtension` under the row's original name (spaces kept; only characters no file system accepts are replaced; `FileExtension` is appended only when the name has no extension). A PDF must start with `%PDF-`, otherwise an error is shown. A JSON object without `imageStream` is an error showing the backend `message`/`errorMessage` when present. A raw file body or bare Base64 string is still accepted.
- **Behaviour:** the row's button shows "Downloading" and is disabled while its request runs (one request per click); success and failure are reported in a toast. Files: `src/services/claimDocDownload.ts` (new), `src/features/claims/agentClaims/ClaimSections.tsx`.
- **To confirm:** the supplied URL is `http://insurerservices.ghpltpa.com:8080/MISService/downloadDocsFromFtp` (no `/webaceAPI`), while `claimDocslist` is under `/webaceAPI/MISService/`. The download uses the same MIS base as `claimDocslist`. If the download is really outside `/webaceAPI`, it needs its own base setting.

### Behaviour
- **When the sections load:** they start once claim details have loaded. Each has its own skeleton, error and Retry; a failure in one does not affect the others or the overview. If claim details fail, the sections are not requested.
- **Caching:** results are cached per claim for the session, so switching the SMS/Email tab or reopening a claim makes no new calls. A different claim loads its own data; claim pages remount per claim, so earlier data is never shown.
- **Success check:** `status === "SUCCESS"` is required, otherwise the API message is shown with Retry.
- **Documents:**
  - Every record is shown.
  - Each field is read from the uppercase key, else the lowercase one. This is display only; the record is unchanged, and one record is one row.
  - Document type is the main label, with the file name below. Columns: Document ID, Source Document, FTP Flag.
- **Letters:** every record is shown, repeats included, with QUERY and AUTH category badges and the full letter description.
- **Communication:**
  - For each channel, the uppercase list (`SMS_LOG`, `EMAIL_LOG`) is used when it has records, else the lowercase one. They are never combined, so no records are duplicated.
  - Empty lists show `callStatusMessage` (for example "No DATA FOUND").
  - Record fields are unknown, so table columns are the scalar fields actually present in the records.
- **Downloads (documents and letters):** each row's Download button is **disabled**, with a note that download is not yet available. No endpoint or URL is built from DOCPATH, FILENAME or moduleLetterId.

### Tests run (local stub)
| Scenario | Result |
|---|---|
| Claims search page | 0 section calls |
| Open a claim | 3 POSTs with the bodies above, `accept: */*`, Bearer; the overview stays visible while the (slow) documents load |
| Documents | 3 shown (both casings and a lowercase-only record); Download disabled with a note |
| Letters | 4 shown, including 3 identical AUTH types; badges QUERY/AUTH |
| Communication sample (all empty) | SMS and Email: "No DATA FOUND" |
| Same 2 SMS under `SMS_LOG` and `sms_LOG` | 2 rows, not 4 |
| Email under `email_LOG` only, with a nested field | shown; nested field skipped |
| Tab switch / reopen claim | 0 new calls |
| Documents HTTP 500 + letters `FAILURE` | each shows its own error and Retry; communication and overview unaffected; Retry re-calls only documents |
| Another claim | 3 requests carry that claim ID; no data from the previous claim |
| Claim details failed | no section calls |
| Sign out, sign in | sections fetched again |
| Mobile | no page overflow |

### Not confirmed: backend team
1. **HTTP methods.** POST is inferred from the request bodies (a browser cannot send a body with GET) and is not yet confirmed.
2. **Letters identifier.** The sample sends `2867436`, the claim ID (ccn), which is used now; the claim number would be `1404012867436`. Which does `CCNO`/`ccno` expect? Change only `lettersRequest()`.
3. **Request field casing.** Are both casings required? (For example `CLAIMID: ""` and `claimid`, `CCNO` and `ccno`, `ModuleID` and `moduleID`.) And is `suppCouner` really spelled that way? All are sent as in the samples.
4. **`types` for letters.** Its value is "string" in the sample, Swagger's placeholder. It is not sent. Is it required, and with what value?
5. **Document download.** Endpoint, method and parameters (DOCID, DOCPATH, FILENAME, FTPFLAG?), and whether it returns a file or a URL.
6. **Letter download or view.** Same questions, for `moduleLetterId` and any other parameters.
7. **SMS and email logs.** A sample with records, the field names to show, and which key (`SMS_LOG` or `sms_LOG`) is authoritative.
8. **Letters and communication URL.** Confirm `{base}/MISService/...` (the supplied URLs had `:8080:8080`).

## 8. Download MIS: claims report and communication log

Agent, API mode only (`VITE_DATA_SOURCE=api`). Mock mode and other roles keep the existing MIS screen.

### Files
- `src/services/agentMisApi.ts`: types `AgentMISRequest`, `AgentMISRecord`, `AgentMISResponse`, `AgentCommunicationRequest`, `AgentCommunicationRecord`, `AgentCommunicationResponse`; `getAgentMis`, `getAgentCommunication`, `emptyMisRequest`, `toMisDate`, `countOf`, `commLogLoader`, `clearAgentMis`.
- `src/config/misOptions.ts`: option lists for Claim Type, Type, Claim Status and Hospital. All empty until master data is confirmed.
- `src/features/mis/AgentMisApi.tsx`: the screen (Claims report and Communication log tabs).
- Modified: `src/features/mis/Mis.tsx` (API-mode agent branch), `src/auth/session.tsx` (cache cleared at sign-in and sign-out), `src/components/ui/overlays.tsx` (`useCsvExport` takes an optional file name; existing callers unchanged), `src/styles.css` (`mis-*` classes).

### Requests
Both are `POST {mis base}/MISService/<endpoint>`, JSON body, `Accept: */*`, Bearer token from the central client. POST is inferred from the JSON body (not confirmed). The spec URL `:8080:8080` is treated as a typo; the base comes from `VITE_MIS_API_BASE_URL`.

| Field | Claims report (`agentMIS`) | Communication log (`agentCommDashBoard`) |
|---|---|---|
| `agentCode` | login `permittedPolicy` | login `permittedPolicy` |
| `fromDate`, `toDate` | From date, To date as `DD-MON-YYYY` (e.g. `12-NOV-2025`), else `""` | `""` |
| `claimId` | Claim ID (string, trimmed) | `""` |
| `claimType` | Claim type (string) | `""` |
| `claimStatus` | selected status IDs joined with `,`; `""` when none | `""` |
| `mobileNo` | Mobile number as a number; `0` when empty | `0` |
| `email` | Email | `""` |
| `letterName` | Letter name | `""` |
| `doa`, `dod` | Date of admission / discharge as `DD-MON-YYYY`, else `""` | `""` |
| `insuredId` | Insured ID | `""` |
| `hospitalId` | Hospital | `""` |
| `procudures` | Procedures (API spelling kept) | `""` |
| `type` | Type as a number; `0` when empty | `0` |

- **Every field is always sent**, as in both samples.
- **Validation:** From date must not be later than To date; mobile number digits only; basic email format; Type a whole number. No call is made while a field is invalid.
- **Defaults:** no default date range and no default status list (the sample's long status list is *not* sent). Reset clears every filter and the results.
- **Communication log:** loads once per session when its tab opens, with every filter empty (the sample request). It does not follow the claims filters, because that has not been confirmed. Refresh re-requests it. Cached per agent; cleared at sign-in and sign-out.
- **Success check:** `status === "SUCCESS"` and `data` an array; otherwise the API message (or a safe default) is shown with Retry.

### Display
- Claims table: the 15 primary columns, sorted amounts, View Details drawer with groups A to F and an "Other fields" group for every returned field not in the grouping.
- Null or empty values show `-`. Numeric amount strings show as INR; non-numeric ones are shown as returned (never as 0). `DD-MON-YYYY` and `YYYY-MM-DD HH:mm:ss` dates show as `DD-Mon-YYYY`; other shapes (e.g. `25-DEC-25`) are shown as returned. Remarks keep line breaks.
- Communication log: calculated totals (labelled "calculated"), grouped horizontal SMS/Email bars per `dashboard_NAME`, and a table with a calculated total row. Non-numeric counts are shown as returned and left out of the totals, with a note. No delivery status is implied.

### Export
No backend export endpoint exists. Download report builds a CSV in the browser from the current results only: every field returned across the records (grouped fields first, then any others), readable headings, original values (no formatting), file `Claims_MIS_Report_YYYYMMDD.csv` (date of download). Disabled when there are no results; no empty file is created.

### Tests run (local stub)
| Scenario | Result |
|---|---|
| Open page (claims tab) | 0 calls |
| Invalid From/To, mobile, email, Type | 4 field errors, focus on the first, 0 calls |
| Search with dates, 3 status IDs, mobile, email, DOA, procedures | 1 POST with the body mapped as above (`claimStatus: "1,43,152"`, dates `12-NOV-2025`) |
| Three submits in the same tick | 1 request |
| Results | 14 rows; `NA` amount shown as `NA`, null as `-` |
| View Details | groups A to F plus Other fields (incl. an unlisted field); remarks keep `\r\n` |
| Download | `Claims_MIS_Report_<date>.csv`, 81 columns, CRLF remark and quoted value intact |
| Communication tab | 1 POST with the empty sample body; totals 1,879 / 2,260; 9 rows and bars |
| Switch tabs | filters and results kept; no new calls |
| Communication HTTP 500, `FAILURE`, malformed `data`, empty, non-numeric counts | each handled; claims unaffected |
| Claims HTTP 500, `FAILURE`, empty | each handled; Download disabled; communication unaffected |
| HTTP 401 | signed out to the login page |
| Sign in again | results cleared, communication fetched again |
| Mobile, tablet | no page overflow |

### Not confirmed: backend team
1. **HTTP method** for both endpoints (POST inferred).
2. **Master data** for Claim Type, Type, Claim Status and Hospital: no API or list was supplied. The controls fall back to text inputs (status IDs typed one by one) until `src/config/misOptions.ts` or a master-data API provides values.
3. **Default status list.** Should the sample's long `claimStatus` list be sent when no status is chosen? Currently `""`.
4. **Default date range** and whether dates are required. Currently none; empty dates are sent as `""`.
5. **`mobileNo` and `type` when empty.** `0` is sent, as in the samples. Confirm `0` means "no filter". A numeric `mobileNo` cannot carry a leading zero.
6. **`claimType` values**: the sample sends `"1"` (an ID), while the response has `claim_TYPE: "REIMBURSEMENT"`.
7. **Communication log filters**: own filters, the claims filters, or none?
8. **Response field formats**: some dates use two-digit years (`25-DEC-25`) and some use `YYYY-MM-DD HH:mm:ss`; amounts are strings. Shown as described above.
9. **Large results**: no server pagination is documented; the whole response is shown and paged in the browser.

## 9. Network hospital search

Agent, API mode only. Mock mode and other roles keep the existing Network hospitals screen (route `hospitals`). The existing screen has no "select a hospital to fill another form" workflow; its actions are Directions and Details, which are kept. Its mock-only Quality button and agent PIN-code filter are not shown in API mode, because no API supports them.

### Files
- `src/services/hospitalsApi.ts`: `ApiResponse<T>`, `Underwriter`, `StateOption`, `CityOption`, `Hospital` (every sample field, exact names incl. `chequeinfavourname`; no `faxno3`), `HospitalSearchParams`; `getUnderwriters`, `getStates`, `getCities`, `searchHospitals`; session caches `underwritersLoader`, `statesLoader`, `citiesLoader`, `clearHospitalMasters`; `HOSPITAL_NAME_REQUIRED`.
- `src/features/hospitals/AgentHospitalsApi.tsx`: the screen.
- Modified: `src/features/hospitals/Hospitals.tsx` (API-mode agent branch), `src/auth/session.tsx` (caches cleared at sign-in and sign-out).

### Requests (all GET, central client, Bearer token, query encoded with URLSearchParams)
| API | Path | Query | When |
|---|---|---|---|
| Insurers | `/agentServices/underwriters` | `policyStr` = distinct login `policies[].ID` joined with `\|` (sent as `%7C`); never BASE_POLICY_ID or POLICYNO | page open; skipped when the login has no policy IDs |
| States | `/api/states` | none | page open |
| Cities | `/api/cities` | `stateId` | each state selection |
| Hospitals | `/api/hospitalNetwork` | `stateId` (selected state ID), `city` (selected city **name**, not cityId), `hospitalName` (trimmed) | Search only |

- **Dropdowns:** Insurer shows `uwName`, value `uwId`; State shows `stateName`, value `stateId`; City shows `city`, value `cityId` (the name is looked up for the search). Options without an ID or label are skipped; repeated IDs are shown once.
- **Insurer is not sent** to the hospital API (no parameter in the contract). It is labelled "for reference only" and shown in the results as "(not applied)".
- **Validation:** State and City required; Hospital name required (`HOSPITAL_NAME_REQUIRED`) until the backend confirms an empty value is accepted.
- **State change:** clears City, city options and results; City disabled until a state is chosen and while its cities load. **City change:** clears results. Stale responses (cities of an earlier state, a search started before the state or city changed) are discarded.
- **Caching:** insurers per policyStr, states once, cities per state, for the session.
- **Success check:** `status === "SUCCESS"` and `data` an array, otherwise the API message (or a safe default) with Retry. Each dropdown has its own loading text, error and Retry.

### Display
- Results: Hospital Code, Hospital Name, Address (address1, address2), City, State, District, Pincode, Hospital Zone, Location Class, Number of Beds, Preauth Contact, Preauth Email, Query Contact, Query Email, plus Directions (built from name and address) and View Details.
- Details drawer: Hospital information, Address details, Contact details, Network / reference information, and Other fields (any returned field not listed). Null shows `-`. Unsafe website URLs are shown as text, not links.
- **Bank and tax fields** (bank name, account number, branch, account type, IFSC, MICR, cheque in favour of, PAN, TAN, service tax no.) are **not shown** to agents (`SHOW_BANK_DETAILS = false`) until it is confirmed they may see them.

### Tests run (local stub)
| Scenario | Result |
|---|---|
| Page open | `GET underwriters?policyStr=123%7C397%7C398` and `GET states`, Bearer; both show loading text |
| Duplicate / ID-less insurers | shown once / skipped |
| Search with nothing chosen | "Select a state.", name required; 0 calls |
| Select state | City disabled with "Loading cities", then `GET cities?stateId=22` |
| Slow state then another state | only the newer state's cities shown |
| Cities HTTP 500 / empty | error with Retry / "No cities available", City disabled |
| Search | one `GET hospitalNetwork?stateId=22&city=VIZAG+%26+CO&hospitalName=ananya` (two submits in the same tick) |
| Results | 13 rows; null fields `-`; insurer chip "(not applied)" |
| Details | 4 groups + Other fields; no PAN or bank data; `javascript:` website not linked |
| City change / state change | results cleared; state change also clears City |
| Slow search, then city cleared | late results discarded |
| HTTP 500, `FAILURE`, empty | error + Retry / API message / empty state; Retry re-sends the same query |
| Leave and return | 0 new master-data calls |
| HTTP 401 | signed out to login |
| Sign in again with states and insurers failing | refetched; errors with Retry; Retry recovers |
| Mobile, tablet | no page overflow |

### Not confirmed: backend team
1. Is `hospitalName` optional (empty value accepted)? Currently required.
2. Is `city` matched by exact name? Cities are sent exactly as returned by `/api/cities`.
3. Is there an insurer (uwId) filter for the hospital search, or another endpoint for insurer-specific network status?
4. May agents see bank and tax details (account number, IFSC, PAN, TAN)? Currently hidden.
5. Meaning of `"0"` in phone and fax fields (shown as returned) and of codes such as `hospclass`, `isPpn`, `nspCategories`, `nspSpecialities`.
6. Is there server-side pagination for large result sets? None documented; results are paged in the browser.

## 10. Agent profile and profile updates

Profile: agent, API mode only (route `profile`); mock mode and other roles keep the existing My profile screen. Forgot password: see section 11.

**`fetchAgentProfile` is not called** (project owner's instruction). The profile is shown from the Login API response already in the session; the update APIs are called only when the agent saves a field.

### Files
- `src/services/agentProfileApi.ts`: `profileFromLogin`, `profileUpdateBody`, `updateAgentEmail`, `updateAgentMobile`, `updateAgentNotification`, `updateAgentIRDACode`, `editAgentTagToInsurer` (kept, not used: see below). The fetch call, its loader and cache were removed.
- `src/features/forms/AgentProfileApi.tsx`: the profile screen, same layout, no loading step.
- `src/services/auth.ts`: `ProfileUpdates`; `AuthSession.user.profileUpdates` holds values the backend confirmed this session.
- `src/auth/session.tsx`: `recordProfileUpdate(patch)` (updates and re-saves the session); the profile cache clearing was removed.
- `src/config/agentProfileOptions.ts`: unchanged (option lists still empty until the codes are confirmed).

### Displayed fields and their source (login response)
| Profile field | Source | Editable |
|---|---|---|
| Agent name | `name` | no |
| Agent code | `permittedPolicy` | no |
| Email address | `username` (confirmed to be the email), or the email saved this session | yes: agentEmailUpdate |
| Mobile number | `mobileNumber`, or the number saved this session | yes: agentMobileUpdate |
| IRDA code | not in the login response: "Not provided at sign-in" until saved this session | yes: agentIRDACodeUpdate |
| Notification setting | not in the login response: "Not provided at sign-in" until saved | yes: agentNotificationUpdate |
| Underwriter | `uwName` | no |
| Policies | count of `policies[]` | no |

Not shown, because the login response has no such fields: branch / location, designation, display name, agent numeric ID.

### Update requests (central client, Bearer token, `Accept: */*`, all POST under `{base}/agentServices`)
Body: `agentId` = login `permittedPolicy` (sent as received, a string), `name` = `name`, `userName` = `username`, `emailId` = current email, `mobileNo` = current mobile, `irdaCode` / `notificationFlag` only when known (saved this session), `wishToUpdateExisitngValue: true`, with the edited field replaced. Fields with no known value are **omitted**, never sent as placeholders; `displayName` and `passWord` are never sent.

Example (email update): `{"agentId":"ABC0010941","wishToUpdateExisitngValue":true,"mobileNo":"9999999","emailId":"new.agent@example.com","name":"N Somasekhar Reddy","userName":"aaaa@yahoo.com"}`

- **Success** only when `Status` is `"1"`; otherwise the backend `Message` is shown and the edit stays open. HTTP 200 alone is not success.
- **After success:** the backend message is shown and the new value is recorded in the session (`profileUpdates`), so it stays after a page refresh. Nothing is changed before the backend confirms. A new sign-in starts again from the login response.
- **One update at a time:** each body carries the other current values, so while one update runs the other Update buttons are disabled. Duplicate clicks send one request.
- **Confirmation** before email, mobile and IRDA updates (the mobile one notes that the mobile number is used to sign in). Notification updates apply directly.
- **Validation:** email format; mobile 10 digits starting 6 to 9; IRDA code not empty; notification code not empty; an unchanged value is not sent.
- **No agent code at sign-in:** a warning is shown and every Edit / Update is disabled.

### Mapped underwriters
An agent can have several underwriter mappings, but the login response contains only one `uwName` and no mapping data (`uwMapId`, `uwid`, `uwAgentCode`, status). Those came from `fetchAgentProfile`. The section therefore shows "Underwriter mappings are not available", and mapping edit (`editAgentTagToInsurer`) is disabled until a data source is specified. No rows are derived or fabricated.

### Tests run (local stub)
| Scenario | Result |
|---|---|
| Open profile | 0 API requests; no loading state; values from the login response; IRDA code and notification "Not provided at sign-in" |
| Read-only rows | Agent name, Agent code, Underwriter, Policies have no Edit |
| Email: invalid, unchanged, `Status 0` | field errors / 0 calls; backend message, edit kept, value unchanged |
| Email success | "Updating" while in flight, other Updates disabled; backend message; new value shown; body as above with Bearer |
| Mobile: HTTP 500, success | safe error; then success with only `mobileNo` changed |
| IRDA: empty, success | field error; "will be set to" confirmation; `irdaCode` sent |
| Notification: `Status 0`, success with double click | message, unchanged; 1 request, `notificationFlag: "1"` plus the saved IRDA code |
| Page reload | saved values kept; no password in browser storage |
| Whole run | `fetchAgentProfile` called 0 times; only the four update APIs called |
| HTTP 401 on update | signed out, "Your session has expired" |
| Sign in again | values from the new login response |
| Mobile 390px | no overflow |

### Not confirmed: backend team
1. **agentId type.** The update samples use a number (`14539`); the portal sends the login `permittedPolicy` string (e.g. `"ABC0010941"`), as instructed. Does the backend accept it?
2. **Omitted fields.** `irdaCode`, `notificationFlag` and `displayName` are not in the login response and are omitted unless known. Does the backend keep the stored values for omitted fields, or overwrite them with null?
3. **Login response.** Can it include IRDA code, notification flag, display name and the underwriter mappings (or should the profile show them as unavailable)?
4. **Updated values at the next sign-in.** Will the login response return the updated email / mobile? (The mobile number is also the sign-in ID.)
5. **`wishToUpdateExisitngValue`** meaning; `true` is sent, as in the samples.
6. **notificationFlag values** and their descriptions.
7. **Underwriter mappings source** for display and for `editAgentTagToInsurer` (uwMapId, uwid, uwAgentCode, status), and that API's `agentId` meaning.

### Forgot password
Superseded by section 11.

## 11. Forgot password and reset password

API mode only (signed out). Mock mode keeps the "contact support" modal on the login screen.

### Files
- `src/services/auth.ts` (modified): `forgotPasswordApi`, `resetPasswordApi`, `PasswordFlowError`, request/response types, `FORGOT_PASSWORD_PATH`, `RESET_PASSWORD_PATH`.
- `src/app/PasswordRecovery.tsx` (new): `ForgotPasswordPage`, `ResetPasswordPage`, `ResetPasswordForm`, `ResetLinkInvalid`.
- `src/config/passwordPolicy.ts` (new): `PASSWORD_RULES`, empty (the backend validates the password; confirmed).
- `src/app/App.tsx` (modified): routes. `src/app/Login.tsx` (modified): the "Forgot password?" link opens `/forgot-password` in API mode, passing the mobile number typed on the login form; the brand panel was moved into `LoginArt` so the new screens reuse it (no visual or behaviour change).
- Removed: `src/app/ForgotPassword.tsx` and `forgotPassword` (`GET agentServices/forgotPassword` lookup) from `agentProfileApi.ts`, superseded by this flow.

### Routes
| Path | When | Screen |
|---|---|---|
| `/forgot-password` | signed out, API mode | Forgot Password? |
| `/reset-password?userId=<id>&checksum=<value>` | API mode, signed out or signed in | Reset Your Password (link format confirmed) |

The deployed server must serve `index.html` for `/reset-password` (single-page app fallback), or links from the email will 404.

### Requests (central client, no token, `Content-Type: application/json`, `Accept: */*`)
| API | Body | Shown to the user |
|---|---|---|
| `POST {base}/ghpl/forgotPassword` | `{ mobileNumber }` | `status === "SUCCESS"`: the API message. Anything else (FAILURE, HTTP error): one generic message, so a registered number is never distinguishable from an unregistered one. Network failure: "could not reach the server". |
| `POST {base}/ghpl/resetPassword` | `{ userId, checksum, newPassword, confirmPassword }` | `SUCCESS`: the API message, then sign-in after 4 seconds (or Go to sign in). FAILURE or HTTP 4xx: the backend message (e.g. expired link) with a "Request a new reset link" action; fallback "The reset link may be invalid or expired." |

- **Validation.** Mobile: required; 10 digits starting 6 to 9 (the sign-in rule). Password: both fields required and must match; no other rules (the backend validates and its message is shown).
- **Reset link.** `userId` and `checksum` are read from the query, then moved from the address bar into in-memory history state (a refresh keeps them). Missing or empty values show "invalid or incomplete link" with Request a new reset link.
- **Passwords** exist only in component state, are cleared after a successful reset, and are never stored or logged. Show/hide toggles per field.
- **Duplicate submissions** are blocked while a request runs; button text changes to Submitting / Resetting.

### Tests run (local stub)
| Scenario | Result |
|---|---|
| Login → Forgot password? | `/forgot-password`, heading and text as specified, mobile from the login form prefilled, Back to Login |
| Empty / invalid mobile | field errors, 0 calls |
| Three submits in the same tick | 1 `POST ghpl/forgotPassword {"mobileNumber":…}`, `Accept: */*`, JSON, no Authorization; inputs disabled while busy |
| SUCCESS | API message shown |
| FAILURE "Mobile number not registered", HTTP 500 | same generic message; no success shown |
| `/reset-password` without params, or only userId | invalid-link screen |
| With both params | form shown; params removed from the URL; refresh keeps the form |
| Empty fields; mismatch | field errors; 0 calls |
| Show/hide | toggles that field only |
| Double submit; success | 1 request with userId, checksum and both passwords; message; redirect to /login; nothing in browser storage |
| FAILURE (expired), HTTP 400 (invalid checksum), FAILURE (policy) | backend message, Request a new reset link, fields kept |
| Mobile, tablet | no overflow |
| Sign-in afterwards; reset link while signed in; `/forgot-password` while signed in | works; form shown; goes to the dashboard |

### Not confirmed: backend team
1. The reset email link must point to `<portal>/reset-password?userId=…&checksum=…` (confirmed with the project owner, to be confirmed with the backend's email template).
2. How long a reset link stays valid, and whether it can be used more than once.
3. The password policy, if the screen should show the rules up front instead of relying on the backend message.
4. Whether `forgotPassword` returns a non-SUCCESS status for unregistered numbers (the screen hides the difference either way).


## 12. E-card download: `GET {base}/card/downloadEcard?ecardId=<id>.pdf`

> **Superseded (E-card download correction):** Preview and Download now follow the backend's sequence:
> 1. `card/searchAgentCard` (existing search) → the row's `cardId`, used exactly as returned.
> 2. `POST {base}/card/familyEcard` `{ "cardId", "mobileNo": "", "moduleId": 4, "searchType": 0 }` (existing request builder in `services/familyEcard.ts`; token via the central client).
> 3. `GET <ecardDownloadUrl>` read from that response (`{ ecardDownloadUrl, response: { message, statusCode, errorMessage } }`), used as returned; the portal no longer builds `ecardId`.
>
> - **Root cause:** the buttons called `card/downloadEcard` directly with an `ecardId` built in the portal (`cardId + ".pdf"`), skipping `familyEcard` and its returned URL.
> - **Failure handling:** `response.statusCode` other than 200 → `errorMessage`/`message` shown; missing URL → "download link was not returned" (a success message is never shown as an error); unreadable or non-PDF content as before.
> - **Token safety:** the agent token is sent to the returned URL only when its host (name and port) matches `VITE_API_BASE_URL`; any other host is refused.
> - **Scheme correction (project owner):** the backend returns `https://insurerservices.ghpltpa.com:8080/…`, but that host and port serve HTTP. The returned link is opened with the scheme of `VITE_API_BASE_URL` (http for the current backend); host, path and `ecardId` stay exactly as returned. If the API moves to https, set the base URL to https and the download follows.
> - The PDF handling (accepted shapes), the session cache (one familyEcard + download per card), Preview in a new tab, Download as `E-card_<GH card ID>.pdf`, loading states and toasts are unchanged.
Screens: E-Card Search results (each row) and the Family Members drawer (the searched member's card).

### Files
- `src/services/ecardDownload.ts` (new): request, Base64 → PDF conversion and validation, file name, per-session cache.
- `src/features/policies/agentEcard/EcardPdf.tsx` (new): **Preview** and **Download E-card** buttons.
- `AgentEcardApiSearch.tsx` (row actions), `FamilyMembers.tsx` (searched member's card in the drawer, dev-only structure panel), `src/auth/session.tsx` (cache cleared on sign-in and sign-out), `src/services/http.ts` (`responseType: 'text'`).

### Request
- `GET`, `Accept: */*`, Bearer token from the central client, no body; `ecardId` encoded with `URLSearchParams`.
- `ecardId` = the search result's `cardId` + `".pdf"` (confirmed with the project owner). Rows without a `cardId` have the buttons disabled. Nothing is hard-coded.
- Called only on click. The PDF is cached per ecardId for the session; failures are not cached, so clicking again retries.

### Response handling
**Observed on the live backend (reported by the project owner):** the error "server sent a binary PDF, not Base64 (application/pdf)". That means the body is the **PDF file itself** (bytes starting `%PDF-`, Content-Type `application/pdf`), not Base64 text. Browser developer tools display binary bodies as Base64, which is why the response looked like Base64 there. The first version read the body as text and rejected it; it now reads the raw bytes and uses them unchanged.

Accepted formats (all must yield bytes starting with `%PDF-`):
- the PDF file bytes as the body (observed);
- the Base64 text as the body, or a JSON string containing it, optionally with a `data:application/pdf;base64,` prefix or line breaks (the format in the original spec, kept).

Anything else is rejected without guessing a property name, and the error toast describes the structure received (field names, types and lengths, never values).

**Two requests per click:** for a cross-origin call with an `Authorization` header, the browser first sends an `OPTIONS` CORS preflight with no response body, then the real `GET`. The portal itself sends one GET per click (verified on the stub: OPTIONS + GET reach the server). In the browser's Network tab, the Method/Type column shows which request is the preflight.

### Behaviour
- **Preview** opens a new tab in the click (so pop-up blockers allow it). The tab has no opener, shows "Loading e-card…", then loads the PDF's object URL. The URL is revoked after 60 seconds. If the call fails the tab is closed. If pop-ups are blocked, a warning suggests Download.
- **Download E-card** saves `E-card_<ecardId without .pdf>.pdf`. The object URL is revoked after one second.
- Each button has its own busy state ("Opening" / "Downloading"), and both of that member's buttons are disabled while a call runs; other rows stay usable.
- Errors: HTTP errors use the central safe message (no server detail). HTTP 401 goes through the central sign-out. Invalid Base64, non-PDF content, an empty body and an unexpected structure each have their own message.

### Tests run (local stub; not the real backend)
| Scenario | Result |
|---|---|
| Open E-cards; search | 0 download calls |
| Row with cardId | View E-Card, Preview, Download E-card. A row without cardId has the buttons disabled; 0 calls |
| Download (raw Base64) | `GET ?ecardId=GHNAHYD123123123.pdf`, `Accept: */*`, Bearer, no body. Saved as `E-card_GHNAHYD123123123.pdf`; file starts with `%PDF-1.4`; success toast |
| Preview | new tab with no opener navigates to the `blob:` PDF; served from cache (0 new calls) |
| Binary PDF body (`application/pdf`, with non-UTF-8 bytes like a real PDF) | downloaded; saved file byte-identical to the server's |
| One click | server receives OPTIONS (preflight) + one GET |
| JSON string body; data-URL + CRLF body; another member | downloaded, each with its own ecardId |
| JSON object body | rejected: `JSON { status: string(7), data: string(800), fileName: string(13) }` |
| Invalid Base64; Base64 of non-PDF; empty body | specific error, no file |
| HTTP 500 | safe message (no stack trace); clicking again sends a new request |
| Slow response + second click | "Downloading", both buttons disabled, 1 request |
| Preview failure | tab closed, error toast |
| Drawer | searched member's card with Preview / Download (cached, 0 new calls) |
| HTTP 401 | sign-out, "Your session has expired" |
| Re-login | cache cleared (new request) |
| Mobile 390px | no overflow |
| Console | no errors; no Base64, Bearer or token text logged |

### Not confirmed: backend team
1. Confirm that `downloadEcard` always returns the PDF file itself (`application/pdf`), as observed, and not Base64 as the spec said.
2. Whether `ecardId` is always `<GH card ID>.pdf` for every insurer and policy.
3. The familyEcard response: member list, primary-insured flag, relationship, and each member's ecardId (still needed to show and download other members' cards).
4. What an unknown or missing ecardId returns (HTTP status and body).
