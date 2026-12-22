/* Retail Agent MIS: interactive overview (6.1), report categories (6.2) and drill-down report views (6.4). */
import type { ReactNode } from 'react';
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, ErrorState, Skeleton } from '../../components/ui/basics';
import { DataTable } from '../../components/ui/DataTable';
import { useCsvExport } from '../../components/ui/overlays';
import { dt, exportCSV, inr } from '../../lib/format';
import { usePersisted } from '../../lib/persist';
import { useAsync } from '../../lib/useAsync';
import { call } from '../../services/http';
import { lst, setFilter } from '../../services/lists';
import { pol } from '../../services/scope';
import { useData } from '../../services/store';
import { CATALOGUE, CLAIM_REPORT_STATUSES, loadAgentOverview, memberRows, policyRows, type ReportId } from '../../services/mis';

export type OpenClaims = (statuses: string[], label: string) => void;
type View = { report: ReportId | null; param: string };

const Tile = ({ l, v, s, icon, onClick, label }: { l: string; v: ReactNode; s: string; icon: string; onClick?: () => void; label: string }) =>
  onClick ? (
    <button type="button" className="tile" onClick={onClick} aria-label={label} style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit' }}>
      <div className="l"><Icon name={icon} /> {l}</div><div className="v">{v}</div><div className="s">{s} <Icon name="chevr" /></div>
    </button>
  ) : <div className="tile"><div className="l"><Icon name={icon} /> {l}</div><div className="v">{v}</div><div className="s">{s}</div></div>;

export function AgentOverview({ openClaims }: { openClaims: OpenClaims }) {
  const { role } = useAuthed();
  const ver = useData();
  const [view, setView] = usePersisted<View>('mis.view', { report: null, param: '' });
  const st = useAsync(() => loadAgentOverview(role), [role, ver]);
  const open = (report: ReportId, param = '') => {
    const statuses = CLAIM_REPORT_STATUSES[report];
    if (statuses) openClaims(statuses, CATALOGUE.flatMap(c => c.reports).find(r => r.id === report)!.l);
    else setView({ report, param });
  };
  if (view.report) return <ReportView view={view} setView={setView} back={() => setView({ report: null, param: '' })} />;

  return (
    <>
      <section className="mb16" aria-label="Portfolio summary">
        {st.status === 'loading' && <div className="card"><Skeleton n={3} /></div>}
        {st.status === 'error' && <div className="card"><ErrorState onRetry={st.reload} /></div>}
        {st.status === 'ok' && <>
          <div className="small muted mb16">Your portfolio as of {st.data.at.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}. Select a figure to see its records.</div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
            <Tile l="Active policies" v={st.data.active} s="View policy records" icon="shield" label={`Active policies: ${st.data.active}. View records`} onClick={() => open('pol-status', 'Active')} />
            <Tile l="Pending claims" v={st.data.pending} s="View pending claims" icon="file" label={`Pending claims: ${st.data.pending}. View records`} onClick={() => open('claims-pending')} />
            <Tile l="Renewals due" v={st.data.due} s="View customers due" icon="refresh" label={`Renewals due: ${st.data.due}. View records`} onClick={() => open('renewals')} />
            <Tile l="Members covered" v={st.data.members} s="View members" icon="users" label={`Members covered: ${st.data.members}. View records`} onClick={() => open('members')} />
          </div>
          <div className="card mt16">
            <div className="card-h"><h2>Net premium by insurer</h2><span className="small muted">Select an insurer for its policies</span></div>
            <div className="card-b">{st.data.insurers.length ? st.data.insurers.map(x => {
              const max = st.data.insurers[0].net || 1;
              return (
                <button key={x.insurer} type="button" className="list-i" onClick={() => open('prem-insurer', x.insurer)}
                  style={{ width: '100%', background: 'none', border: 0, borderBottom: '1px solid var(--border)', cursor: 'pointer', font: 'inherit', color: 'inherit', textAlign: 'left' }}>
                  <div style={{ width: 220, flex: 'none' }}>{x.insurer}<div className="small muted">{x.policies} polic{x.policies === 1 ? 'y' : 'ies'}</div></div>
                  <div className="grow" style={{ background: 'var(--surface-3)', borderRadius: 6, height: 12, overflow: 'hidden' }}><div style={{ width: `${(x.net / max) * 100}%`, height: '100%', background: 'var(--c1)', borderRadius: 6 }} /></div>
                  <b className="tnum" style={{ width: 110, textAlign: 'right' }}>{inr(x.net)}</b><Icon name="chevr" />
                </button>
              );
            }) : <EmptyState icon="rupee" title="No policies in your portfolio" />}</div>
          </div>
        </>}
      </section>
      <section aria-labelledby="rc-h">
        <h2 id="rc-h" className="sec-t">Reports</h2>
        <div className="grid g2">
          {CATALOGUE.map(c => (
            <div key={c.cat} className="card">
              <div className="card-h"><h2>{c.cat}</h2></div>
              <div className="card-b">{c.reports.map(r => (
                <div key={r.id} className="act-row"><div className="grow"><b>{r.l}</b><div className="small muted">{r.d}</div></div>
                  <button className="btn sec sm" onClick={() => open(r.id)}>Open</button></div>
              ))}</div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/* ---------- drill-down report views ---------- */
function ReportView({ view, setView, back }: { view: View; setView: (v: View) => void; back: () => void }) {
  const { role, can, allowed, go } = useAuthed();
  const csv = useCsvExport();
  const ver = useData();
  const meta = CATALOGUE.flatMap(c => c.reports).find(r => r.id === view.report)!;
  const res = useAsync(() => call(500, () => ({ pols: policyRows(role), mems: memberRows(role), due: lst('customers').rows.filter(r => r.status === 'Renewal due') })), [role, ver]);
  const head = (ctx: ReactNode, onExport?: () => void) => (
    <div className="card-h">
      <div><h2>{meta.l}</h2><div className="small muted">{ctx}</div></div>
      {onExport && can('mis', 'export') && <button className="btn sec sm" onClick={onExport}><Icon name="download" /> Export</button>}
    </div>
  );
  let body: ReactNode = <Skeleton n={5} />;
  if (res.status === 'error') body = <ErrorState onRetry={res.reload} />;
  else if (res.status === 'ok') {
    const d = res.data;
    if (view.report === 'pol-status' || view.report === 'prem-insurer') {
      const ins = view.report === 'prem-insurer';
      const rows = d.pols.filter(p => (ins ? !view.param || p.insurer === view.param : !view.param || p.status === view.param));
      const insurers = [...new Set(d.pols.map(p => p.insurer))];
      const cols: [string, string][] = [['name', 'Policy'], ['no', 'Policy number'], ['holder', 'Policy holder'], ['insurer', 'Insurer'], ['ptype', 'Policy type'], ['from', 'From'], ['to', 'To'], ['status', 'Status'], ['net', 'Net premium']];
      body = <>
        {head(ins ? <>Policy-level breakdown{view.param ? <> for <b>{view.param}</b></> : ' for all insurers'} · total {inr(rows.reduce((s, p) => s + p.net, 0))}</> : <>Showing {view.param ? <b>{view.param.toLowerCase()}</b> : 'all'} policies in your portfolio</>,
          () => csv(`Export ${meta.l.toLowerCase()}`, exportCSV(cols, rows) + `\n\nFilter,${ins ? 'Insurer' : 'Status'}: ${view.param || 'All'}\nExported,${new Date().toISOString()}`, rows.length))}
        <div className="card-b" style={{ paddingBottom: 0 }}>
          <div className="seg" role="tablist" aria-label={ins ? 'Insurer' : 'Policy status'}>
            {['', ...(ins ? insurers : ['Active', 'Expired', 'Upcoming'])].map(x => (
              <button key={x} role="tab" aria-selected={view.param === x} onClick={() => setView({ ...view, param: x })}>{x || 'All'}</button>
            ))}
          </div>
        </div>
        <div className="card-b flush">
          <DataTable rows={rows} rowKey={r => String(r.id)} empty={<EmptyState icon="shield" title="No policies match" />} cols={[
            { k: 'name', l: 'Policy', cls: 'mw', f: r => <b>{r.name}</b> }, { k: 'no', l: 'Policy number', cls: 'nw' }, { k: 'holder', l: 'Policy holder', cls: 'mw' },
            { k: 'insurer', l: 'Insurer', cls: 'mw' }, { k: 'ptype', l: 'Policy type' }, { k: 'from', l: 'Period', cls: 'nw', f: r => `${dt(r.from)} to ${dt(r.to)}` },
            { k: 'status', l: 'Status', f: r => <Badge s={r.status} cls={r.status === 'Active' ? 'ok' : r.status === 'Upcoming' ? 'info' : 'draft'} /> },
            { k: 'net', l: 'Net premium', r: true, sort: true, f: r => inr(r.net) },
          ]} />
        </div>
      </>;
    } else if (view.report === 'renewals') {
      const cols: [string, string][] = [['name', 'Customer'], ['pols', 'Policies'], ['si', 'Sum insured'], ['prem', 'Premium'], ['renew', 'Next renewal']];
      body = <>
        {head(<>Customers marked renewal due</>, () => csv('Export upcoming renewals', exportCSV(cols, d.due) + `\n\nFilter,Status: Renewal due\nExported,${new Date().toISOString()}`, d.due.length))}
        <div className="card-b flush">
          <DataTable rows={d.due} rowKey={r => String(r.name)} empty={<EmptyState icon="check" title="No renewals due" />} cols={[
            { k: 'name', l: 'Customer', f: r => <b>{r.name}</b> }, { k: 'pols', l: 'Policies', r: true }, { k: 'si', l: 'Sum insured', r: true, f: r => inr(r.si) },
            { k: 'prem', l: 'Premium', r: true, f: r => inr(r.prem) }, { k: 'renew', l: 'Next renewal', cls: 'nw', sort: true, f: r => dt(String(r.renew)) },
          ]} />
        </div>
        {allowed('customers') && <div className="card-b" style={{ borderTop: '1px solid var(--border)' }}>
          <button className="btn ghost sm" onClick={() => { setFilter('customers', { q: '', st: 'Renewal due' }); go('customers'); }}>Open in Customers <Icon name="chevr" /></button></div>}
      </>;
    } else if (view.report === 'members') {
      const rows = d.mems.filter(m => !view.param || m.currentPolicyId === view.param);
      const cols: [string, string][] = [['insuredName', 'Member'], ['cardId', 'E-card ID'], ['relationship', 'Relationship'], ['age', 'Age'], ['gender', 'Gender'], ['policyNo', 'Policy number'], ['policyHolderName', 'Policy holder']];
      body = <>
        {head(<>{rows.length} member{rows.length === 1 ? '' : 's'}{view.param ? <> on <b>{pol(view.param)?.name}</b></> : ' across your policies'}</>,
          () => csv('Export members', exportCSV(cols, rows) + `\n\nFilter,Policy: ${view.param ? pol(view.param)?.no : 'All'}\nExported,${new Date().toISOString()}`, rows.length))}
        <div className="card-b" style={{ paddingBottom: 0 }}>
          <div className="seg" role="tablist" aria-label="Policy">
            {['', ...new Set(d.mems.map(m => m.currentPolicyId))].map(x => (
              <button key={x} role="tab" aria-selected={view.param === x} onClick={() => setView({ ...view, param: x })}>{x ? pol(x)?.name ?? x : 'All policies'}</button>
            ))}
          </div>
        </div>
        <div className="card-b flush">
          <DataTable rows={rows} rowKey={r => r.cardId} empty={<EmptyState icon="users" title="No members" />} cols={[
            { k: 'insuredName', l: 'Member', cls: 'mw', f: r => <b>{r.insuredName}</b> }, { k: 'cardId', l: 'E-card ID', cls: 'nw' },
            { k: 'relationship', l: 'Relationship', f: r => <span className={`badge ${r.relationship === 'SELF' ? 'info' : 'draft'} plain`}>{r.relationship}</span> },
            { k: 'age', l: 'Age', r: true, s: r => +r.age }, { k: 'gender', l: 'Gender' }, { k: 'policyNo', l: 'Policy number', cls: 'nw' },
          ]} />
        </div>
      </>;
    }
  }
  return (
    <>
      <div className="row mb16 wrap gap8">
        <button className="btn sec sm" onClick={back}><Icon name="back" /> All reports</button>
        <span className="chip">Report: {meta.l}</span>
      </div>
      <div className="card">{body}</div>
    </>
  );
}
