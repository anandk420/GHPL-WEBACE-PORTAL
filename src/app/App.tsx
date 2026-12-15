import { Navigate, Route, Routes } from 'react-router-dom';
import { useSession } from '../auth/session';
import { Shell } from './Shell';
import { Login } from './Login';
import { Guard } from './Guard';
import { SCREENS } from '../features/registry';
import { ClaimDetail } from '../features/claims/ClaimDetail';

export function App() {
  const { role } = useSession();
  if (!role) return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/dashboard" replace />} />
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
