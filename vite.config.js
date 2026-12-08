import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import phoneImages from './scripts/lib/phone-images.mjs';

// Plain Vite + React setup. The dev server port is fixed so the link stays the same.
// Tailwind serves the shadcn/ui components on the Bookmarks tab only: see
// src/styles/bookmarks.css for how it is kept away from the other tabs.
// phoneImages makes the smaller copies phones load (src/lib/phoneImage.js).
export default defineConfig({
  plugins: [react(), tailwindcss(), phoneImages()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
});
