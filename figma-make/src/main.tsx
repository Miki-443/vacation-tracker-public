import './env-bootstrap';

import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const mountApp = () => {
  const rootElement = document.getElementById('root');

  if (!rootElement) {
    console.error('[figma-make] Unable to find #root element for mounting.');
    return;
  }

  createRoot(rootElement).render(<App />);
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp, { once: true });
} else {
  mountApp();
}
