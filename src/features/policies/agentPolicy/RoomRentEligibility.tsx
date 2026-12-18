/*
 * "View Room Rent Eligibility" for one Agent Policies record (Policy Limits API, on click only).
 * Values are shown exactly as returned: the meanings of `type` (e.g. "PD"), `siPer` and `siValue`
 * are not confirmed by the backend, so no labels, units or currency are added.
 */
import { useEffect, useRef } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { EmptyState, InlineError, Skeleton } from '../../../components/ui/basics';
import { ModalBody, ModalFoot, useModal } from '../../../components/ui/overlays';
import { v } from '../../../lib/format';
import type { AgentPolicyRecord } from '../../../services/agentPolicies';
import { loadPolicyLimits, usePolicyLimits } from '../../../services/policyLimits';

/**
 * The policy ID sent as `policyId`: the record's own `policyId` field from the Agent Policies API.
 * Not `currentPolicyId` (insured member's current policy) and not the login policies' `ID` or
 * `BASE_POLICY_ID`. Pending backend confirmation; change it only here.
 */
export const roomRentPolicyId = (r: AgentPolicyRecord): number | null =>
  typeof r.policyId === 'number' && Number.isFinite(r.policyId) ? r.policyId : null;

/** Modal body for one policy ID; it reads only that ID's state, so other policies cannot appear here. */
function LimitsBody({ policyId, close }: { policyId: number; close: () => void }) {
  const st = usePolicyLimits(policyId);
  const busy = st.status === 'loading';
  const refresh = () => { void loadPolicyLimits(policyId, { force: true }); };
  return (
    <>
      <ModalBody>
        {(busy || st.status === 'idle') && <Skeleton n={3} />}
        {st.status === 'error' && <InlineError msg={st.message} onRetry={refresh} />}
        {st.status === 'ok' && (st.res.data.length ? (
          <>
            <div className="tw">
              <table className="tbl">
                <caption className="sr">Room rent eligibility for policy ID {policyId}</caption>
                <thead><tr><th>ID</th><th>Type</th><th>SI Percentage</th><th>SI Value</th></tr></thead>
                <tbody>
                  {st.res.data.map((x, i) => (
                    <tr key={i}><td>{v(x?.id)}</td><td>{v(x?.type)}</td><td>{v(x?.siPer)}</td><td>{v(x?.siValue)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small muted" style={{ margin: '12px 0 0' }}>
              {st.res.data.length} {st.res.data.length === 1 ? 'record' : 'records'} returned. Values are shown exactly as returned by the server.
            </p>
          </>
        ) : <EmptyState icon="info" title="No room rent eligibility records" sub={st.res.message || 'No limits were returned for this policy.'} />)}
      </ModalBody>
      <ModalFoot>
        <button className={`btn sec ${busy ? 'busy' : ''}`} onClick={refresh} disabled={busy} aria-busy={busy}><Icon name="refresh" /> Refresh</button>
        <button className="btn pri" onClick={close}>Close</button>
      </ModalFoot>
    </>
  );
}

/** Button for one record. Loading shows on this button only; the result opens in a modal. */
export function RoomRentButton({ r, className = 'btn sec sm' }: { r: AgentPolicyRecord; className?: string }) {
  const modal = useModal();
  const policyId = roomRentPolicyId(r);
  const st = usePolicyLimits(policyId ?? '');
  const busy = policyId !== null && st.status === 'loading';
  const mounted = useRef(false);
  const closeModal = useRef<(() => void) | null>(null);
  // Close this button's modal if the record leaves the screen (record switched, signed out, session expired).
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; closeModal.current?.(); }; }, []);

  const open = (id: number) => {
    closeModal.current = modal.open({
      title: 'Room Rent Eligibility',
      sub: `${r.policyNumber ?? 'Policy name not available'} · Policy ID ${id}`,
      render: close => <LimitsBody policyId={id} close={close} />,
    });
  };
  const click = async () => {
    if (policyId === null || busy) return;
    const s = await loadPolicyLimits(policyId);
    // A response that arrives after this record left the screen is kept for its own policy, but not shown.
    if (!mounted.current) return;
    if (s.status === 'error' && s.httpStatus === 401) return; // central sign-out already handled it
    open(policyId);
  };

  if (policyId === null) {
    return <button className={className} disabled title="Policy ID not available for this record"><Icon name="info" /> View Room Rent Eligibility</button>;
  }
  return (
    <button className={`${className} ${busy ? 'busy' : ''}`} onClick={click} disabled={busy} aria-busy={busy}
      aria-label={`View Room Rent Eligibility for policy ID ${policyId}`}>
      <Icon name="eye" /> {busy ? 'Loading eligibility' : 'View Room Rent Eligibility'}
    </button>
  );
}
