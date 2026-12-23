import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiPort = process.env.IDE_PORT || '8790';
const webPort = Number(process.env.IDE_WEB_PORT || 5173);

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: webPort,
    strictPort: true, // the API only trusts this origin
    proxy: { '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true } },
  },
  build: { chunkSizeWarningLimit: 6000 },
});
