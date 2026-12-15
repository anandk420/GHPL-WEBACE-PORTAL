/** Central runtime configuration. Values come from Vite env vars (see .env.example). */
export const config = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '',
  dataSource: ((import.meta.env.VITE_DATA_SOURCE as string | undefined) ?? 'mock') as 'mock' | 'api',
  /** Chance that a simulated call fails, so loading/error/retry states can be exercised. */
  mockFailRate: Number(import.meta.env.VITE_MOCK_FAIL_RATE ?? 0) || 0,
  /** The prototype runs on a fixed "today" so that day counts in the fictional data stay stable. */
  today: new Date('2026-12-10T00:00:00'),
};
