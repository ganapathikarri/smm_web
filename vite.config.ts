import { defineConfig, loadEnv } from 'vite';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode, command }) => {
  // A separate loopback-only view. No local API, database or payment credentials.
  if (mode === 'live-wallet') {
    if (command !== 'serve') throw new Error('Live wallet is a local view only.');
    return {
      envPrefix: [],
      server: { host:'127.0.0.1', port:5173, strictPort:true, cors:false, hmr:false, open:'/wallet' },
      plugins: [{
        name: 'local-balance-view',
        configureServer(server) {
          const page = readFileSync(new URL('./live-wallet.html', import.meta.url));
          server.middlewares.use((req,res) => {
            if (req.headers.host !== '127.0.0.1:5173' || req.socket.remoteAddress !== '127.0.0.1'
              || req.method !== 'GET' || !['/', '/wallet', '/live-wallet.html'].includes(req.url || '')) {
              res.writeHead(404); res.end(); return;
            }
            res.writeHead(200, {
              'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store',
              'X-Frame-Options':'DENY', 'X-Content-Type-Options':'nosniff',
              'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"
            });
            res.end(page);
          });
        }
      }]
    };
  }
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const allowed = new Set(['VITE_API_BASE_URL', 'VITE_GOOGLE_CLIENT_ID', 'VITE_PHASE5_ENABLED']);
  if (Object.keys(env).some(k => !allowed.has(k))) {
    throw new Error('Unexpected VITE_ variable. Only the three public settings in .env.example are allowed.');
  }
  const base = (env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  // Public OAuth web client from the working nahealth.in release. Never use a client secret here.
  const google = (env.VITE_GOOGLE_CLIENT_ID || '').trim() || '982265090501-sd19maash9otnsp3g8ha3pd1tra8e016.apps.googleusercontent.com';
  if (base && base !== 'https://api.nahealth.in') throw new Error('Unapproved API origin.');
  if (command === 'serve' && base) throw new Error('Use the local API proxy for development.');
  if (google && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(google)) throw new Error('Invalid Google public client ID.');
  return {
    plugins: [react()],
    envPrefix: [],
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(base),
      'import.meta.env.VITE_GOOGLE_CLIENT_ID': JSON.stringify(google),
      'import.meta.env.VITE_PHASE5_ENABLED': JSON.stringify(String(env.VITE_PHASE5_ENABLED === 'true')),
    },
    build: { sourcemap: false },
    server: {
      host: '127.0.0.1', port: 5173, strictPort: true, cors: false,
      proxy: { '/api': { target: 'http://127.0.0.1:8081', changeOrigin: true } },
    },
  };
});
