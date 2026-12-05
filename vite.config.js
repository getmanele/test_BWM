import { defineConfig } from 'vite';
import { refreshListings } from './server/refresh.js';

function refreshApi() {
  return {
    name: 'bwm-refresh',
    configureServer(server) {
      server.middlewares.use('/api/refresh', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ error: 'Нужен POST' }));
          return;
        }
        try {
          const catalog = await refreshListings();
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(catalog));
        } catch (error) {
          res.statusCode = 500;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ error: error.message || 'Не удалось обновить' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [refreshApi()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com'],
  },
});
