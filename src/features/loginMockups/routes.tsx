/* Routes for the login design mockups (client review). Lazy-loaded, so they add nothing to the main bundle. */
import { lazy, Suspense, type ReactNode } from 'react';
import { Route } from 'react-router-dom';

const Login1 = lazy(() => import('./Login1'));
const Login2 = lazy(() => import('./Login2'));
const Login3 = lazy(() => import('./Login3'));
const Login4 = lazy(() => import('./Login4'));
const LoginDesigns = lazy(() => import('./LoginDesigns'));

const wrap = (el: ReactNode) => <Suspense fallback={null}>{el}</Suspense>;

/** Route elements for /login1 to /login4 and /login-designs. Works signed in or signed out. */
export const loginMockupRoutes = () => [
  <Route key="login1" path="/login1" element={wrap(<Login1 />)} />,
  <Route key="login2" path="/login2" element={wrap(<Login2 />)} />,
  <Route key="login3" path="/login3" element={wrap(<Login3 />)} />,
  <Route key="login4" path="/login4" element={wrap(<Login4 />)} />,
  <Route key="login-designs" path="/login-designs" element={wrap(<LoginDesigns />)} />,
];
