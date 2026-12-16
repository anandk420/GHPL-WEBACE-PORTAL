/*
 * Agent profile updates (agent, API mode). All paths under {base}/agentServices.
 *
 * The profile is displayed from the Login API response kept in the session; fetchAgentProfile is NOT called
 * (project owner's instruction). Only the update APIs are used, each when the agent saves its field:
 *
 *   POST agentEmailUpdate           profile body with the new emailId            { Status, Message }
 *   POST agentMobileUpdate          profile body with the new mobileNo
 *   POST agentNotificationUpdate    profile body with the new notificationFlag
 *   POST agentIRDACodeUpdate        profile body with the new irdaCode
 *   POST editAgentTagToInsurer      { agentId, uwid, uwAgentCode, uwActiveStatus, uwMapId }  (no data source yet)
 *
 * Update body values come from the login response (project owner's mapping):
 *   agentId = permittedPolicy (sent as received, a string), emailId = username (or the email saved this
 *   session), mobileNo = mobileNumber, name = name, userName = username. irdaCode and notificationFlag are
 *   sent only once saved in this session; the login response has no such fields, nor displayName, so those
 *   are omitted rather than guessed. passWord is never sent and Swagger placeholder values are never sent.
 */
import { ApiError, apiRequest } from './http';
import type { AuthSession } from './auth';

export const PROFILE_PATHS = {
  email: '/agentServices/agentEmailUpdate',
  mobile: '/agentServices/agentMobileUpdate',
  notification: '/agentServices/agentNotificationUpdate',
  irda: '/agentServices/agentIRDACodeUpdate',
  tagInsurer: '/agentServices/editAgentTagToInsurer',
} as const;

export interface UpdateApiResponse { Status: string; Message: string }

/** The agent's profile as known to the portal: login values, overlaid by values saved this session. */
export interface AgentProfileView {
  /** Login `permittedPolicy`, used as the agentId of the update APIs. */
  agentId: string | null;
  name: string | null;
  userName: string | null;
  emailId: string | null;
  mobileNo: string | null;
  uwName: string | null;
  irdaCode: string | null;
  notificationFlag: string | null;
}
export type EditableProfileField = 'emailId' | 'mobileNo' | 'irdaCode' | 'notificationFlag';

const clean = (x: string | null | undefined) => (typeof x === 'string' && x.trim() ? x.trim() : null);

export function profileFromLogin(user: AuthSession['user'] | null): AgentProfileView {
  const up = user?.profileUpdates ?? {};
  return {
    agentId: clean(user?.permittedPolicy), name: clean(user?.name), userName: clean(user?.username),
    emailId: clean(up.emailId) ?? clean(user?.username), mobileNo: clean(up.mobileNo) ?? clean(user?.mobileNumber),
    uwName: clean(user?.uwName), irdaCode: clean(up.irdaCode), notificationFlag: clean(up.notificationFlag),
  };
}

/** Profile update request. Fields with no known value are omitted; passWord and displayName are never sent. */
export interface AgentProfileUpdateRequest {
  agentId: string;
  irdaCode?: string; mobileNo?: string; notificationFlag?: string; emailId?: string; name?: string; userName?: string;
  wishToUpdateExisitngValue: boolean;
}

/**
 * Sent as in every update sample (`true`). Its meaning has not been confirmed by the backend.
 * (The API spells the field "wishToUpdateExisitngValue".)
 */
export const WISH_TO_UPDATE_EXISTING_VALUE = true;

/** Update body: the known current values, with exactly one field replaced. Null when there is no agentId. */
export function profileUpdateBody(p: AgentProfileView, field: EditableProfileField, value: string): AgentProfileUpdateRequest | null {
  if (!p.agentId) return null;
  const body: AgentProfileUpdateRequest = { agentId: p.agentId, wishToUpdateExisitngValue: WISH_TO_UPDATE_EXISTING_VALUE };
  for (const k of ['irdaCode', 'mobileNo', 'notificationFlag', 'emailId', 'name', 'userName'] as const) {
    const v = p[k];
    if (v !== null) body[k] = v;
  }
  body[field] = value;
  return body;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Success only when the application-level Status is "1"; otherwise the backend Message is shown. */
async function postUpdate(path: string, body: unknown, what: string): Promise<string> {
  const res = await apiRequest<unknown>('POST', path, { body, accept: '*/*' });
  const r = isObj(res) ? res : null;
  const message = r && typeof r.Message === 'string' && r.Message.trim() ? r.Message.trim() : '';
  if (!r || String(r.Status ?? '').trim() !== '1') throw new ApiError(200, message || `The ${what} could not be updated. Please try again.`, null);
  return message || `${what[0].toUpperCase()}${what.slice(1)} updated.`;
}

export const updateAgentEmail = (req: AgentProfileUpdateRequest) => postUpdate(PROFILE_PATHS.email, req, 'email address');
export const updateAgentMobile = (req: AgentProfileUpdateRequest) => postUpdate(PROFILE_PATHS.mobile, req, 'mobile number');
export const updateAgentNotification = (req: AgentProfileUpdateRequest) => postUpdate(PROFILE_PATHS.notification, req, 'notification setting');
export const updateAgentIRDACode = (req: AgentProfileUpdateRequest) => postUpdate(PROFILE_PATHS.irda, req, 'IRDA code');

/**
 * Underwriter mapping edit. Not used by the screen yet: it needs each mapping's uwMapId, uwid, uwAgentCode and
 * status, which the login response does not contain (they came from fetchAgentProfile, which is no longer called).
 */
export interface EditAgentTagRequest { agentId: string; uwid: string; uwAgentCode: string; uwActiveStatus: string; uwMapId: number }
export const editAgentTagToInsurer = (req: EditAgentTagRequest) => postUpdate(PROFILE_PATHS.tagInsurer, req, 'underwriter mapping');
