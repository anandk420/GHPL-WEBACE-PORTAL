/* Retail Agent claim progress journey (spec 3.3). Uses the existing .stepper styles. */
import { dt } from '../../lib/format';
import { Icon } from '../../components/ui/Icon';
import { JOURNEY, journeyOf } from '../../services/claims';
import type { Claim } from '../../data/types';

export function ClaimJourney({ c }: { c: Claim }) {
  const j = journeyOf(c.stateDesc);
  if (!j) return (
    <div className="alert warn" role="status"><Icon name="alert" />
      <div>Current status: <b>{c.stateDesc}</b>. This status is not mapped to a journey stage yet, so progress cannot be shown.</div></div>
  );
  return (
    <div className="stepper" role="list" aria-label="Claim journey">
      {JOURNEY.map((l, k) => {
        const terminalSkip = j.state === 'rej' && k > j.reached;
        const cls = k < j.reached ? 'done' : k === j.reached ? j.state : '';
        const label = k === 3 && j.decision ? j.decision : k === 3 ? 'Approved / Rejected' : l;
        const mark = k < j.reached || (k === j.reached && j.state === 'done') ? '✓' : k === j.reached && j.state === 'rej' ? '✕' : k === j.reached && j.state === 'bad' ? '!' : k + 1;
        const status = terminalSkip ? 'not applicable' : k < j.reached || (k === j.reached && j.state === 'done') ? 'completed' : k === j.reached ? (j.state === 'rej' ? 'rejected' : j.state === 'bad' ? 'action needed' : 'current') : 'upcoming';
        return (
          <div key={l} className={`step ${cls}`} role="listitem" aria-label={`${label}: ${status}`} style={terminalSkip ? { opacity: 0.5 } : undefined}>
            <i>{mark}</i>{label}
            {k === 0 && <div className="small muted" style={{ fontWeight: 400 }}>{dt(c.createdDate)}</div>}
            {terminalSkip && <div className="small muted" style={{ fontWeight: 400 }}>Not applicable</div>}
          </div>
        );
      })}
    </div>
  );
}
