import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
import './ui/styles.css';

// Edition builds (e.g. VITE_START_ROUTE=winter) open on that page when the URL has no route; normal builds are unchanged.
const start = import.meta.env.VITE_START_ROUTE as string | undefined;
if (start && /^[a-z-]+$/.test(start) && (!location.hash || location.hash === '#' || location.hash === '#/')) history.replaceState(null, '', `#/${start}`);

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// Offline support: cache the app shell after the first visit (production builds only).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => undefined); });
}
