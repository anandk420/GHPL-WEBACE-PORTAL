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
- All screens other than sign-in, including the dashboard figures.
- The My profile details. They show the prototype agent until a profile API is provided.
