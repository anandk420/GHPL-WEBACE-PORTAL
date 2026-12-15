import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Placeholder until the app shell is ported from prototype boot.js/core.js and styles.css.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <p style={{ padding: 24, fontFamily: 'Inter, sans-serif' }}>Portal shell pending: waiting for styles.css, core.js and boot.js.</p>
  </StrictMode>,
);
