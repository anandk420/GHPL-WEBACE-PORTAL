import { config } from '../config/env';

/**
 * Mock-mode stand-in for a network call (prototype `sim(ms)`): waits `ms`, then may reject
 * according to VITE_MOCK_FAIL_RATE so that error and retry states can be exercised.
 */
export function simulate(ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    setTimeout(() => (Math.random() < config.mockFailRate ? reject(new Error('Simulated network error')) : resolve()), ms);
  });
}

/** Real API call, used when VITE_DATA_SOURCE=api. Endpoints are filled in once the Spring Boot contract is confirmed. */
export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(config.apiBaseUrl + path, { credentials: 'include', ...init });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

/** Runs the mock implementation after a simulated delay, or the real call in API mode. */
export async function call<T>(ms: number, mock: () => T, api?: () => Promise<T>): Promise<T> {
  if (config.dataSource === 'api' && api) return api();
  await simulate(ms);
  return mock();
}
