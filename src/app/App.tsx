import { Navigate, Route, Routes } from 'react-router-dom';
import { apiAuth, useSession } from '../auth/session';
import { Shell } from './Shell';
import { Login } from './Login';
import { ForgotPasswordPage, ResetPasswordPage } from './PasswordRecovery';
import { Guard } from './Guard';
import { SCREENS } from '../features/registry';
import { ClaimDetail } from '../features/claims/ClaimDetail';
import { loginMockupRoutes } from '../features/loginMockups/routes';

export function App() {
  const { role } = useSession();
  if (!role) return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* Login design mockups for client review (no sign-in); available signed in or out. */}
      {loginMockupRoutes()}
      {apiAuth && <Route path="/forgot-password" element={<ForgotPasswordPage />} />}
      {apiAuth && <Route path="/reset-password" element={<ResetPasswordPage />} />}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/dashboard" replace />} />
      {loginMockupRoutes()}
      {/* A reset link opened in a tab that is already signed in still works. */}
      {apiAuth && <Route path="/reset-password" element={<ResetPasswordPage />} />}
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="claims/:ccn" element={<Guard id="claims" title="Claim details"><ClaimDetail key={role} /></Guard>} />
        {Object.entries(SCREENS).map(([id, C]) => (
          <Route key={id} path={id} element={<Guard id={id}><C key={role} /></Guard>} />
        ))}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
