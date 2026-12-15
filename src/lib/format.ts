import { config } from '../config/env';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Value or "-" for empty (prototype `v`). */
export const v = (x: unknown): string => (x === null || x === undefined || x === '' ? '-' : String(x));

/** Indian rupee amount, "-" when empty (prototype `inr`). */
export const inr = (n: number | string | null | undefined): string => {
  if (n === null || n === undefined || n === '' || isNaN(Number(n))) return '-';
  const x = Number(n);
  return `${x < 0 ? '-' : ''}₹${Math.abs(x).toLocaleString('en-IN')}`;
};

/** ISO date (optionally with time) as DD-Mon-YYYY [HH:MM] (prototype `dt`). */
export const dt = (s: string | null | undefined): string => {
  if (!s) return '-';
  const [d, t] = s.split(/[T ]/);
  const [y, m, dd] = d.split('-');
  if (!y || !m || !dd) return s;
  return `${dd}-${MON[+m - 1]}-${y}${t ? ' ' + t.slice(0, 5) : ''}`;
};

export const initials = (name: string) =>
  name.replace(/^Dr\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

export const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Whole days from the prototype's fixed "today" to an ISO date. */
export const daysTo = (d: string) => Math.round((new Date(d + 'T00:00:00').getTime() - config.today.getTime()) / 864e5);

/** "KARTHIK MENON" -> "Karthik Menon". */
export const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, m => m.toUpperCase());

/** First name without the "Dr." prefix. */
export const firstName = (name: string) => name.replace(/^Dr\.?\s+/, '').split(' ')[0];

/** CSV text from [key, header] columns (prototype `exportCSV`). */
export function exportCSV<T extends object>(cols: [string, string][], rows: T[]): string {
  const cell = (x: unknown) => {
    const s = x === null || x === undefined ? '' : String(x);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.map(c => cell(c[1])).join(','), ...rows.map(r => cols.map(c => cell((r as Record<string, unknown>)[c[0]])).join(','))].join('\n');
}

export function downloadText(filename: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeUrl = (u: string | null) => {
  if (!u) return null;
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null;
  } catch {
    return null;
  }
};
