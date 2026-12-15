import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles.css';
import { ModalProvider, ToastProvider } from './components/ui/overlays';
import { SessionProvider } from './auth/session';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <ModalProvider>
          <SessionProvider>
            <App />
          </SessionProvider>
        </ModalProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
