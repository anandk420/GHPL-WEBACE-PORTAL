/** Central runtime configuration. Values come from Vite env vars (see .env.example). */
/**
 * `npm run dev` only: an absolute API URL is called through the dev server's proxy (vite.config.ts) as its path,
 * so the browser stays on one origin (backend cookies such as the OTP session work, no CORS). VITE_DEV_PROXY=off
 * disables it. Production builds always use the URL exactly as configured.
 */
const viaDevProxy = (u: string | undefined) => {
  if (!u || !import.meta.env.DEV || import.meta.env.VITE_DEV_PROXY === 'off' || !/^https?:\/\//i.test(u)) return u;
  const path = new URL(u).pathname.replace(/\/+$/, '');
  return path ? path : u;
};
export const config = {
  apiBaseUrl: viaDevProxy(import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '',
  /**
   * Base URL for /MISService endpoints. Defaults to VITE_API_BASE_URL; set VITE_MIS_API_BASE_URL only if the
   * backend team confirms MISService is hosted under a different root.
   */
  misApiBaseUrl: viaDevProxy((import.meta.env.VITE_MIS_API_BASE_URL as string | undefined) || (import.meta.env.VITE_API_BASE_URL as string | undefined)) ?? '',
  dataSource: ((import.meta.env.VITE_DATA_SOURCE as string | undefined) ?? 'mock') as 'mock' | 'api',
  /** Chance that a simulated call fails, so loading/error/retry states can be exercised. */
  mockFailRate: Number(import.meta.env.VITE_MOCK_FAIL_RATE ?? 0) || 0,
  /** The prototype runs on a fixed "today" so that day counts in the fictional data stay stable. */
  today: new Date('2026-12-10T00:00:00'),
};
