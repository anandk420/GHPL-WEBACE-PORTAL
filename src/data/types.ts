export type RoleId = 'insured' | 'agent' | 'emp' | 'hr' | 'provider' | 'insurer' | 'broker' | 'admin';
export type Right = 'access' | 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export';

export interface Role { id: RoleId; label: string; icon: string; mobile: string; desc: string }
/** `id` is the backend username when signed in through the login API. */
export interface User { name: string; org: string; code: string; id?: string }
export interface MenuItem { id: string; l: string; i: string; g: string; p?: string; r: Right[] }
/** role -> menuId -> granted rights. Roles created in the admin screen use string ids. */
export type Perms = Record<string, Record<string, Right[]>>;

export interface RoomRent { id: string; type: string; siPer: string; siValue: number | null }
export interface Policy {
  id: number; name: string; holder: string; no: string; from: string; to: string; incep: string;
  si: number; bonus: number; basic: number | null; premium: number; net: number; withTax: number;
  lives: number; initial: number; group: string; uin: string; insurer: string; uwId: number; uwCode: string;
  active: number; expired: number; renew: number; ptype: string; pyear: string; plan: string; subtype: number;
  room: RoomRent[];
}
export interface Tpa { id: number; office: string; a1: string; a2: string; city: string; state: string; pin: string; phone: string; fax: string; head: string; ops: string | null }

export interface Member {
  ipid: string; insuredName: string; age: string; gender: string; empId: string | null; cardId: string;
  familyId: string; dob: string; doj: string; dol: string; policyHolderName: string; policyFrom: string;
  policyTo: string; policyNo: string; relationCode: string; relationship: string; grade: string | null;
  plantName: string | null; currentPolicyId: string;
}

export type ClaimStatus = 'Claim Received' | 'Under Process' | 'Query Raised' | 'Deficiency' | 'Approved' | 'Payment Initiated' | 'Settled' | 'Rejected';
export interface Claim {
  ccn: string; ccno: string; claimType: string; disease: string; patientName: string; patientCardId?: string;
  selfName: string; selfCardId?: string; relation: string; createdDate: string; hospitalName: string;
  hosCityName: string; hospFrom: string; hospTo: string; stateDesc: ClaimStatus; policyNo: string;
  policyHolderName: string; claimReqAmt: number; authAmt: number; pid: number; statusId: string;
}

export interface State { id: string; name: string }
export interface Hospital {
  id: string; code: string; name: string; a1: string; a2: string | null; stateId: string; city: string; pin: string;
  zone: string; loc: string; beds: string; pre: string; q: string; em: string; web: string | null; fax: string | null; ph: string[];
}

/** [key, label, numeric?] */
export type ListCol = [string, string, (1 | undefined)?];
export interface ListDef {
  title: string; sub: string; cols: ListCol[]; rows: (string | number)[][];
  create?: string; approve?: boolean; del?: boolean; edit?: boolean;
}
export type ListRow = Record<string, string | number>;
export interface Notif { t: string; s: string; u: number }
