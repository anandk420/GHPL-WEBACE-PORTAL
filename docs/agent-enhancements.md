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
