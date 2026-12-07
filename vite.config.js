import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Plain Vite + React setup. The dev server port is fixed so the link stays the same.
// Tailwind serves the shadcn/ui components on the Bookmarks tab only: see
// src/styles/bookmarks.css for how it is kept away from the other tabs.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
});
