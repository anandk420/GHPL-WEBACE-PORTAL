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
- All screens other than sign-in and the agent's Policy details (see section 2), including the dashboard figures.
- The My profile details. They show the prototype agent until a profile API is provided.

## 2. Agent Policies (Policy details): `POST {base}/agentServices/agentPolicies`
Screen: **Policy details** in the agent's sidebar (route `/policies`), when signed in through the login API. In mock mode, and for every other role, the existing Policy details screen is unchanged.

### Files
- `src/services/agentPolicies.ts` (new): `AgentPolicyRecord` type, `getAgentPolicies(agentCode, { force })`, the per-agent cache and `clearAgentPolicyCache()`, `policyFlagStatus`, `recordKeys`, `matchesSearch`.
- `src/features/policies/agentPolicy/AgentPolicyDetails.tsx` (new): page, record selector with local search, loading, empty and error states.
- `src/features/policies/agentPolicy/sections.tsx` (new): hero summary, Policy overview, Insured member, Premium and coverage, Insurer, TPA office.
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
- Records are kept exactly as returned (not mutated, merged or grouped); fields not in the sample stay on the object.
- Each record is shown on its own. With more than one, a selector lists them (50 at a time, "Show more"). Selection keys are `insuredPersonId` plus an occurrence number, so duplicate or missing IDs still select the right record.
- Local search (no API call) over `insuredName`, `customerId`, `ghplCardId`, `insuredPolicyNo`, `policyNumber`, `insuredPersonId`.
- `policyNumber` is shown as "Policy name" and `insuredPolicyNo` as "Policy number", per the spec.
- Status: `policyActiveFlag = 1` and `policyExpiredFlag = 0` gives Active; `0` and `1` gives Expired. Any other combination shows "Status not confirmed", with the raw flags in a tooltip.
- Nulls show "-" ("Not available" for Insured name); no name is built from other fields.
- Amounts use Indian grouping (₹15,00,000). Dates use DD-Mon-YYYY.
- Codes are shown as returned, with no mapping: `gender`, `relationCode`, `tpaState` ("34"), `planOpted`, `policyType`, `policyYear`, `policyRenewType`.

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

### Open questions for the backend team
1. Is the response always an array, also for errors? What does an invalid agent code return?
2. What do the `policyActiveFlag` and `policyExpiredFlag` combinations mean, other than 1/0 and 0/1?
3. Code lists for `gender`, `relationCode`, `tpaState`, `planOpted`, `policyType`, `policyYear`, `policyRenewType`, `renewalStatus`, `insuredDeadStatus`, so they can be shown as labels.
4. In the sample, `policyNumber` and `policyHolderName` hold the product name. Confirm that `policyNumber` is meant to be the policy name.
5. `agentCode` in the response ("AAAA123123") differs from the request ("ABC0010941"). Which is the agent's code?
6. How many records can one agent have? If thousands, server-side paging and search would be needed.
7. Is a record one insured member? Do several records with the same `policyId` mean members of one policy?

## 3. Room rent eligibility: `GET {mis base}/MISService/policyLimits?policyId=<id>`
Screen: the agent's Policy details (API mode). The **View Room Rent Eligibility** button is in the Policy overview header of every record shown, next to the status badge. The API is called only when the button is clicked, never on page load.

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
