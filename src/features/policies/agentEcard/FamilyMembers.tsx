/*
 * "View E-Card" for one search result: opens the Family Members drawer and calls card/familyEcard with
 * that record's exact `cardId`. Loading, error and retry are inside the drawer, which stays open on failure.
 *
 * The searched member's own e-card can be previewed and downloaded (card/downloadEcard, ecardId = cardId + ".pdf").
 * Pending backend contract: the familyEcard response structure. Until it is supplied, no member fields are read
 * (see docs/api-integration.md, section 5). The member list and per-member downloads go in `FamilyContent`.
 */
import { useEffect, useRef } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { EmptyState, InlineError, Skeleton } from '../../../components/ui/basics';
import { ModalBody, ModalFoot, useModal } from '../../../components/ui/overlays';
import type { EcardRecord } from '../../../services/ecardSearch';
import { loadFamilyEcard, useFamilyEcard } from '../../../services/familyEcard';
import { describeShape } from '../../../services/ecardDownload';
import { EcardPdfActions } from './EcardPdf';

function FamilyContent({ cardId, name, close }: { cardId: string; name: string | null; close: () => void }) {
  const st = useFamilyEcard(cardId);
  const busy = st.status === 'loading' || st.status === 'idle';
  const retry = () => { void loadFamilyEcard(cardId, { force: true }); };
  return (
    <>
      <ModalBody>
        <section className="card mb16" style={{ boxShadow: 'none' }} aria-label="Searched member's e-card">
          <div className="card-b row wrap gap8" style={{ alignItems: 'center' }}>
            <div className="grow"><b>{name ?? 'Searched member'}</b><div className="small muted">E-card {cardId}</div></div>
            <EcardPdfActions cardId={cardId} name={name} />
          </div>
        </section>
        {busy && <div aria-busy="true" aria-label="Loading family members"><Skeleton n={5} /></div>}
        {st.status === 'error' && <InlineError msg={st.message} onRetry={retry} />}
        {st.status === 'ok' && (
          <EmptyState icon="info" title="Family member details cannot be shown yet"
            sub="The family e-card service responded, but its data format has not been confirmed, so other members and their e-cards are not displayed." />
        )}
        {/* Development builds only: the response structure (field names and types, no values), to report the real format. */}
        {import.meta.env.DEV && st.status === 'ok' && (
          <details className="mt16"><summary className="small muted">Development: response structure</summary>
            <pre className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: 'var(--surface-3)', padding: 10, borderRadius: 10 }}>{describeShape(st.raw)}</pre></details>
        )}
      </ModalBody>
      <ModalFoot>
        {st.status === 'ok' && <button className="btn sec" onClick={retry}><Icon name="refresh" /> Refresh</button>}
        <button className="btn pri" onClick={close}>Close</button>
      </ModalFoot>
    </>
  );
}

/** Action for one search result. Disabled when the record has no card ID. */
export function ViewEcardButton({ r }: { r: EcardRecord }) {
  const modal = useModal();
  const cardId = typeof r.cardId === 'string' && r.cardId.trim() ? r.cardId : null;
  const closeRef = useRef<(() => void) | null>(null);
  // Close the drawer if the results leave the screen (new search, sign-out, session expiry).
  useEffect(() => () => { closeRef.current?.(); }, []);

  if (!cardId) {
    return <button className="btn sec sm" disabled title="GH card ID not available for this record"><Icon name="eye" /> View E-Card</button>;
  }
  const open = () => {
    void loadFamilyEcard(cardId); // cached result is reused; a running request is shared
    closeRef.current = modal.open({
      drawer: true, size: 'wide', title: 'Family Members',
      sub: `${r.insuredName ?? 'Name not available'} · GH card ID ${cardId}`,
      render: close => <FamilyContent cardId={cardId} name={r.insuredName ?? null} close={close} />,
    });
  };
  return (
    <button className="btn sec sm" onClick={open} aria-label={`View E-Card and family members for ${r.insuredName ?? 'member'}, GH card ID ${cardId}`}>
      <Icon name="eye" /> View E-Card
    </button>
  );
}
