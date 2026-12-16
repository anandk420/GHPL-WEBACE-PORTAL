/*
 * "View E-Card" for one search result: opens the Family Members drawer and calls card/familyEcard with
 * that record's exact `cardId`. Loading, error and retry are inside the drawer, which stays open on failure.
 *
 * Pending backend contract: the familyEcard response structure and how `ecardDownloadUrl` is obtained.
 * Until they are supplied, no member fields are read and no Download action is shown (see
 * docs/api-integration.md, section 5). The member list and per-member Download go in `FamilyContent`.
 */
import { useEffect, useRef } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { EmptyState, InlineError, Skeleton } from '../../../components/ui/basics';
import { ModalBody, ModalFoot, useModal } from '../../../components/ui/overlays';
import type { EcardRecord } from '../../../services/ecardSearch';
import { loadFamilyEcard, useFamilyEcard } from '../../../services/familyEcard';

function FamilyContent({ cardId, close }: { cardId: string; close: () => void }) {
  const st = useFamilyEcard(cardId);
  const busy = st.status === 'loading' || st.status === 'idle';
  const retry = () => { void loadFamilyEcard(cardId, { force: true }); };
  return (
    <>
      <ModalBody>
        {busy && <div aria-busy="true" aria-label="Loading family members"><Skeleton n={5} /></div>}
        {st.status === 'error' && <InlineError msg={st.message} onRetry={retry} />}
        {st.status === 'ok' && (
          <EmptyState icon="info" title="Family member details cannot be shown yet"
            sub="The family e-card service responded, but its data format has not been confirmed, so member details and e-card downloads are not displayed." />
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
      render: close => <FamilyContent cardId={cardId} close={close} />,
    });
  };
  return (
    <button className="btn sec sm" onClick={open} aria-label={`View E-Card and family members for ${r.insuredName ?? 'member'}, GH card ID ${cardId}`}>
      <Icon name="eye" /> View E-Card
    </button>
  );
}
