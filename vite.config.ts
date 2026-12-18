import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/*
 * Optional dev-server proxy (npm run dev only; not part of the production build).
 * Set VITE_DEV_PROXY_TARGET to the backend origin and give VITE_API_BASE_URL (and VITE_MIS_API_BASE_URL, if used)
 * as a path such as /webaceAPI. The browser then calls the dev server's own origin, so backend cookies
 * (such as the OTP session cookie) behave exactly as in a same-origin deployment. Without it, nothing changes.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const target = env.VITE_DEV_PROXY_TARGET;
  const paths = [env.VITE_API_BASE_URL, env.VITE_MIS_API_BASE_URL].filter((x): x is string => !!x && x.startsWith('/'));
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: target && paths.length ? Object.fromEntries(paths.map(p => [p, { target, changeOrigin: true }])) : undefined,
    },
  };
});
