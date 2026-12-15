import { useEffect, type ReactNode } from 'react';
import { M } from '../data/mock';
import { useAuthed } from '../auth/session';
import { EmptyState } from '../components/ui/basics';

/** Blocks a screen the role cannot access (route-level `access` check) and sets the tab title. */
export function Guard({ id, title, children }: { id: string; title?: string; children: ReactNode }) {
  const { allowed, go } = useAuthed();
  const ok = allowed(id);
  useEffect(() => { document.title = `${title ?? M[id]?.l ?? 'Portal'} · Good Health portal`; }, [id, title]);
  if (!ok) return (
    <div className="card"><EmptyState icon="lock" title="You do not have access to this page" sub="Ask your administrator if you need it."
      action={<button className="btn pri" onClick={() => go('dashboard')}>Go to dashboard</button>} /></div>
  );
  return <>{children}</>;
}
