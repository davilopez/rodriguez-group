import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Automatically sync <thead> column headers into data-label attributes on <tbody> cells
// so responsive stacked-card tables always show localized ES/DE field labels on mobile/tablet.
function syncTableLabels() {
  document.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
    const headers = Array.from(table.querySelectorAll('thead th')).map((th) =>
      (th.textContent || '').trim(),
    );
    if (headers.length === 0) return;
    table.querySelectorAll('tbody tr').forEach((row) => {
      Array.from(row.children).forEach((cell, idx) => {
        if (cell.tagName !== 'TD' || cell.hasAttribute('colspan')) return;
        const label = headers[idx] ?? '';
        if (cell.getAttribute('data-label') !== label) {
          cell.setAttribute('data-label', label);
        }
      });
    });
  });
}

const rootEl = document.getElementById('root')!;
let syncScheduled = false;
const observer = new MutationObserver(() => {
  if (syncScheduled) return;
  syncScheduled = true;
  requestAnimationFrame(() => {
    syncScheduled = false;
    syncTableLabels();
  });
});
observer.observe(rootEl, { childList: true, subtree: true, characterData: true });

ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
