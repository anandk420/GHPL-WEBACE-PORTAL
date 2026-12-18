import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/*
 * Dev-server proxy (`npm run dev` only; the production build is not affected).
 * - An absolute VITE_API_BASE_URL / VITE_MIS_API_BASE_URL (e.g. http://host:8080/webaceAPI) is proxied under its path
 *   (/webaceAPI -> http://host:8080/webaceAPI); src/config/env.ts makes the app call that path in dev. The browser then
 *   talks to one origin, so the backend's OTP session cookie is kept between /ghpl/login and /ghpl/verifyOtp and
 *   CORS does not apply. Set VITE_DEV_PROXY=off to call the backend directly instead.
 * - A relative base URL (e.g. /webaceAPI) is proxied to VITE_DEV_PROXY_TARGET when that is set.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const proxy: Record<string, { target: string; changeOrigin: true; cookieDomainRewrite: string }> = {};
  for (const base of [env.VITE_API_BASE_URL, env.VITE_MIS_API_BASE_URL]) {
    if (!base) continue;
    let path = base, target = env.VITE_DEV_PROXY_TARGET;
    if (/^https?:\/\//i.test(base)) {
      if (env.VITE_DEV_PROXY === 'off') continue;
      const u = new URL(base); path = u.pathname.replace(/\/+$/, ''); target = u.origin;
    }
    if (!target || !path.startsWith('/') || path === '/' || proxy[path]) continue;
    // cookieDomainRewrite: a cookie scoped to the backend's domain is kept for the dev server's host instead.
    proxy[path] = { target, changeOrigin: true, cookieDomainRewrite: '' };
  }
  return {
    plugins: [react()],
    server: { port: 5173, proxy: Object.keys(proxy).length ? proxy : undefined },
  };
});
