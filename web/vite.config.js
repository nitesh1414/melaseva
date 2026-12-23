import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Dev-server proxy to the API.
 *
 * `/socket.io` is a WebSocket upgrade. Browsers drop those sockets constantly
 * and harmlessly — tab backgrounded, phone locks, network switch, HMR reload,
 * or the dev server restarting under them. The proxy then reports
 * `ws proxy socket error: write ECONNABORTED` / `ECONNRESET` / `EPIPE`, which
 * is transport noise, not an application failure: Socket.IO reconnects on its
 * own. Attaching a no-op error handler stops Vite from spewing a full stack
 * trace for every ordinary disconnect, and any genuinely unexpected proxy
 * error is still surfaced as a one-line warning.
 */
const quietSocketProxy = (label) => (proxy) => {
  proxy.on('error', (err, req, res) => {
    // Swallow the routine teardown errors; anything else is worth a line.
    const benign = ['ECONNABORTED', 'ECONNRESET', 'EPIPE', 'ERR_STREAM_DESTROYED'];
    if (benign.includes(err?.code)) return;

    // Socket.IO polling requests expect an HTTP response; the WS upgrade does not.
    if (res && typeof res.writeHead === 'function' && !res.writableEnded) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, message: 'Realtime service unavailable' }));
    }
    console.warn(`[vite] ${label} proxy warning: ${err?.code || err?.message}`);
  });

  // The WebSocket variant of the proxy emits these instead.
  proxy.on('proxyReqWs', (proxyReq) => {
    proxyReq.on('error', (err) => {
      if (['ECONNABORTED', 'ECONNRESET', 'EPIPE'].includes(err?.code)) return;
      console.warn(`[vite] ${label} websocket warning: ${err?.code || err?.message}`);
    });
  });
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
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
