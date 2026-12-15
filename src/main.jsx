import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './styles/v2.css';
import './styles/foundation.css';
import { installLayoutShiftLogger } from './lib/layoutChecks.js';

installLayoutShiftLogger();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
