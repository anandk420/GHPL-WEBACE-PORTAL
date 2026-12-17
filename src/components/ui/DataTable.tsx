/* Sortable, paged table (prototype `mountTable`). Markup uses `.tbl.stack` so rows stack into cards below 820px. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { v } from '../../lib/format';

export interface Col<T> {
  k: string;
  l: string;
  /** Right-aligned numeric column. */
  r?: boolean;
  sort?: boolean;
  cls?: string;
  /** Cell renderer; `i` is the row's index in the full sorted list. */
  f?: (row: T, i: number) => ReactNode;
  /** Sort key override. */
  s?: (row: T) => string | number;
}

interface Props<T> {
  rows: T[];
  cols: Col<T>[];
  actions?: ((row: T) => ReactNode) | null;
  empty?: ReactNode;
  size?: number;
  rowKey?: (row: T, i: number) => string;
  /** false: keep the table layout on small screens and scroll sideways instead of stacking rows into cards. */
  stack?: boolean;
  /** Extra class on the <table>. */
  className?: string;
}

export function DataTable<T extends object>({ rows, cols, actions, empty, size = 10, rowKey, stack = true, className }: Props<T>) {
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = cols.find(c => c.k === sort.k);
    const key = col?.s ?? ((r: T) => (r as Record<string, unknown>)[sort.k] as string | number);
    return [...rows].sort((a, b) => {
      const x = key(a), y = key(b);
      if (x === y) return 0;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true })) * sort.dir;
    });
  }, [rows, cols, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / size));
  useEffect(() => { if (page >= pages) setPage(0); }, [page, pages]);
  const start = Math.min(page, pages - 1) * size;
  const view = sorted.slice(start, start + size);

  if (!rows.length) return <>{empty ?? <div className="empty"><h3>No records</h3></div>}</>;

  const toggle = (k: string) => setSort(s => (s && s.k === k ? (s.dir === 1 ? { k, dir: -1 } : null) : { k, dir: 1 }));
  const pageNums = Array.from({ length: pages }, (_, i) => i).filter(i => pages <= 7 || i === 0 || i === pages - 1 || Math.abs(i - page) <= 1);

  return (
    <>
      <div className="tw">
        <table className={['tbl', stack && 'stack', className].filter(Boolean).join(' ')}>
          <thead>
            <tr>
              {cols.map(c => {
                const sortable = c.sort !== false;
                const st = sort?.k === c.k ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined;
                return (
                  <th key={c.k} className={[sortable && 'sortable', c.r && 'r'].filter(Boolean).join(' ') || undefined}
                    aria-sort={sortable ? st ?? 'none' : undefined} onClick={sortable ? () => toggle(c.k) : undefined}
                    tabIndex={sortable ? 0 : undefined} onKeyDown={sortable ? e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle(c.k)) : undefined}>
                    {c.l}{st && <> <Icon name={st === 'ascending' ? 'chevu' : 'chevd'} /></>}
                  </th>
                );
              })}
              {actions && <th className="r">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={rowKey ? rowKey(r, start + i) : start + i}>
                {cols.map(c => (
                  <td key={c.k} data-l={c.l} className={[c.cls, c.r && 'r'].filter(Boolean).join(' ') || undefined}>
                    {c.f ? c.f(r, start + i) : v((r as Record<string, unknown>)[c.k])}
                  </td>
                ))}
                {actions && <td className="act-c"><div className="act">{actions(r)}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tfoot">
        <span>Showing {start + 1} to {start + view.length} of {sorted.length}</span>
        {pages > 1 && (
          <div className="pager" role="navigation" aria-label="Pages">
            <button aria-label="Previous page" disabled={page === 0} onClick={() => setPage(p => p - 1)}><Icon name="back" /></button>
            {pageNums.map((n, ix) => (
              <span key={n} style={{ display: 'contents' }}>
                {ix > 0 && n - pageNums[ix - 1] > 1 && <span className="muted">…</span>}
                <button aria-current={n === page} aria-label={`Page ${n + 1}`} onClick={() => setPage(n)}>{n + 1}</button>
              </span>
            ))}
            <button aria-label="Next page" disabled={page >= pages - 1} onClick={() => setPage(p => p + 1)}><Icon name="chevr" /></button>
          </div>
        )}
      </div>
    </>
  );
}
