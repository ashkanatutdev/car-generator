import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the build works from any folder the platform serves it from
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173, strictPort: true, cors: true },
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
});
