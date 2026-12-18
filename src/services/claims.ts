/* Claim-derived records, ported from prototype/screens1.js, dash.js and screens2.js. */
import { CLAIMS, HEADS, MEMBERS } from '../data/mock';
import type { Claim, ClaimStatus, Member, Policy } from '../data/types';
import { claimsFor, pol } from './scope';
import { call } from './http';
import { notify } from './store';

/* ---- tracker (dash.js) ---- */
export const STEPS = ['Intimated', 'Documents checked', 'Approved', 'Payment'];
export const stepIdx = (st: ClaimStatus) =>
  ({ 'Claim Received': 0, 'Under Process': 1, 'Query Raised': 1, Deficiency: 1, Approved: 2, 'Payment Initiated': 3, Settled: 4, Rejected: 1 } as Record<string, number>)[st] ?? 0;
export const stText = (st: ClaimStatus) =>
  ({
    'Claim Received': 'We have received your claim.', 'Under Process': 'Being reviewed by our claims team.',
    'Query Raised': 'We need a clarification from you.', Deficiency: 'Some documents are missing.',
    Approved: 'Approved. Payment will start soon.', 'Payment Initiated': 'Payment is on its way.',
    Settled: 'Paid and closed.', Rejected: 'Not payable under policy terms.',
  } as Record<string, string>)[st] || st;
export const needsAct = (st: ClaimStatus) => st === 'Query Raised' || st === 'Deficiency';
export const isClosed = (st: ClaimStatus) => st === 'Settled' || st === 'Rejected';

/* ---- claim detail ---- */
export interface Head { headName: string; id: number; rq: number; rc: number; ded: number; paid: number }
export interface ClaimDetail extends Claim { policy: Policy; patient: Partial<Member>; self: Partial<Member>; age?: string; heads: Head[]; intim: string }

export function claimDetail(c: Claim): ClaimDetail {
  const m = MEMBERS.find(x => x.cardId === c.patientCardId) || {};
  const s = MEMBERS.find(x => x.cardId === c.selfCardId) || {};
  const w = [0.25, 0.15, 0.12, 0.18, 0.2, 0.1], rec = c.authAmt ? c.authAmt / c.claimReqAmt : 0.88;
  const heads = HEADS.map((h, i) => {
    const rq = Math.round(c.claimReqAmt * w[i]), rc = Math.round(rq * (i === 5 ? 1.1 : rec));
    return { headName: h, id: 13 + i, rq, rc, ded: rc - rq, paid: c.stateDesc === 'Settled' ? rc : 0 };
  });
  return { ...c, policy: pol(c.pid)!, patient: m, self: s, age: (m as Member).age, heads, intim: c.createdDate + 'T18:07:02' };
}

export const findClaim = (ccn: string) => CLAIMS.find(x => x.ccn === ccn);
export const loadClaim = (ccn: string) => call(700, () => { const c = findClaim(ccn); return c ? claimDetail(c) : null; });

/* ---- claim sub-sections ---- */
export const docsFor = (id: string) =>
  [['DISCHARGE SUMMARY', 'Discharge_summary.pdf', '5', '0'], ['AUTHORISATION REQUEST', 'Authorisation_request.pdf', '36', '1'], ['FINAL BILL', 'Final_bill.pdf', '12', '1'], ['ID PROOF', 'Id_proof.pdf', '2', '0']]
    .map((x, i) => ({ docid: String(860100 + i + (+id % 90)), doctype: x[0], filename: `${id}_${x[1]}`, srcdoc: x[2], ftp: x[3] }));

export const lettersFor = (cl: Claim) => {
  const q = needsAct(cl.stateDesc);
  return [...(q ? [['QUERY', 'QUERY LETTER TO HOSPITAL IN AUTHORIZATION', '5']] : []), ['AUTH', 'AUTHORIZATION LETTER TO HOSPITAL', '2'], ...(cl.stateDesc === 'Settled' ? [['SETTLE', 'SETTLEMENT ADVICE TO MEMBER', '9']] : [])]
    .map((x, i) => ({ category: x[0], type: x[1], letterType: x[2], ccno: cl.ccno, ghplID: cl.patientCardId, policyNO: cl.policyNo, moduleLetterId: String(6534700 + i * 811 + (+cl.ccn % 500)) }));
};

export interface CommMsg { to: string; sub?: string; msg: string; at: string; st: string }
export const commFor = (cl: Claim): { sms: CommMsg[]; email: CommMsg[]; smsMsg: string; emailMsg: string } => {
  if (+cl.ccn % 3 === 0) return { sms: [], email: [], smsMsg: 'No DATA FOUND', emailMsg: 'No DATA FOUND' };
  return {
    sms: [
      { to: '98XXXXX223', msg: `Claim ${cl.ccno}: status updated to ${cl.stateDesc}.`, at: '2026-12-02 10:14', st: 'Delivered' },
      { to: '98XXXXX223', msg: `Claim ${cl.ccno} received by Good Health TPA.`, at: '2026-11-30 16:02', st: 'Delivered' },
    ],
    email: [{ to: 'member@example.org', sub: 'Claim status update', msg: `Your claim ${cl.ccno} is now ${cl.stateDesc}.`, at: '2026-12-02 10:14', st: 'Sent' }],
    smsMsg: '', emailMsg: '',
  };
};
export const loadSection = (cl: Claim, k: 'docs' | 'letters' | 'comm') =>
  call(800, () => (k === 'docs' ? docsFor(cl.ccn) : k === 'letters' ? lettersFor(cl) : commFor(cl)));

/* ---- MIS records (screens2.js misRecs) ---- */
export const misRecs = (role: string) => claimsFor(role).map(c => {
  const d = claimDetail(c); const [rm, pf, iv, ph, ot, oth] = d.heads; const p = pol(c.pid)!;
  return {
    ccn_NO: c.ccno, claimant_NAME: c.patientName, employee_NAME: c.selfName, cardid: c.patientCardId, relation: c.relation, age: d.age,
    gender: d.patient.gender, policyno: c.policyNo, policyholdername: c.policyHolderName, insurer: p.insurer, suminsured: p.si,
    claim_TYPE: c.claimType, status: c.stateDesc, intimation_DATE: c.createdDate, hospital_NAME: c.hospitalName, hospital_CITY: c.hosCityName,
    network_TYPE: 'NETWORK', doa: c.hospFrom, dod: c.hospTo, diagnosis: c.disease, claimed_AMOUNT: c.claimReqAmt, total_APPROVED_AMOUNT: c.authAmt,
    settled_AMOUNT: c.stateDesc === 'Settled' ? c.authAmt : 0, amount_DEDUCTED: c.authAmt ? c.claimReqAmt - c.authAmt : 0,
    room_RENT: rm.rq, room_PAID: rm.paid, professional_FEES: pf.rq, professional_PAID: pf.paid, investigation_CHARGES: iv.rq,
    pharmacy_CHARGES: ph.rq, operation_THEATRE_CHARGES: ot.rq, other_CHARGES: oth.rq,
    deducted_REMARKS: c.authAmt ? 'PROFESSIONAL FEE: original consultation paper not given. OTHERS: receipt not provided.' : null,
    deficiency_REMARKS: c.stateDesc === 'Deficiency' ? 'Kindly provide original consultation papers and discharge summary.' : null,
    claim_TAT: String(8 + (+c.ccn % 14)),
  };
});
export type MisRec = ReturnType<typeof misRecs>[number];

/* ---- intimation (screens2.js SUB.intimate) ---- */
export const createClaim = (f: { pol: string; mem: string; hosp: string; ty: string; doa: string; amt: number; dx: string }) =>
  call(1000, () => {
    const m = MEMBERS.find(x => x.cardId === f.mem)!;
    const self = MEMBERS.find(x => x.familyId === m.familyId && x.relationship === 'SELF') || m;
    const p = pol(f.pol)!;
    const ccn = String(2869000 + CLAIMS.length);
    CLAIMS.unshift({
      ccn, ccno: '14040' + ccn, claimType: f.ty, disease: f.dx, patientName: m.insuredName, patientCardId: m.cardId, selfName: self.insuredName, selfCardId: self.cardId,
      relation: m.relationship, createdDate: '2026-12-10', hospitalName: f.hosp, hosCityName: 'HYDERABAD', hospFrom: f.doa, hospTo: f.doa, stateDesc: 'Claim Received',
      policyNo: p.no, policyHolderName: p.holder, claimReqAmt: f.amt, authAmt: 0, pid: +f.pol, statusId: 'Claim Received',
    });
    notify();
    return ccn;
  });

/* ---- Retail Agent claim enhancements (spec 3.1 to 3.4) ---- */
export const loadClaims = (role: string) => call(500, () => claimsFor(role));

/**
 * Summary-card categories. Every backend status value is listed explicitly, so a status that is
 * not in this table is reported as unmapped rather than counted under a guessed category.
 */
export const CLAIM_CATS: { k: string; l: string; st: ClaimStatus[]; icon: string }[] = [
  { k: 'process', l: 'Under process', st: ['Claim Received', 'Under Process'], icon: 'clock' },
  { k: 'docs', l: 'Documents pending', st: ['Deficiency'], icon: 'clip' },
  { k: 'query', l: 'Query raised', st: ['Query Raised'], icon: 'help' },
  { k: 'approved', l: 'Approved', st: ['Approved', 'Payment Initiated'], icon: 'check' },
  { k: 'rejected', l: 'Rejected', st: ['Rejected'], icon: 'x' },
  { k: 'settled', l: 'Settled', st: ['Settled'], icon: 'rupee' },
];
export const catOf = (st: string) => CLAIM_CATS.find(c => (c.st as string[]).includes(st));

/** Journey stages (spec 3.3). `reached` is the stage the claim is in; `state` is how that stage reads. */
export const JOURNEY = ['Claim intimated', 'Documents submitted', 'Under review', 'Decision', 'Settled'];
export type JourneyState = 'done' | 'now' | 'bad' | 'rej';
const JOURNEY_MAP: Record<string, { reached: number; state: JourneyState; decision?: string }> = {
  'Claim Received': { reached: 0, state: 'now' },
  Deficiency: { reached: 1, state: 'bad' },
  'Under Process': { reached: 2, state: 'now' },
  'Query Raised': { reached: 2, state: 'bad' },
  Approved: { reached: 3, state: 'done', decision: 'Approved' },
  'Payment Initiated': { reached: 4, state: 'now', decision: 'Approved' },
  Settled: { reached: 4, state: 'done', decision: 'Approved' },
  Rejected: { reached: 3, state: 'rej', decision: 'Rejected' },
};
/** `null` when the status has no mapping: the caller shows the raw status and flags the gap. */
export const journeyOf = (st: string) => JOURNEY_MAP[st] ?? null;

/** Financial figures from the claim record (same rules as the MIS report fields). Null = not available yet. */
export function financials(c: Claim) {
  const decided = ['Approved', 'Payment Initiated', 'Settled'].includes(c.stateDesc);
  return {
    claimed: c.claimReqAmt,
    approved: decided ? c.authAmt : c.stateDesc === 'Rejected' ? 0 : null,
    deducted: decided && c.authAmt ? c.claimReqAmt - c.authAmt : null,
    settled: c.stateDesc === 'Settled' ? c.authAmt : null,
  };
}
