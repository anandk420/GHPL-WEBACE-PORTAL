/* Retail Agent: My Action Centre (enhancement spec 1.2). */
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/basics';
import { setPersisted } from '../../lib/persist';
import { useAsync } from '../../lib/useAsync';
import { loadActionCentre, type ActionItem } from '../../services/agent';
import { setFilter } from '../../services/lists';
import { useData } from '../../services/store';

const time = (d: Date) => d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

export function ActionCentre() {
  const { role, allowed, go } = useAuthed();
  const ver = useData();
  // Reloads on manual refresh and whenever a service changes data (e.g. after a successful action elsewhere).
  const st = useAsync(() => loadActionCentre(role), [role, ver]);
  const items = st.status === 'ok' ? st.data.items.filter(i => allowed(i.menu)) : [];
  const pending = items.filter(i => i.count > 0);

  const open = (i: ActionItem) => {
    const t = i.target;
    if (t.kind === 'claim') go(`claims/${t.ccn}`);
    else if (t.kind === 'claims') {
      // Opens claim search with the status applied; the status shows as a filter chip and can be cleared there.
      setPersisted('cq', { v: { pol: '', n: '', id: '', st: t.status, pn: '', ty: '', g: '' }, searched: true });
      go('claims');
    } else { setFilter(t.id, { q: '', st: t.status }); go(t.id); }
  };

  return (
    <section className="card" aria-labelledby="ac-h">
      <div className="card-h">
        <div>
          <h2 id="ac-h">My Action Centre</h2>
          {st.status === 'ok' && <div className="small muted">Counts as of {time(st.data.at)}</div>}
        </div>
        <div className="row gap8">
          {st.status === 'ok' && <span className={`badge ${pending.length ? 'warn' : 'ok'}`}>{pending.reduce((s, i) => s + i.count, 0)} pending</span>}
          <button className="icon-btn" aria-label="Refresh action centre" disabled={st.status === 'loading'} onClick={st.reload}><Icon name="refresh" /></button>
        </div>
      </div>
      <div className="card-b" aria-busy={st.status === 'loading'}>
        {st.status === 'loading' ? <Skeleton n={3} />
          : st.status === 'error' ? <ErrorState onRetry={st.reload} />
          : !pending.length ? <EmptyState icon="check" title="No pending activities" sub="Nothing needs your attention right now." />
          : items.map(i => (
            <div key={i.key} className="act-row">
              <div className="grow">
                <b>{i.title}</b>
                <div className="small muted">{i.desc}{i.ref ? <> · {i.ref}</> : null}</div>
              </div>
              <span className="tnum" style={{ fontWeight: 700, fontSize: 18, minWidth: 28, textAlign: 'right' }} aria-label={`${i.count} pending`}>{i.count}</span>
              {i.count > 0
                ? <button className="btn sec sm" onClick={() => open(i)} aria-label={`${i.count === 1 ? 'Open' : i.action}: ${i.title}`}>{i.count === 1 && i.target.kind === 'claim' ? 'Open' : i.action}</button>
                : <span className="small muted" style={{ whiteSpace: 'nowrap' }}>Nothing pending</span>}
            </div>
          ))}
      </div>
    </section>
  );
}
