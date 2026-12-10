import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { sarkariSyncService } from './src/server/sarkariSyncService.ts';
import { privateJobsSyncService } from './src/server/privateJobsService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');

const POST_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distIndexPath));

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Safe baseline security headers (no X-Frame-Options because app renders inside preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Start automatic background polling against live public & private job feeds
  sarkariSyncService.startBackgroundScheduler();
  privateJobsSyncService.startBackgroundScheduler();

  // Live auto-sync API routes
  app.get('/api/live-sync/posts', async (_req, res) => {
    try {
      const payload = await sarkariSyncService.ensureFreshSnapshot();
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(payload);
    } catch (error) {
      console.error('GET /api/live-sync/posts error:', error);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(sarkariSyncService.getSnapshot());
    }
  });

  app.post('/api/live-sync/refresh', async (_req, res) => {
    try {
      const payload = await sarkariSyncService.syncNow(true);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(payload);
    } catch (error) {
      console.error('POST /api/live-sync/refresh error:', error);
      res.setHeader('Cache-Control', 'no-store');
      res.status(500).json({ error: 'Unable to refresh live updates right now.' });
    }
  });

  app.get('/api/live-sync/post/:postId', async (req, res) => {
    const rawId = typeof req.params.postId === 'string' ? req.params.postId.trim() : '';
    if (!POST_ID_PATTERN.test(rawId)) {
      res.status(400).json({ error: 'Invalid notice identifier.' });
      return;
    }

    try {
      const post = await sarkariSyncService.hydrateSinglePostById(rawId);
      if (!post) {
        res.status(404).json({ error: 'Synced notice not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ post });
    } catch (error) {
      console.error(`GET /api/live-sync/post/${rawId} error:`, error);
      res.status(502).json({ error: 'Unable to fetch full notice links right now.' });
    }
  });

  // Live Private Jobs integration API routes
  app.get('/api/private-jobs', async (_req, res) => {
    try {
      const payload = await privateJobsSyncService.ensureFreshSnapshot();
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(payload);
    } catch (error) {
      console.error('GET /api/private-jobs error:', error);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(privateJobsSyncService.getSnapshot());
    }
  });

  app.post('/api/private-jobs/refresh', async (_req, res) => {
    try {
      const payload = await privateJobsSyncService.syncNow(true);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(payload);
    } catch (error) {
      console.error('POST /api/private-jobs/refresh error:', error);
      res.setHeader('Cache-Control', 'no-store');
      res.status(500).json({ error: 'Unable to refresh private job listings right now.' });
    }
  });

  app.get('/api/private-jobs/:jobId', async (req, res) => {
    const rawId = typeof req.params.jobId === 'string' ? req.params.jobId.trim() : '';
    if (!POST_ID_PATTERN.test(rawId)) {
      res.status(400).json({ error: 'Invalid private job identifier.' });
      return;
    }

    try {
      const detail = await privateJobsSyncService.getJobDetailById(rawId);
      if (!detail) {
        res.status(404).json({ error: 'Private job listing not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(detail);
    } catch (error) {
      console.error(`GET /api/private-jobs/${rawId} error:`, error);
      res.status(502).json({ error: 'Unable to load full private job details right now.' });
    }
  });

  // Ensure unknown /api/* requests never fall through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // Prevent Vite client WebSocket reconnect/ping loops from ever triggering location.reload()
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Indian Stats server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
