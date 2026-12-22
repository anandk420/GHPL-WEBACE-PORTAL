/*
 * Network hospital search (agent, API mode).
 *   GET {base}/agentServices/underwriters?policyStr=<IDs joined with "|">   Insurer dropdown
 *   GET {base}/api/states                                                   State dropdown
 *   GET {base}/api/cities?stateId=<id>                                      City dropdown
 *   GET {base}/api/hospitalNetwork?stateId=&city=&hospitalName=              Results
 * All through the central client (Bearer token, 401 handling, URLSearchParams encoding, so "|" becomes %7C).
 * The hospital API has no insurer parameter, so the insurer choice is never sent to it.
 */
import { createKeyedLoader } from '../lib/keyedLoader';
import { ApiError, apiRequest } from './http';

export interface ApiResponse<T> { status: string; message: string; data: T }

export interface Underwriter { uwId: string; uwName: string }
export interface StateOption { stateId: string; stateName: string }
export interface CityOption { cityId: string; city: string }

/** One hospital, with every field of the sample response (exact names). Unlisted fields stay accessible. */
export interface Hospital {
  id: string; irdarefno: string | null; ghplrefid: string | null; abrefid: string | null; satrefid: string | null;
  retnicrefid: string | null; retniarefid: string | null; retoicrefid: string | null; retnavrefid: string | null; retuicrefid: string | null;
  hospitalcode: string | null; hospitalname: string | null; address1: string | null; address2: string | null;
  stateid: string | null; state: string | null; cityid: string | null; city: string | null; landmark: string | null; district: string | null;
  pincode: string | null; hospzone: string | null; locationclass: string | null; stdisdcode: string | null;
  hospitalno1: string | null; hospitalno2: string | null; hospitalno3: string | null; faxno1: string | null; faxno2: string | null;
  preauthemailid: string | null; preauthmobile: string | null; queryemailid: string | null; querymobile: string | null;
  settlementemailid: string | null; settlementmobile: string | null; emailid1: string | null; emailid2: string | null; website: string | null;
  hospclass: string | null; bankname: string | null; accountnumber: string | null; bankbranch: string | null; ifsc: string | null;
  micr: string | null; accounttype: string | null; chequeinfavourname: string | null; panno: string | null; tanno: string | null;
  cwissno: string | null; genisisno: string | null; oicno: string | null; uicno: string | null; tarriff: string | null; discount: string | null;
  ipdiscount: string | null; opdiscount: string | null; packagesdiscount: string | null; nspCategories: string | null; nspSpecialities: string | null;
  noofbeds: string | null; serviceTaxNo: string | null; isPpn: string | null; hospCat: string | null; latitude: string | null; longitude: string | null;
  [field: string]: unknown;
}

export interface HospitalSearchParams { stateId: string; city: string; hospitalName: string }

/**
 * Whether Hospital Name must be entered. The contract does not say whether an empty value is accepted
 * (the sample sends "a"), so it stays required until the backend confirms otherwise.
 */
export const HOSPITAL_NAME_REQUIRED = true;

async function getList<T>(path: string, query: Record<string, string> | undefined, what: string): Promise<T[]> {
  const res = await apiRequest<{ status?: unknown; message?: unknown; data?: unknown } | null>('GET', path, { query, accept: '*/*' });
  const msg = res && typeof res.message === 'string' && res.message.trim() ? res.message : '';
  if (!res || res.status !== 'SUCCESS') throw new ApiError(200, msg || `${what} could not be loaded. Please try again.`, res);
  if (!Array.isArray(res.data)) throw new ApiError(200, `The server returned ${what.toLowerCase()} in an unexpected format. Please try again later.`, res);
  return res.data.filter((r): r is T => !!r && typeof r === 'object' && !Array.isArray(r));
}

/** Field as a trimmed non-empty string, else null (ids may arrive as numbers). */
const str = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : typeof x === 'number' && Number.isFinite(x) ? String(x) : null);

/** Options with a usable value and label, first occurrence of each value kept, in the order returned. */
function options<T>(rows: T[], value: (r: T) => unknown, label: (r: T) => unknown) {
  const seen = new Set<string>();
  const out: { value: string; label: string }[] = [];
  for (const r of rows) {
    const v = str(value(r)), l = str(label(r));
    if (!v || !l || seen.has(v)) continue;
    seen.add(v); out.push({ value: v, label: l });
  }
  return out;
}
export type Opt = { value: string; label: string };

export const getUnderwriters = (policyStr: string) =>
  getList<Underwriter>('/agentServices/underwriters', { policyStr }, 'Insurers').then(r => options(r, x => x.uwId, x => x.uwName));
export const getStates = () => getList<StateOption>('/api/states', undefined, 'States').then(r => options(r, x => x.stateId, x => x.stateName));
export const getCities = (stateId: string) =>
  getList<CityOption>('/api/cities', { stateId }, 'Cities').then(r => options(r, x => x.cityId, x => x.city));
export const searchHospitals = (p: HospitalSearchParams) =>
  getList<Hospital>('/api/hospitalNetwork', { stateId: p.stateId, city: p.city, hospitalName: p.hospitalName }, 'Hospitals');

/** Master data cached for the signed-in session (keys: policyStr, 'all', stateId). */
export const underwritersLoader = createKeyedLoader(getUnderwriters);
export const statesLoader = createKeyedLoader((_: 'all') => getStates());
export const citiesLoader = createKeyedLoader(getCities);
export const clearHospitalMasters = () => { underwritersLoader.clear(); statesLoader.clear(); citiesLoader.clear(); };
