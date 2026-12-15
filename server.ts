import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  enhanceParagraph,
  generateKaizenDraft,
  resolveCorsOrigin,
  resolveHttpStatus,
} from './server/kaizenAi.ts';
import type {
  EnhanceParagraphInput,
  GenerateKaizenDraftInput,
} from './server/kaizenAi.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', (req, res, next) => {
    const corsOrigin = resolveCorsOrigin(req.headers.origin);
    if (corsOrigin) {
      res.setHeader('Access-Control-Allow-Origin', corsOrigin);
      if (corsOrigin !== '*') {
        res.setHeader('Vary', 'Origin');
      }
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.post('/api/enhance-paragraph', async (req, res) => {
    try {
      const enhanced = await enhanceParagraph(req.body as EnhanceParagraphInput);
      res.json({ enhanced });
    } catch (err: unknown) {
      const { status, message } = resolveHttpStatus(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/generate-kaizen-draft', async (req, res) => {
    try {
      const draft = await generateKaizenDraft(req.body as GenerateKaizenDraftInput);
      res.json({ draft });
    } catch (err: unknown) {
      const { status, message } = resolveHttpStatus(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KaizenSheet server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
