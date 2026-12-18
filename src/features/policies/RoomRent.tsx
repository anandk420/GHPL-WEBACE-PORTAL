/* Room rent eligibility modal (screens1.js `ACT.roomRent`). */
import { useEffect, useState } from 'react';
import type { Policy, RoomRent } from '../../data/types';
import { EmptyState, InlineError, Skeleton } from '../../components/ui/basics';
import { ModalBody, ModalFoot, useModal } from '../../components/ui/overlays';
import { inr, v } from '../../lib/format';
import { call } from '../../services/http';

const cache: Record<number, RoomRent[]> = {};

function Body({ p, close }: { p: Policy; close: () => void }) {
  const [st, setSt] = useState<'loading' | 'error' | 'ok'>(cache[p.id] ? 'ok' : 'loading');
  const load = () => {
    setSt('loading');
    if (cache[p.id]) { setSt('ok'); return; }
    call(700, () => p.room).then(d => { cache[p.id] = d; setSt('ok'); }, () => setSt('error'));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!cache[p.id]) load(); }, []);
  const d = cache[p.id];
  return (
    <>
      <ModalBody>
        {st === 'loading' && <Skeleton n={3} />}
        {st === 'error' && <InlineError msg="Could not load room rent eligibility." onRetry={load} />}
        {st === 'ok' && (d.length ? (
          <>
            <div className="tw"><table className="tbl"><thead><tr><th>ID</th><th>Type</th><th>SI percentage</th><th className="r">SI value</th></tr></thead>
              <tbody>{d.map(x => <tr key={x.id}><td>{v(x.id)}</td><td>{v(x.type)}</td><td>{v(x.siPer)}</td><td className="r">{x.siValue == null ? '-' : inr(x.siValue)}</td></tr>)}</tbody></table></div>
            <p className="small muted" style={{ margin: '12px 0 0' }}>Values are shown exactly as returned. The meaning of each type code is pending backend confirmation.</p>
          </>
        ) : <EmptyState icon="info" title="No eligibility records" sub="No room rent limits were returned for this policy." />)}
      </ModalBody>
      <ModalFoot><button className="btn sec" onClick={close}>Close</button></ModalFoot>
    </>
  );
}

export function useRoomRent() {
  const modal = useModal();
  return (p: Policy) => modal.open({ title: 'Room rent eligibility', sub: p.name, render: close => <Body p={p} close={close} /> });
}
