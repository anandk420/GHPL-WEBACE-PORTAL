# Retail Agent portal: feature enhancements

Source: *Good_Health_Retail_Agent_Feature_Enhancement_Prompts.docx*. Pages are implemented in the order of that document.

## Data approach
This repository has no backend contract yet (`src/services/http.ts`: endpoints are added once the Spring Boot contract is confirmed). Every screen reads through `src/services/*`, which serves role-scoped data in mock mode. Enhancements follow the same rule:
- They use only fields that already exist in the data model (`src/data/types.ts`). No new business fields, counts or records are invented.
- A requirement that needs a field or endpoint the model does not have is not built. It is listed below as a backend dependency.

## Page plan

| # | Page | Spec | Existing code it extends |
|---|------|------|--------------------------|
| 1 | Dashboard | 1.2 My Action Centre, 1.3 Quick Actions | `features/dashboard/Dashboard.tsx` (`AgentHome`), `parts.tsx` (`QaGrid`) |
| 2 | Claims | 3.1 summary cards, 3.2 list fields and stale claims, 3.3 progress journey, 3.4 detail sections | `features/claims/Claims.tsx` (`ClaimSearch`), `ClaimDetail.tsx`, `services/claims.ts` |
| 3 | E-cards | 4.1 smart member search | `features/policies/Ecards.tsx` (`EcardSearch`) |
| 4 | Network hospitals | 5.1 smart search, 5.2 detail panel | `features/hospitals/Hospitals.tsx` |
| 5 | MIS reports | 6.1 to 6.4 | `features/mis/Mis.tsx` |
| 6 | Login | 7.1 to 7.6 | `app/Login.tsx`, `auth/session.tsx` |
| 7 | Policies | 8.1 to 8.4 | `features/policies/Policies.tsx` (`PolicySearch`) |

Spec 1.1 (Business Performance Overview) was supplied separately and is not in this document or the repository. The existing agent hero card is left unchanged.

## Page 1: Dashboard (done)

### My Action Centre (1.2)
`features/dashboard/ActionCentre.tsx` and `services/agent.ts`. The card sits directly below the business overview hero.

| Category | Built | Source |
|---|---|---|
| Claims needing documents | Yes | agent-scoped claims with status `Deficiency` |
| Claims with queries | Yes | agent-scoped claims with status `Query Raised` |
| Policies approaching expiry | Yes | Customers list, status `Renewal due` (the backend's own flag, so the app sets no expiry window of its own) |
| Policies awaiting approval | No | no policy-approval status exists for the agent's policies |
| Pending profile correction requests | No | no profile-correction request data exists |

How it behaves:
- **Opening a category:**
  - A category with exactly one claim opens that claim's existing detail route.
  - A category with several claims opens claim search with the status filter applied, shown as a chip the agent can clear.
  - Expiry opens Customers filtered to `Renewal due`.
- **Counts:** they use the same role scope as the destination lists, so the numbers match. They reload whenever data changes (for example after an approve or edit) and when the refresh button is pressed. The card header shows when the counts were loaded.
- **States:** the card shows loading, error with retry, and an empty state when nothing is pending. Categories the role cannot open (`allowed(menu)`) are hidden.
- **Not shown:** no priority is shown because there is no approved priority rule. No per-item "last updated" time is shown because claims carry only an intimation date.

### Quick Actions (1.3)
The existing `QaGrid` now takes 6 shortcuts:

| Shortcut | Opens | Focuses |
|---|---|---|
| Search policy | Policies | the search field |
| Download e-card | E-cards | the name field |
| Track claim | Claims | the Claim ID field |
| Find hospital | Network hospitals | none |
| MIS reports | MIS reports | none |
| Contact support | Help and support | none |

The focus request is a one-shot in-memory intent (`lib/persist.ts`). It is never put in the URL or in browser storage. Shortcuts the role cannot open are hidden, and every shortcut uses the existing `go()` navigation.

### Backend dependencies (page 1)
- An action-centre endpoint returning per-category counts for the signed-in agent, the single record reference when there is one, and a last-updated time per category.
- Policy approval status for agent-sourced policies.
- Profile correction requests and their status.
- An approved priority rule, if priority badges are wanted.

## Page 2: Claims (done)
All additions apply to the Retail Agent only. The other roles' claim search and claim details are unchanged.

### Summary cards (3.1)
The cards sit between the search form and the results.

- **Cards:** Total, Under process, Documents pending, Query raised, Approved, Rejected and Settled.
- **What is counted:** claims on active policies (`policy.active === 1`) that match the applied search filters and the new intimation date range ("Intimated from / to" under More filters).
- **Selecting a card:**
  - It adds a category filter on top of the existing filters and shows the list.
  - The selected card is highlighted, and a chip in the results header can clear it, as can "Clear card filter".
  - The Total card also limits the list to active policies, so the list always matches the card.
- **States:** the cards show loading, and an error state with retry. Zero is shown as 0.
- **Status mapping** (`CLAIM_CATS` in `services/claims.ts`, **please confirm**):

  | Card | Statuses counted |
  |---|---|
  | Under process | Claim Received, Under Process |
  | Documents pending | Deficiency |
  | Query raised | Query Raised |
  | Approved | Approved, Payment Initiated |
  | Rejected | Rejected |
  | Settled | Settled |

  A status not in this table is counted only in Total, and a note lists it.

### List fields (3.2)
- **Added columns:** Policy number, Approved amount ("Pending" before a decision) and Intimated date, all sortable where numeric or a date. They are also in the CSV export.
- **Already shown:** Claim ID, member and patient, hospital, claim type, claim amount and status.
- **Narrow screens:** the existing table already turns into stacked cards.
- **Not built:**
  - Last updated date.
  - Pending with.
  - Stale-claim highlighting, sorting and filtering, because there is no last-updated or ageing value and no approved threshold.

### Progress journey (3.3)
`features/claims/ClaimJourney.tsx` shows five stages: Claim intimated, Documents submitted, Under review, Approved / Rejected, Settled. It reuses the existing stepper styles.

Status mapping (`JOURNEY_MAP`, **please confirm**):

| Status | Stage it shows |
|---|---|
| Claim Received | Stage 1, current |
| Deficiency | Stage 2, action needed |
| Under Process | Stage 3, current |
| Query Raised | Stage 3, action needed |
| Approved | Stage 4 complete, shown as "Approved" |
| Payment Initiated | Stage 5, current |
| Settled | All stages complete |
| Rejected | Stage 4 shown as "Rejected"; stage 5 shown as "Not applicable" |

- Only stage 1 has a date (the intimation date). No other dates are shown.
- An unmapped status shows the raw status with a mapping-gap warning.

### Claim details (3.4)
The fields are grouped into five sections: Claim overview, Member details, Policy details (adds sum insured and validity), Hospital details and Financial details.

- **Financial rules:** approved, deductions and settled use the same rules as the existing MIS fields. Values that do not exist yet read "Awaiting decision", "Not applicable yet" or "Not settled".
- **Missing values:** a missing value reads "Not provided".
- **Kept as before:** the expense breakdown, documents, letters, communication, the route and the access check.
- **New Claim history card:** it shows only the intimation event and the current status.

### Backend dependencies (page 2)
- **Claim list fields:**
  - last updated date/time
  - pending with (Hospital / Insurer / TPA / Member)
  - an ageing value, or an approved stale-claim threshold
- **Claim history:** a status history with a date and description per stage.
- **Member and hospital details:**
  - member contact number
  - hospital address on the claim
- **Server-side filtering and counts:** for real data volumes, a claim-search date range parameter and server-side summary counts.
- **Business confirmation:** the card and journey status mappings above.

## Page 3: E-cards (done)
`AgentEcardSearch` in `features/policies/Ecards.tsx` is shown for the Retail Agent only. Other roles keep the original three-field search.

- **Search box:** one "Member" box accepts any of these without choosing a search type: member name, employee ID, member ID (`ipid`), e-card ID (GH card ID) or policy number.
  - The existing search contract takes one identifier per request, so there is one box. More than one identifier cannot be entered, so no unsupported request is possible.
  - The results show which field matched.
- **Filters:** Policy (existing), Insurer, Policy status (Active / Expired / Upcoming) and Policy holder. They refine the identifier search and show as chips.
- **Policy status rule** (`policyStatus` in `services/scope.ts`):
  - Upcoming means the start date is after today.
  - Otherwise the policy's own `expired` / `active` flags are used.
- **States:** validation (at least 2 characters), loading, an error with retry, a "no members found" state, and Clear. The search is kept when you navigate away and back.
- **Kept as before:** the family-members drawer and the e-card download actions.

### Backend dependencies (page 3)
- Mobile number on the member record, and a search parameter for it. **Mobile number search is not built.**
- A combined identifier-plus-filter search endpoint. Filters currently refine results on the client side.

## Page 4: Network hospitals (done)
These changes apply to the Retail Agent only. Other roles keep the required State and City search.

### Smart search (5.1)
- **Search fields:** State (City optional), a new PIN code field (6 digits, matched exactly, no city needed) or hospital name (full or partial, at least 3 letters). Any one is enough, and they can be combined. A clear message is shown when none is given.
- **Insurer:** the insurer selector is kept. A hint explains that insurer-specific network and cashless status is not available yet, so results list every hospital in the directory.
- **Not built (no data):**
  - Nearby hospitals and the distance filter: the hospital records have no coordinates, so the browser location prompt is not shown either.
  - Speciality, hospital type and cashless filters.

### Hospital profile panel (5.2)
The agent's Details drawer shows:
- **Basic information:** name, code, full address with PIN, zone, location class and beds.
- **Contact details:** phone numbers as `tel:` links, email as a `mailto:` link, plus website and fax.
- **Location:** a Get directions link.
- **Network and cashless information:** the status for the selected insurer reads "not known", which is kept distinct from "not in network". It also says that being in the directory does not guarantee cashless approval.

Sections with no data are omitted. Specialities, facilities, emergency services and working hours are listed as not available.

### Backend dependencies (page 4)
- **Hospital-to-insurer network mapping:** network status per insurer, plus cashless availability per insurer.
- **Hospital attributes:**
  - hospital type
  - specialities and facilities
  - emergency availability and contact
  - working hours
- **Location data:** hospital latitude and longitude, plus a nearby search (lat, long, radius 5, 10, 25 or 50 km) for Nearby and Distance.
- **Search endpoint:** PIN-code and name-only parameters on the hospital search endpoint (in mock mode, filtering happens on the client side).

## Page 5: MIS reports (done)
The Retail Agent gets a new **Overview** tab, which is the default for the agent. The Claims report and Communication log tabs keep working as before, and other roles are unchanged. Logic is in `services/mis.ts`; the overview and report views are in `features/mis/AgentMis.tsx`.

### Interactive overview (6.1, 6.4)
Every figure is computed from the same records its drill-down shows.

| Figure | Data | Drill-down |
|---|---|---|
| Active policies | the policy's `active` / `expired` flags, `policyStatus` | the policy report filtered to Active |
| Pending claims | statuses Claim Received, Under Process, Query Raised, Deficiency | the existing Claims report with those statuses, covering every intimation date up to today. A "Report: Pending claims" chip keeps the context visible |
| Renewals due | Customers with status `Renewal due` | the renewals report, with "Open in Customers" when the role can open Customers |
| Members covered | role-scoped members | the members report, filterable by policy |
| Net premium by insurer | the policy `net` field | the policy-level breakdown for the chosen insurer |

### Report categories (6.2)
These categories are shown, each with a short description: Policy reports, Premium reports, Member reports and Claims reports.

- The Claims category entries (claim status, settlement, rejection, pending) open the existing Claims report with the matching statuses, so no duplicate report is created.
- Each report view shows its context, can be filtered (status, insurer or policy) and has an export that is permission-checked. The export file ends with the applied filter and the export time.
- **Not shown (no data):**
  - Policy issuance, premium collection and premium outstanding.
  - Additions and deletions: there is no member status or change date.
  - All E-card reports.
  - Agent-wise business and monthly production.

### Advanced filters (6.3), on the Claims report
- **Period presets:** Today, This week (starting Monday), This month, Last month and Custom. Presets are worked out from the app's configured "today".
- **New filters:** Insurer, Policy type and Policy status. Claim status (multi-select) and Reset already existed.
- **Active filters:** shown as chips in the results header.
- **Saved filters:** save under a name, apply, update and delete.
  - There is no server-side store yet, so they live in this browser's localStorage under the user's code.
  - Only filter dimensions are saved. Claim ID, mobile, email and report data are never saved.
  - A saved preset re-applies as a relative range.
- **Not built:** Agent / sub-agent, City, State and Branch filters, because the data has no such dimensions for the agent portfolio.

### Backend dependencies (page 5)
- **Saved filters:** a server-side store (create, list, update, delete per user), to replace the browser storage.
- **Missing reports:**
  - premium collection and outstanding
  - policy issuance dates
  - member additions and deletions with dates
  - e-card generation status
  - agent and sub-agent hierarchy
  - production by month
  - branch, city and state dimensions
- **Server-side work:** report aggregation and filtering endpoints. Filters currently run on the client side.
- **Business confirmation:** the definitions of "pending claim" (the statuses above) and "premium" (policy `net`).

## Page 6: Login (done)
The sign-in page is shared by every role, so these changes apply to all users.

### Built
- **Remember mobile number:**
  - It is opt-in and off by default.
  - Only the mobile number is kept, in localStorage (`gh-remember-id`), and only after a successful sign-in. Unticking it removes the stored number.
  - The password is never stored.
  - **Please confirm that security policy allows this.**
- **Show / hide password:** the control now reports its state (`aria-pressed`, plus a title).
- **Caps Lock warning:** shown while the password field has focus and Caps Lock is on.
- **Generic error:** an unrecognised number now shows "The mobile number or password is incorrect". It replaces "No account is registered with this mobile number", which revealed whether the account exists.
- **One request at a time:** while signing in, the button reads "Signing in", is disabled and is `aria-busy`, and further submits are ignored. Enter still submits, and the labels are unchanged.
- **User assistance (7.5):**
  - "Help signing in" opens sign-in instructions plus support contact details, with phone and email links.
  - The contact details now come from `config/support.ts`, shared with Help and support.
  - "Forgot password?" explains that online reset is not available yet and gives the support contact.
- **Service notice:** set `VITE_LOGIN_NOTICE` (and `VITE_LOGIN_NOTICE_LEVEL=warn` if needed) per deployment. Nothing is shown when it is unset.

### Not built (no authentication or OTP API exists, and it is not simulated)
- **7.2 forgot password with OTP:** request, verify, resend countdown and expiry, new password with confirmation and strength meter, plus the expired, invalid and used OTP states.
- **7.3 account security:** lockout, CAPTCHA, rate-limit handling and session invalidation. These must be enforced by the backend; the frontend only renders its responses.
- **7.4 login activity:** last successful login, new-device and suspicious-login alerts.

### Backend dependencies (page 6)
- **Login endpoint:** the real login endpoint and its error contract, with distinct codes for invalid credentials (generic), locked (with unlock time and instructions), CAPTCHA required (with challenge) and rate limited (with retry-after).
- **Password recovery:**
  - OTP request and verify endpoints, returning the OTP length, expiry and resend policy.
  - Reset-password endpoint and the password policy (rules for the strength indicator and validation).
- **Login activity and security:**
  - last successful login timestamp
  - new-device and suspicious-login notifications
  - session list and invalidation
- **Security sign-off:** confirmation from security that remembering the mobile number is allowed.

## Page 7: Policies (done)
These changes apply to the Retail Agent only. Other roles keep the original search and the "Export list" button. Logic is in `services/policies.ts`.

### Expiry intelligence (8.1)
- **Tiles:** expiring in 0 to 7, 8 to 15, 16 to 30 and 31 to 60 days, plus Already expired. They are based on the policy end date counted from the app's "today".
- **Window rule:**
  - The windows are **exclusive**: each policy is counted in one window only, and the tiles print the exact day ranges.
  - The spec leaves cumulative versus exclusive to the business. **Please confirm**; it is one constant (`EXPIRY_BUCKETS`) to change.
- **Expired:** the policy's `expired` flag or an end date before today. It is kept apart from the upcoming windows.
- **Selecting a tile:** it filters the policy list on top of the existing selectors. "Clear expiry filter" and an empty-window message are included.
- **Not built:** renewal follow-up completed and pending, because follow-up state is not tracked.
- **Current data:** the agent's policies end in 2027, so every tile currently shows 0. The window boundaries were checked separately (days -1, 0, 7, 8, 15, 16, 30, 31, 60 and 61 each land in exactly one window or none).

### Member coverage summary (8.2)
A new "Members and coverage" section inside each policy card shows:
- **Counts:** insured members, primary insured (relationship `SELF`, as returned) and dependants.
- **Relationship split:** a chip per relationship.
- **Member table:** each row has E-card and Claims actions.
  - **E-card** opens E-cards showing that member, with the policy kept.
  - **Claims** opens Claims searched by the member's GH card and policy.
- **Scope:** only the agent's role-scoped member records are used.
- **Not built:** active and inactive members, unavailable e-cards, and recently added or removed members. There is no member status, no e-card status and no removal date.

### Export improvements (8.3)
An export scope selector next to Export offers:

| Scope | What it contains |
|---|---|
| Policies in view | the current filters |
| Selected policies | only ticked policies; disabled when none are ticked |
| With member summary | one row per member, with authorised member fields only |
| Expiring within 60 days | each policy's day count and window |

- Every file ends with the scope, the applied filters and the export date.
- The existing CSV preview and download step is reused, so nothing reports success before the file is produced.
- **Not built:** the renewal follow-up report (no follow-up data) and background export (no server export).

### Policy activity dashboard (8.4): proposed, not built
The spec asks for the metrics to be confirmed first. These can be computed from existing policy data:
1. **Active policies:** count by status (Active, Expired, Upcoming), using the `active` / `expired` flags and the start date.
2. **Sum insured in force:** the total `si` of active policies.
3. **Net premium in force:** the total `net` of active policies, split by insurer.
4. **Lives covered:** the total `lives` of active policies.
5. **Policies by type:** count by `ptype` (Floater, Super top-up and so on).

Each would filter the policy list when selected. None repeats the 8.1 expiry tiles. **Awaiting approval.**

### Backend dependencies (page 7)
- **Renewal follow-up:** status (pending or completed, with date and owner) per policy.
- **Member records:**
  - member status (active or inactive)
  - e-card availability
  - addition and removal dates
- **Server-side export:** export with progress, for large exports.
- **Business confirmation:**
  - exclusive versus cumulative expiry windows
  - the 8.4 metrics
