// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import tailwindcss from '@tailwindcss/vite'


export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  root: 'popup',
  build: {
    outDir: '../dist/popup',
    emptyOutDir: false,
    rollupOptions: {
      input: resolve(__dirname, 'popup/index.html')
    }
  }
});