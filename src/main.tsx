import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './ui/App';
import { preloadModels } from './catalog/models/modelLibrary';

function start(): void {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

// The Blender models are tiny, so wait briefly for them. Never block startup for long:
// anything not loaded in time just uses its procedural fallback.
Promise.race([preloadModels(), new Promise((resolve) => setTimeout(resolve, 2500))]).then(start);
