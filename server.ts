import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { getDb, resetDbInstance } from './server/db.ts';
import { createApiRouter } from './server/routes.ts';
import { createAuthAndAdminRouter } from './server/authAndAdminRouter.ts';
import { createExtensionsRouter } from './server/extensionsRouter.ts';

function readCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

async function startServer(): Promise<void> {
  const app = express();
  const cliPort = readCliArg('--port');
  const cliHost = readCliArg('--host');
  const port = Number(cliPort || process.env.PORT || 3000);
  const host = cliHost || process.env.HOST || '0.0.0.0';
  const isProd = process.env.NODE_ENV === 'production';

  // Ensure SQLite database initializes cleanly on boot
  getDb();

  // Security headers & JSON body parsing (10MB limit for bulk CSV/JSON inbox uploads)
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));

  // Mount REST API routes
  app.use('/api', createApiRouter());
  app.use('/api', createAuthAndAdminRouter());
  app.use('/api', createExtensionsRouter());

  // Health endpoint
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  const httpServer = http.createServer(app);
  let viteServer: { close: () => Promise<void> } | null = null;

  if (!isProd) {
    // Development mode: mount Vite dev middleware so frontend + backend serve together on one port
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    // Production mode: serve compiled static Vite bundle from dist/
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      if (viteServer) {
        await viteServer.close();
      }
    } catch {
      // ignore close errors
    }
    resetDbInstance();
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.on('SIGTERM', () => {
    void shutdown();
  });
  process.on('SIGINT', () => {
    void shutdown();
  });

  httpServer.listen(port, host, () => {
    console.log(`Smart Email Triage & Action Board server running on http://${host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});


