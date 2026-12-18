/* SVG charts and progress visuals ported from dash.js (spark, ringSvg, stepper) and the bars() chart used by MIS. */
import { STEPS, stepIdx } from '../../services/claims';
import type { ClaimStatus } from '../../data/types';

/** dash.js `spark(vals, w, h)`. */
export function Spark({ vals, w = 220, h = 56 }: { vals: number[]; w?: number; h?: number }) {
  const mx = Math.max(...vals), mn = Math.min(...vals), st = w / (vals.length - 1);
  const pts = vals.map((x, i) => [i * st, h - 6 - ((x - mn) / (mx - mn || 1)) * (h - 14)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label="Trend line">
      <defs><linearGradient id="spg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--c1)" stopOpacity=".25" /><stop offset="1" stopColor="var(--c1)" stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w} ${h} L0 ${h}Z`} fill="url(#spg)" />
      <path d={d} fill="none" stroke="var(--c1)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="4" fill="var(--c1)" />
    </svg>
  );
}

/** dash.js `ringSvg(pct, txt, sub, size)`. */
export function Ring({ pct, txt, sub, size = 120 }: { pct: number; txt: string | number; sub: string; size?: number }) {
  const r = size / 2 - 10, c = 2 * Math.PI * r, h = size / 2;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${txt} ${sub}`}>
      <circle cx={h} cy={h} r={r} fill="none" stroke="var(--surface-3)" strokeWidth="12" />
      <circle cx={h} cy={h} r={r} fill="none" stroke="var(--c1)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform={`rotate(-90 ${h} ${h})`} />
      <text x="50%" y="48%" textAnchor="middle" className="ring-t" fontSize="24" fill="var(--text)">{txt}</text>
      <text x="50%" y="64%" textAnchor="middle" fontSize="11" fill="var(--text-2)">{sub}</text>
    </svg>
  );
}

/** Grouped vertical bar chart with legend (prototype `bars(labels, series, height)`). */
export function Bars({ labels, series, h = 200 }: { labels: string[]; series: { n: string; vals: number[]; c: string }[]; h?: number }) {
  const W = 600, pad = { l: 34, r: 8, t: 10, b: 26 };
  const max = Math.max(...series.flatMap(s => s.vals), 1);
  const step = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1);
  const top = Math.ceil(max / step) * step;
  const iw = W - pad.l - pad.r, ih = h - pad.t - pad.b, gw = iw / labels.length, bw = Math.min(22, (gw * 0.7) / series.length);
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
  return (
    <div>
      <div className="legend mb16">{series.map(s => <span key={s.n}><i style={{ background: s.c }} />{s.n}</span>)}</div>
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="img" aria-label={series.map(s => `${s.n}: ${labels.map((l, i) => `${l} ${s.vals[i]}`).join(', ')}`).join('; ')}>
        {ticks.map(t => {
          const y = pad.t + ih - (t / top) * ih;
          return <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="var(--border)" /><text x={pad.l - 6} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-3)">{t}</text></g>;
        })}
        {labels.map((l, i) => {
          const gx = pad.l + i * gw + (gw - bw * series.length) / 2;
          return (
            <g key={l + i}>
              {series.map((s, j) => {
                const bh = (s.vals[i] / top) * ih;
                return <rect key={s.n} x={gx + j * bw} y={pad.t + ih - bh} width={bw - 3} height={bh} rx="3" fill={s.c}><title>{`${s.n}, ${l}: ${s.vals[i]}`}</title></rect>;
              })}
              <text x={pad.l + i * gw + gw / 2} y={h - 8} textAnchor="middle" fontSize="11" fill="var(--text-2)">{l}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** dash.js `stepper(status)`: four-step claim tracker. */
export function Stepper({ st }: { st: ClaimStatus }) {
  const i = stepIdx(st), bad = st === 'Query Raised' || st === 'Deficiency', rej = st === 'Rejected';
  return (
    <div className="stepper" role="list" aria-label="Claim progress">
      {STEPS.map((l, k) => {
        const cls = k < i ? 'done' : k === i ? (rej ? 'rej' : bad ? 'bad' : 'now') : '';
        return (
          <div key={l} className={`step ${cls}`} role="listitem">
            <i>{k < i ? '✓' : rej && k === i ? '✕' : bad && k === i ? '!' : k + 1}</i>
            {l === 'Documents checked' && rej ? 'Reviewed' : l}
          </div>
        );
      })}
    </div>
  );
}

/** `.meter` progress bar. */
export const Meter = ({ pct, cls = '', label, style }: { pct: number; cls?: string; label?: string; style?: React.CSSProperties }) => (
  <div className={`meter ${cls}`.trim()} style={style} role={label ? 'progressbar' : undefined} aria-label={label}
    aria-valuenow={label ? Math.round(pct) : undefined} aria-valuemin={label ? 0 : undefined} aria-valuemax={label ? 100 : undefined}>
    <i style={{ width: `${pct}%` }} />
  </div>
);
