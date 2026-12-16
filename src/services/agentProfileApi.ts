/*
 * Agent profile (agent, API mode) and the login screen's account lookup. All paths under {base}/agentServices.
 *
 *   POST fetchAgentProfile          { userName, agentId? }                     profile + underwriter mappings
 *   POST agentEmailUpdate           profile details with the new emailId       { Status, Message }
 *   POST agentMobileUpdate          profile details with the new mobileNo
 *   POST agentNotificationUpdate    profile details with the new notificationFlag
 *   POST agentIRDACodeUpdate        profile details with the new irdaCode
 *   POST editAgentTagToInsurer      { agentId, uwid, uwAgentCode, uwActiveStatus, uwMapId }
 *   GET  underwriters?policyStr=-1  full underwriter master (shared loader with hospital search)
 *   GET  forgotPassword?username=   account lookup; sent WITHOUT a token (the user is not signed in)
 *
 * Passwords: `passWord` is never sent, never stored in UI state and never shown. The Swagger placeholder
 * values ("string", 0) of the samples are never sent.
 */
import { ApiError, apiRequest } from './http';
import { underwritersLoader } from './hospitalsApi';
import { createKeyedLoader } from '../lib/keyedLoader';

export const PROFILE_PATHS = {
  fetch: '/agentServices/fetchAgentProfile',
  email: '/agentServices/agentEmailUpdate',
  mobile: '/agentServices/agentMobileUpdate',
  notification: '/agentServices/agentNotificationUpdate',
  irda: '/agentServices/agentIRDACodeUpdate',
  tagInsurer: '/agentServices/editAgentTagToInsurer',
  forgotPassword: '/agentServices/forgotPassword',
} as const;

export interface ApiResponse<T> { status: string; message: string; data: T }
export interface UpdateApiResponse { Status: string; Message: string }

/** Profile details as the API returns them. passWord is part of the contract but is dropped on read. */
export interface AgentProfileDetails {
  agentId: number; irdaCode: string | null; mobileNo: string | null; displayName: string | null; notificationFlag: string | null;
  emailId: string | null; passWord?: string | null; name: string | null; userName: string | null; wishToUpdateExisitngValue: boolean | null;
}
export interface AgentUnderwriterMapping { uwid: number | string | null; uwAgentCode: string | null; underwriterName: string | null; uwActiveStatus: number | string | null; uwMapId: number | null }
export interface AgentProfile { agentProfileDetails: AgentProfileDetails; agentUWMapping: AgentUnderwriterMapping[]; userName: string | null; agentId: number }
export interface ForgotPasswordRecord { userId: string; emailId: string }

/** What the screen keeps: the details without passWord. */
export type ProfileDetails = Omit<AgentProfileDetails, 'passWord'>;
export interface ProfileView { details: ProfileDetails; mappings: AgentUnderwriterMapping[] }

/** fetchAgentProfile request. agentId is sent only when known (the login response does not include it). */
export interface FetchAgentProfileRequest { userName: string; agentId?: number }

/** Profile update request: every non-password detail field (current values), with one field changed. */
export type AgentProfileUpdateRequest = ProfileDetails;
export interface EditAgentTagRequest { agentId: string; uwid: string; uwAgentCode: string; uwActiveStatus: string; uwMapId: number }

/**
 * Sent as in every update sample (`true`). Its meaning has not been confirmed by the backend.
 * (The API spells the field "wishToUpdateExisitngValue".)
 */
export const WISH_TO_UPDATE_EXISTING_VALUE = true;

const str = (x: unknown): string | null => (typeof x === 'string' ? x : typeof x === 'number' && Number.isFinite(x) ? String(x) : null);
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

function toDetails(d: Record<string, unknown>): ProfileDetails {
  const id = typeof d.agentId === 'number' ? d.agentId : Number(d.agentId);
  return {
    agentId: Number.isFinite(id) ? id : 0, irdaCode: str(d.irdaCode), mobileNo: str(d.mobileNo), displayName: str(d.displayName),
    notificationFlag: str(d.notificationFlag), emailId: str(d.emailId), name: str(d.name), userName: str(d.userName),
    wishToUpdateExisitngValue: typeof d.wishToUpdateExisitngValue === 'boolean' ? d.wishToUpdateExisitngValue : null,
  }; // passWord is deliberately not copied
}

export async function fetchAgentProfile(req: FetchAgentProfileRequest): Promise<ProfileView> {
  const res = await apiRequest<unknown>('POST', PROFILE_PATHS.fetch, { body: req, accept: '*/*' });
  const r = isObj(res) ? res : null;
  const msg = r && typeof r.message === 'string' && r.message.trim() ? r.message : '';
  if (!r || r.status !== 'SUCCESS') throw new ApiError(200, msg || 'Your profile could not be loaded. Please try again.', null);
  const ap = isObj(r.data) && isObj(r.data.agentProfile) ? r.data.agentProfile : null;
  if (!ap || !isObj(ap.agentProfileDetails)) throw new ApiError(200, 'The server returned your profile in an unexpected format. Please try again later.', null);
  const mappings = Array.isArray(ap.agentUWMapping) ? ap.agentUWMapping.filter(isObj).map(m => ({
    uwid: typeof m.uwid === 'number' || typeof m.uwid === 'string' ? m.uwid : null, uwAgentCode: str(m.uwAgentCode), underwriterName: str(m.underwriterName),
    uwActiveStatus: typeof m.uwActiveStatus === 'number' || typeof m.uwActiveStatus === 'string' ? m.uwActiveStatus : null,
    uwMapId: typeof m.uwMapId === 'number' ? m.uwMapId : Number.isFinite(Number(m.uwMapId)) && m.uwMapId !== null && m.uwMapId !== '' ? Number(m.uwMapId) : null,
  })) : [];
  return { details: toDetails(ap.agentProfileDetails), mappings };
}

/** Success only when the application-level Status is "1"; otherwise the backend Message is shown. */
async function postUpdate(path: string, body: unknown, what: string): Promise<string> {
  const res = await apiRequest<unknown>('POST', path, { body, accept: '*/*' });
  const r = isObj(res) ? res : null;
  const message = r && typeof r.Message === 'string' && r.Message.trim() ? r.Message.trim() : '';
  if (!r || String(r.Status ?? '').trim() !== '1') throw new ApiError(200, message || `The ${what} could not be updated. Please try again.`, null);
  return message || `${what[0].toUpperCase()}${what.slice(1)} updated.`;
}

/** Update body: the current details (no password), with exactly one field replaced. */
export const profileUpdateBody = (d: ProfileDetails, change: Partial<Pick<ProfileDetails, 'emailId' | 'mobileNo' | 'notificationFlag' | 'irdaCode'>>): AgentProfileUpdateRequest =>
  ({ ...d, wishToUpdateExisitngValue: WISH_TO_UPDATE_EXISTING_VALUE, ...change });

export const updateAgentEmail = (req: AgentProfileUpdateRequest) => postUpdate(PROFILE_PATHS.email, req, 'email address');
export const updateAgentMobile = (req: AgentProfileUpdateRequest) => postUpdate(PROFILE_PATHS.mobile, req, 'mobile number');
export const updateAgentNotification = (req: AgentProfileUpdateRequest) => postUpdate(PROFILE_PATHS.notification, req, 'notification setting');
export const updateAgentIRDACode = (req: AgentProfileUpdateRequest) => postUpdate(PROFILE_PATHS.irda, req, 'IRDA code');
export const editAgentTagToInsurer = (req: EditAgentTagRequest) => postUpdate(PROFILE_PATHS.tagInsurer, req, 'underwriter mapping');

/** Full underwriter master (policyStr=-1), cached for the session; shared with hospital search's loader. */
export const ALL_UNDERWRITERS = '-1';
export const fetchAllUnderwriters = () => underwritersLoader.load(ALL_UNDERWRITERS);

/**
 * The login response carries no agentId, so the first fetch sends userName only. The agentId the profile
 * returns (agentProfileDetails.agentId) is then remembered and sent with later fetches, matching the sample.
 */
const knownAgentId = new Map<string, number>();
export const fetchAgentProfileRequest = (userName: string): FetchAgentProfileRequest => {
  const id = knownAgentId.get(userName);
  return id ? { userName, agentId: id } : { userName };
};

/** Profile cache per username, so returning to the screen does not refetch. Cleared at sign-in and sign-out. */
export const profileLoader = createKeyedLoader((userName: string) => fetchAgentProfile(fetchAgentProfileRequest(userName)).then(p => {
  if (p.details.agentId > 0) knownAgentId.set(userName, p.details.agentId);
  return p;
}));
export const clearAgentProfile = () => { profileLoader.clear(); knownAgentId.clear(); };

/**
 * Account lookup for the login screen. Sent without a token (the user is not signed in). Returns the
 * backend message and the records exactly as returned; the screen decides what to reveal.
 */
export async function forgotPassword(username: string): Promise<{ message: string; records: ForgotPasswordRecord[] }> {
  const res = await apiRequest<unknown>('GET', PROFILE_PATHS.forgotPassword, { auth: false, query: { username }, accept: '*/*' });
  const r = isObj(res) ? res : null;
  const message = r && typeof r.message === 'string' && r.message.trim() ? r.message.trim() : '';
  if (!r || r.status !== 'SUCCESS') throw new ApiError(200, message || 'We could not look up that username. Please try again.', null);
  const records = Array.isArray(r.data) ? r.data.filter(isObj).map(x => ({ userId: str(x.userId) ?? '', emailId: str(x.emailId) ?? '' })) : [];
  return { message, records };
}
