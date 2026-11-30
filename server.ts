import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import extractHandler from './api/extract.ts';

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.all('/api/extract', async (req, res) => {
    await extractHandler(req, res);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.use((req, res, next) => {
      if (
        req.path === '/server.ts' ||
        req.path === '/server' ||
        req.path.startsWith('/server/') ||
        req.path === '/api' ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/.jobrev-server-data')
      ) {
        res.status(404).end();
        return;
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`JobRev server listening on port ${port}`);
  });
}

void startServer();
