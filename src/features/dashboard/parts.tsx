/* Shared pieces of the v2 home screens (dash.js: claimCard, mini, qaGrid, tile). */
import type { ReactNode } from 'react';
import type { Claim, Member } from '../../data/types';
import { useSession } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge } from '../../components/ui/basics';
import { Stepper } from '../../components/ui/charts';
import { useDownload } from '../../components/ui/overlays';
import { dt, inr, titleCase } from '../../lib/format';
import { needsAct, stText } from '../../services/claims';
import { setIntent } from '../../lib/persist';

/** dash.js `claimCard`. */
export function ClaimCard({ x }: { x: Claim }) {
  const { go } = useSession();
  const act = needsAct(x.stateDesc);
  return (
    <div className="card" style={{ padding: 18 }}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div className="grow">
          <div style={{ fontWeight: 700 }}>{titleCase(x.patientName)} <span className="small muted" style={{ fontWeight: 400 }}>· {x.disease}</span></div>
          <div className="small muted">{x.hospitalName} · {dt(x.hospFrom)}</div>
        </div>
        <Badge s={x.stateDesc} />
      </div>
      <div style={{ margin: '14px 0 6px' }}><Stepper st={x.stateDesc} /></div>
      <div className="row wrap" style={{ justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
        <div className={`small ${act ? '' : 'muted'}`} style={act ? { color: 'var(--warn)', fontWeight: 600 } : undefined}>{stText(x.stateDesc)}</div>
        <div className="row" style={{ gap: 12 }}>
          <span className="small muted">Claimed <b style={{ color: 'var(--text)' }}>{inr(x.claimReqAmt)}</b>{x.authAmt ? <> · Approved <b style={{ color: 'var(--ok)' }}>{inr(x.authAmt)}</b></> : null}</span>
          <button className={`btn ${act ? 'pri' : 'sec'} sm`} onClick={() => go(`claims/${x.ccn}`)}>{act ? 'Fix now' : 'Details'}</button>
        </div>
      </div>
    </div>
  );
}

const relLabel = (r: string) => (r === 'SELF' ? 'Self' : r.charAt(0) + r.slice(1).toLowerCase());

/** dash.js `mini(member)`: gradient e-card. */
export function MiniCard({ m }: { m: Member }) {
  const dl = useDownload();
  return (
    <div className="mcard">
      <div className="cm">
        <div><small>Health card</small><div style={{ fontWeight: 700, fontSize: 16, marginTop: 2 }}>{titleCase(m.insuredName)}</div></div>
        <span className="pill-w">{relLabel(m.relationship)}</span>
      </div>
      <div className="cn">{m.cardId}</div>
      <div className="cm" style={{ marginTop: 12 }}>
        <small>Valid till {dt(m.policyTo || m.dol)}</small>
        <button className="btn sm white" onClick={() => dl(`E-card ${m.cardId}`)}><Icon name="download" /> Download</button>
      </div>
    </div>
  );
}

/** dash.js `qaGrid([[route, label, icon]])`: quick actions, only those the role can open.
 *  An optional 4th entry is a one-shot intent for the destination (e.g. 'focus-search'). */
export function QaGrid({ items, cols }: { items: ([string, string, string] | [string, string, string, string])[]; cols?: number }) {
  const { allowed, go } = useSession();
  return (
    <div className="qa" style={cols ? { gridTemplateColumns: `repeat(${cols},1fr)` } : undefined}>
      {items.filter(q => allowed(q[0])).map(q => (
        <button key={q[0]} onClick={() => { if (q[3]) setIntent(q[0], q[3]); go(q[0]); }}><span className="qi"><Icon name={q[2]} size="l" /></span>{q[1]}</button>
      ))}
    </div>
  );
}

/** dash.js `tile(label, value, sub, icon, accent)`. */
export const Tile = ({ l, v, s, icon, accent }: { l: string; v: ReactNode; s?: string; icon: string; accent?: boolean }) => (
  <div className={`tile ${accent ? 'accent' : ''}`}>
    <div className="l"><Icon name={icon} /> {l}</div>
    <div className="v">{typeof v === 'number' ? v.toLocaleString('en-IN') : v}</div>
    <div className="s">{s || ''}</div>
  </div>
);

export const TILE_GRID = { gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' } as const;
