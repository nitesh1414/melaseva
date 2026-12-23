import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Staff PWA dev server.
 *
 * Base path is configurable (STAFF_BASE) so the same build can live at `/`
 * (its own subdomain/port) or under a path such as `/staff/` behind nginx —
 * the manifest, service worker and install prompt all derive from it.
 * Proxies mirror web/: /api, /uploads and the /socket.io WebSocket.
 */
const quietSocketProxy = (label) => (proxy) => {
  proxy.on('error', (err, req, res) => {
    const benign = ['ECONNABORTED', 'ECONNRESET', 'EPIPE', 'ERR_STREAM_DESTROYED'];
    if (benign.includes(err?.code)) return;
    if (res && typeof res.writeHead === 'function' && !res.writableEnded) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, message: 'Realtime service unavailable' }));
    }
    console.warn(`[staff-web] ${label} proxy warning: ${err?.code || err?.message}`);
  });
  proxy.on('proxyReqWs', (proxyReq) => {
    proxyReq.on('error', (err) => {
      if (['ECONNABORTED', 'ECONNRESET', 'EPIPE'].includes(err?.code)) return;
      console.warn(`[staff-web] ${label} websocket warning: ${err?.code || err?.message}`);
    });
  });
};

export default defineConfig({
  plugins: [react()],
  base: process.env.STAFF_BASE || '/',
  server: {
    port: 5174,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        configure: quietSocketProxy('/api'),
      },
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        configure: quietSocketProxy('/uploads'),
      },
      '/socket.io': {
        target: 'http://localhost:5000',
        ws: true,
        changeOrigin: true,
        configure: quietSocketProxy('/socket.io'),
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
