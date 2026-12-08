import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles/overlay.css';
import './styles/widgets.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

// PWA: register for the app and admin studio only. OBS overlay pages stay service-worker free.
if ('serviceWorker' in navigator && import.meta.env.PROD && !window.location.pathname.endsWith('/preview')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
