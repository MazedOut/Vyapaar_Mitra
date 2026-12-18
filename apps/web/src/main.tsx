// OWNER: Tirth (apps/web). Entry point: loads design tokens, themes, base styles, then mounts App.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design/tokens.css';
import './design/themes.css';
import './design/base.css';
import './features/settings/InstallButton';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
