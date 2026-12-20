import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';
import { installMapsQuotaDefense } from './utils/mapsQuota';

// Google Maps Platform Demo Key Tier 1 Quota Defense (module root before React render)
installMapsQuotaDefense();
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
